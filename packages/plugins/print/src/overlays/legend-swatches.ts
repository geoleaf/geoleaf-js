/*!
 * @geoleaf-plugins/print — Printed legend: symbols
 *
 * Draws each symbol at the size the printed map draws it: one pixel of a style is one CSS pixel,
 * 1/96 inch on paper. A circle of the map is then compared with the circle of the legend.
 *
 * Shapes are drawn on the canvas. A profile icon, a hatch and a raster layer's legend are images,
 * loaded once when the legend is prepared.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

import { getGeoLeaf } from "@geoleaf/host-runtime";
import type { SymbolConfig } from "./legend-content.js";

/** Where a symbol is drawn on the canvas, and at which size. */
interface SwatchPlace {
    /** Its top left corner, in canvas pixels. */
    x: number;
    y: number;
    /** Canvas pixels standing for a CSS pixel. */
    k: number;
}

/** A symbol ready to be drawn. Sizes are in CSS pixels. */
export interface Swatch {
    width: number;
    height: number;
    /** Takes the whole width of its entry, whose label it replaces or carries. */
    isWide: boolean;
    draw(ctx: CanvasRenderingContext2D, place: SwatchPlace): void;
}

/** Largest radius a circle takes in the legend; the values of a proportional one are exempt. */
const MAX_RADIUS = 12;
/** Width of a line, and size of an area. */
const LINE_WIDTH = 28;
const AREA = { width: 24, height: 16 };
/** Widest stroke drawn for a line, whose casing comes on top. */
const MAX_STROKE = 8;
/** Share of a circle its icon fills, as on the map. */
const ICON_SHARE = 0.85;
/** Largest size of a raster layer's legend image. */
const MAX_IMAGE = { width: 150, height: 260 };
/** Distance between the largest proportional circle and its values, and between two values. */
const VALUE_GAP = 10;
const VALUE_LINE = 11;
const VALUE_FONT = 9;

/** A number the symbol declares, or `fallback`. */
function _number(value: unknown, fallback: number): number {
    return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

/** A text the symbol declares, or `fallback`. */
function _string(value: unknown, fallback: string): string {
    return typeof value === "string" && value !== "" ? value : fallback;
}

/** Loads an image; `null` when it does not come. */
function _loadImage(src: string, isRemote = false): Promise<HTMLImageElement | null> {
    return new Promise((resolve) => {
        const img = new Image();
        // Without it, one image from another origin would forbid reading the page back.
        if (isRemote) img.crossOrigin = "anonymous";
        img.onload = () => resolve(img);
        img.onerror = () => resolve(null);
        img.src = src;
    });
}

/** The image of an SVG document. A `data:` address: the page's policy refuses `blob:`. */
function _svgImage(svg: string): Promise<HTMLImageElement | null> {
    return _loadImage(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`);
}

/** A box standing for a symbol that could not be drawn. */
function _placeholder(): Swatch {
    return {
        width: AREA.height,
        height: AREA.height,
        isWide: false,
        draw(ctx, { x, y, k }) {
            ctx.save();
            ctx.fillStyle = "#ccc";
            ctx.fillRect(x, y, AREA.height * k, AREA.height * k);
            ctx.restore();
        },
    };
}

/** A swatch that is an image. */
function _picture(img: HTMLImageElement | null, width: number, height: number): Swatch {
    if (!img) return _placeholder();
    return {
        width,
        height,
        isWide: false,
        draw: (ctx, { x, y, k }) => ctx.drawImage(img, x, y, width * k, height * k),
    };
}

/** The sprite symbols an icon needs: its own, and those it is made of. */
function _spriteSymbols(sprite: Element, id: string, found = new Map<string, string>()): string[] {
    const symbol = [...sprite.querySelectorAll("symbol")].find((s) => s.id === id);
    if (symbol && !found.has(id)) {
        found.set(id, new XMLSerializer().serializeToString(symbol));
        for (const use of symbol.querySelectorAll("use")) {
            const target = use.getAttribute("href") ?? use.getAttribute("xlink:href") ?? "";
            if (target.startsWith("#")) _spriteSymbols(sprite, target.slice(1), found);
        }
    }
    return [...found.values()];
}

/** The image of a profile icon, in its colour; `null` when the sprite does not carry it. */
async function _icon(symbol: SymbolConfig): Promise<HTMLImageElement | null> {
    const id = _string(symbol.icon, "").replace(/^#/, "");
    const sprite = document.querySelector('svg[data-geoleaf-sprite="profile"]');
    if (!sprite || !/^[\w-]+$/.test(id)) return null;
    const symbols = _spriteSymbols(sprite, id);
    if (symbols.length === 0) return null;
    const color = /^#?\w+$/.exec(_string(symbol.iconColor, "#ffffff"))?.[0] ?? "#ffffff";
    return _svgImage(
        `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" ` +
            `viewBox="0 0 24 24" width="96" height="96" fill="${color}" stroke="${color}" ` +
            `color="#ffffff"><defs>${symbols.join("")}</defs><use href="#${id}"/></svg>`
    );
}

/** A circle, with the icon it carries. */
async function _circle(symbol: SymbolConfig): Promise<Swatch> {
    const icon = symbol.icon ? await _icon(symbol) : null;
    const radius = Math.min(_number(symbol.radius, 6), MAX_RADIUS);
    const weight = _number(symbol.weight, 1);
    const size = radius * 2 + weight;
    return {
        width: size,
        height: size,
        isWide: false,
        draw(ctx, { x, y, k }) {
            const c = (size / 2) * k;
            ctx.save();
            ctx.beginPath();
            ctx.arc(x + c, y + c, radius * k, 0, Math.PI * 2);
            ctx.fillStyle = _string(symbol.fillColor, _string(symbol.color, "#888"));
            ctx.globalAlpha = _number(symbol.fillOpacity, _number(symbol.opacity, 1));
            ctx.fill();
            ctx.globalAlpha = 1;
            if (symbol.color && weight > 0) {
                ctx.strokeStyle = _string(symbol.color, "#888");
                ctx.lineWidth = weight * k;
                ctx.stroke();
            }
            if (icon) {
                const side = radius * 2 * ICON_SHARE * k;
                ctx.drawImage(icon, x + c - side / 2, y + c - side / 2, side, side);
            }
            ctx.restore();
        },
    };
}

/** The dashes of a line, in CSS pixels. */
function _dashes(symbol: SymbolConfig): number[] {
    const declared = _string(symbol.dashArray, "")
        .split(/[\s,]+/)
        .map(Number)
        .filter((n) => n > 0);
    if (declared.length > 0) return declared;
    if (symbol.style === "dashed") return [8, 4];
    return symbol.style === "dotted" ? [2, 3] : [];
}

/** A line, over the casing it declares. */
function _line(symbol: SymbolConfig): Swatch {
    const stroke = Math.min(_number(symbol.width, 3), MAX_STROKE);
    const casing = symbol.outlineColor ? Math.min(_number(symbol.outlineWidth, 0), 3) : 0;
    const height = Math.max(stroke + casing * 2, 4);
    return {
        width: LINE_WIDTH,
        height,
        isWide: false,
        draw(ctx, { x, y, k }) {
            const trace = (color: string, width: number, alpha: number): void => {
                ctx.strokeStyle = color;
                ctx.lineWidth = width * k;
                ctx.globalAlpha = alpha;
                ctx.beginPath();
                ctx.moveTo(x, y + (height / 2) * k);
                ctx.lineTo(x + LINE_WIDTH * k, y + (height / 2) * k);
                ctx.stroke();
            };
            ctx.save();
            if (casing > 0) {
                const alpha = _number(symbol.outlineOpacity, 1);
                trace(_string(symbol.outlineColor, "#fff"), stroke + casing * 2, alpha);
            }
            ctx.setLineDash(_dashes(symbol).map((n) => n * k));
            trace(_string(symbol.color, "#333"), stroke, _number(symbol.opacity, 1));
            ctx.restore();
        },
    };
}

/** A plain area. */
function _area(symbol: SymbolConfig): Swatch {
    const weight = _number(symbol.weight, 1);
    const isRounded = symbol.rounded === true;
    return {
        ...AREA,
        isWide: false,
        draw(ctx, { x, y, k }) {
            const w = AREA.width * k;
            const h = AREA.height * k;
            ctx.save();
            if (isRounded) {
                ctx.beginPath();
                ctx.roundRect(x, y, w, h, 4 * k);
                ctx.clip();
            }
            ctx.fillStyle = _string(symbol.fillColor, _string(symbol.color, "#aaa"));
            ctx.globalAlpha = _number(symbol.fillOpacity, _number(symbol.opacity, 1));
            ctx.fillRect(x, y, w, h);
            if (symbol.color || symbol.borderColor) {
                ctx.globalAlpha = 1;
                ctx.strokeStyle = _string(symbol.borderColor, _string(symbol.color, "#666"));
                ctx.lineWidth = weight * k;
                // Inside its edges: the border of an area is not wider than the area.
                const inset = (weight * k) / 2;
                if (isRounded) ctx.stroke();
                else ctx.strokeRect(x + inset, y + inset, w - weight * k, h - weight * k);
            }
            ctx.restore();
        },
    };
}

/** A hatched area: the pattern the host draws in its own legend. */
async function _hatched(symbol: SymbolConfig): Promise<Swatch> {
    const host = document.createElement("div");
    const ui = getGeoLeaf()?._UIComponents as
        { renderSymbol?(el: HTMLElement, symbol: unknown): void } | undefined;
    ui?.renderSymbol?.(host, symbol);
    const svg = host.querySelector("svg");
    if (!svg) return _placeholder();
    svg.setAttribute("width", "128");
    svg.setAttribute("height", "96");
    svg.removeAttribute("style");
    const img = await _svgImage(new XMLSerializer().serializeToString(svg));
    return _picture(img, AREA.width, 18);
}

/** A row of stars. */
function _stars(symbol: SymbolConfig): Swatch {
    const count = Math.max(1, Math.min(_number(symbol.count, 5), 5));
    const size = Math.min(_number(symbol.size, 12), 16);
    return {
        width: size * count,
        height: size,
        isWide: false,
        draw(ctx, { x, y, k }) {
            ctx.save();
            ctx.fillStyle = _string(symbol.color, "#f1c40f");
            ctx.font = `${size * k}px sans-serif`;
            ctx.textBaseline = "top";
            for (let i = 0; i < count; i++) ctx.fillText("★", x + i * size * k, y);
            ctx.restore();
        },
    };
}

/** One circle of a proportional symbol. */
interface ValueCircle {
    radius: number;
    label: string;
}

/** The circles of a proportional symbol, largest first, without what is not one. */
function _valueCircles(symbol: SymbolConfig): ValueCircle[] {
    const list = Array.isArray(symbol.circles) ? (symbol.circles as unknown[]) : [];
    return list.filter(
        (c): c is ValueCircle =>
            typeof c === "object" &&
            c !== null &&
            _number((c as ValueCircle).radius, 0) > 0 &&
            typeof (c as ValueCircle).label === "string"
    );
}

/** Nested circles on one baseline, each with a line leading to the value it stands for. */
function _proportional(symbol: SymbolConfig): Swatch {
    const circles = _valueCircles(symbol).sort((a, b) => b.radius - a.radius);
    const big = Math.max(...circles.map((c) => c.radius), 1);
    const longest = Math.max(...circles.map((c) => c.label.length), 1);
    // The values rise above the line they are level with; two near tops never overprint.
    const top = VALUE_LINE / 2;
    let row = -Infinity;
    const marks = circles.map((c) => {
        const y = top + (big - c.radius) * 2;
        row = Math.max(y, row + VALUE_LINE);
        return { ...c, y, row };
    });
    const textX = big * 2 + VALUE_GAP;
    return {
        width: textX + longest * VALUE_FONT * 0.6,
        height: Math.max(big * 2 + top + 1, row + VALUE_LINE / 2),
        isWide: true,
        draw(ctx, { x, y, k }) {
            ctx.save();
            ctx.font = `${VALUE_FONT * k}px sans-serif`;
            ctx.textBaseline = "middle";
            for (const mark of marks) {
                const lineY = y + mark.y * k;
                ctx.beginPath();
                ctx.arc(x + big * k, lineY + mark.radius * k, mark.radius * k, 0, Math.PI * 2);
                ctx.fillStyle = _string(symbol.fillColor, "#4a7c59");
                ctx.globalAlpha = _number(symbol.fillOpacity, 0.6);
                ctx.fill();
                ctx.globalAlpha = 1;
                ctx.strokeStyle = "#666";
                ctx.lineWidth = 0.75 * k;
                ctx.stroke();
                ctx.beginPath();
                ctx.moveTo(x + big * k, lineY);
                ctx.lineTo(x + (textX - 5) * k, lineY);
                ctx.lineTo(x + (textX - 2) * k, y + mark.row * k);
                ctx.stroke();
                ctx.fillStyle = "#222";
                ctx.fillText(mark.label, x + textX * k, y + mark.row * k);
            }
            ctx.restore();
        },
    };
}

/** The image a raster layer gives as its legend, whole, within the width of a column. */
async function _image(symbol: SymbolConfig): Promise<Swatch> {
    const img = await _loadImage(_string(symbol.url, ""), true);
    if (!img) return _placeholder();
    const width = img.naturalWidth || AREA.width;
    const height = img.naturalHeight || AREA.height;
    const share = Math.min(1, MAX_IMAGE.width / width, MAX_IMAGE.height / height);
    return { ..._picture(img, width * share, height * share), isWide: true };
}

/** An icon given by its address, or a circle carrying one of the sprite's. */
async function _iconSwatch(symbol: SymbolConfig): Promise<Swatch> {
    if (typeof symbol.iconUrl !== "string") return _circle(symbol);
    const size = Math.min(_number(symbol.size, 24), MAX_RADIUS * 2);
    return _picture(await _loadImage(symbol.iconUrl, true), size, size);
}

/** Whether an area is hatched. */
function _isHatched(symbol: SymbolConfig): boolean {
    return (symbol.hatch as { enabled?: boolean } | null | undefined)?.enabled === true;
}

/**
 * Prepares a symbol: its size, and how to draw it. An unknown type is a circle, as on screen; an
 * image that does not come is a grey box, never a missing entry.
 *
 * @param symbol - The symbol as the legend describes it.
 * @returns The swatch, its images loaded.
 */
export async function makeSwatch(symbol: SymbolConfig): Promise<Swatch> {
    switch (symbol.type) {
        case "line":
            return _line(symbol);
        case "polygon":
        case "fill":
            return _isHatched(symbol) ? _hatched(symbol) : _area(symbol);
        case "star":
            return _stars(symbol);
        case "icon":
            return _iconSwatch(symbol);
        case "proportional":
            return _proportional(symbol);
        case "image":
            return _image(symbol);
        default:
            return _circle(symbol);
    }
}
