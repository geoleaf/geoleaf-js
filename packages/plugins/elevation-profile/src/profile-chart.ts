/*!
 * @geoleaf-plugins/elevation-profile — The curve
 *
 * The profile as an SVG: the line of the altitudes coloured by slope class, the ground under it in
 * a pale tint of the same colour, a few graduations. Drawn at the size it is shown, and drawn again
 * when that size changes.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import { tLabel } from "@geoleaf/host-runtime";
import { elevationDomain, roundTicks, slopeRuns } from "./chart-scale.js";
import { distanceText, metresText } from "./figure-text.js";
import { valueAt } from "./geometry-elevation.js";
import type { ElevationProfile } from "./line-profile.js";

const SVG_NS = "http://www.w3.org/2000/svg";

/**
 * Room around the curve, in px: the figures of the cursor above, the altitudes on the left, the
 * distances below.
 */
const MARGIN = { top: 30, right: 14, bottom: 20, left: 52 } as const;

/** Room one graduation needs, in px: across for a distance, upwards for an altitude. */
const TICK_WIDTH = 90;
const TICK_HEIGHT = 34;
/** Distances closer than this to an end of the axis would run into « Start » or « End ». */
const END_LABEL_WIDTH = 78;

/** Where the curve stands in its host, in px. */
export interface PlotBox {
    readonly left: number;
    readonly top: number;
    readonly width: number;
    readonly height: number;
}

/** A drawn curve. */
export interface ProfileChart {
    /** Where the curve stands, at its current size. */
    box(): PlotBox;
    /** Height of an altitude in the host, in px from its top. */
    yOf(elevation: number): number;
    /** Stops following the size of the host. */
    dispose(): void;
}

/** One SVG element with its attributes. */
function svgEl(tag: string, attributes: Record<string, string | number>, text?: string): Element {
    const el = document.createElementNS(SVG_NS, tag);
    for (const [name, value] of Object.entries(attributes)) el.setAttribute(name, String(value));
    if (text !== undefined) el.textContent = text;
    return el;
}

/** Places a distance and an altitude in the host. */
interface Scale {
    readonly box: PlotBox;
    readonly x: (distance: number) => number;
    readonly y: (elevation: number) => number;
}

function scaleOf(profile: ElevationProfile, width: number, height: number): Scale {
    const box = {
        left: MARGIN.left,
        top: MARGIN.top,
        width: Math.max(1, width - MARGIN.left - MARGIN.right),
        height: Math.max(1, height - MARGIN.top - MARGIN.bottom),
    };
    const [low, high] = elevationDomain(profile.minElevation, profile.maxElevation);
    return {
        box,
        x: (d) => box.left + (d / profile.length) * box.width,
        y: (h) => box.top + box.height * (1 - (h - low) / (high - low)),
    };
}

/** The graduations: altitudes with a thin rule, distances, and which end is which. */
function axes(profile: ElevationProfile, { box, x, y }: Scale): Element[] {
    const right = box.left + box.width;
    const bottom = box.top + box.height;
    const label = (text: string, px: number, py: number, anchor: string): Element =>
        svgEl("text", { class: "gl-ep-tick", x: px, y: py, "text-anchor": anchor }, text);
    const out: Element[] = [];
    const [low, high] = elevationDomain(profile.minElevation, profile.maxElevation);
    for (const h of roundTicks(low, high, Math.max(1, Math.floor(box.height / TICK_HEIGHT)))) {
        const at = Math.round(y(h)) + 0.5;
        out.push(
            svgEl("line", { class: "gl-ep-rule", x1: box.left, x2: right, y1: at, y2: at }),
            label(metresText(h), box.left - 6, at + 4, "end")
        );
    }
    const most = Math.max(1, Math.floor(box.width / TICK_WIDTH));
    for (const d of roundTicks(0, profile.length, most)) {
        const at = x(d);
        if (at - box.left < END_LABEL_WIDTH || right - at < END_LABEL_WIDTH) continue;
        out.push(label(distanceText(d), at, bottom + 15, "middle"));
    }
    out.push(
        label(tLabel("elevation-profile.chart.start"), box.left, bottom + 15, "start"),
        label(tLabel("elevation-profile.chart.end"), right, bottom + 15, "end")
    );
    return out;
}

/** The ground and the line of the altitudes. */
function curve(profile: ElevationProfile, { box, x, y }: Scale): Element[] {
    const { distances, elevations, slopeClasses, length } = profile;
    const bottom = box.top + box.height;
    const point = (i: number): string =>
        `${x(valueAt(distances, i)).toFixed(1)} ${y(valueAt(elevations, i)).toFixed(1)}`;
    const path = (from: number, to: number): string => {
        const points: string[] = [];
        for (let i = from; i <= to; i++) points.push(point(i));
        return `M${points.join("L")}`;
    };
    const runs = slopeRuns(slopeClasses);
    const grounds = runs.map(({ slopeClass, from, to }) =>
        svgEl("path", {
            class: "gl-ep-ground",
            "data-slope-class": slopeClass,
            d: `${path(from, to)}V${bottom}H${x(valueAt(distances, from)).toFixed(1)}Z`,
        })
    );
    const lines = runs.map(({ slopeClass, from, to }) =>
        svgEl("path", {
            class: "gl-ep-line",
            "data-slope-class": slopeClass,
            d: path(from, to),
        })
    );
    return [
        ...grounds,
        // Over every ground: a stretch would cover the end of the line before it.
        ...lines,
        svgEl("line", {
            class: "gl-ep-base",
            x1: box.left,
            x2: x(length),
            y1: bottom,
            y2: bottom,
        }),
    ];
}

/**
 * Draws a profile in `host`, and draws it again each time the host changes size.
 *
 * The drawing is hidden from screen readers: the figures beside it and the cursor over it say the
 * same thing in words.
 *
 * @param host The element to fill. Its size is the drawing's.
 * @param profile The profile.
 * @param onDraw Called after each drawing: what stands over the curve has to move with it.
 * @returns The drawing.
 */
export function drawProfile(
    host: HTMLElement,
    profile: ElevationProfile,
    onDraw: () => void
): ProfileChart {
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("class", "gl-ep-svg");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("focusable", "false");
    host.append(svg);

    let scale = scaleOf(profile, host.clientWidth, host.clientHeight);
    const draw = (): void => {
        const { clientWidth: width, clientHeight: height } = host;
        scale = scaleOf(profile, width, height);
        svg.setAttribute("width", String(width));
        svg.setAttribute("height", String(height));
        svg.replaceChildren(...axes(profile, scale), ...curve(profile, scale));
        onDraw();
    };

    let frame = 0;
    const observer =
        typeof ResizeObserver === "undefined"
            ? null
            : new ResizeObserver(() => {
                  cancelAnimationFrame(frame);
                  frame = requestAnimationFrame(draw);
              });
    draw();
    observer?.observe(host);
    return {
        box: () => scale.box,
        yOf: (elevation) => scale.y(elevation),
        dispose() {
            observer?.disconnect();
            cancelAnimationFrame(frame);
        },
    };
}
