/*!
 * @geoleaf-plugins/print — The texts around the printed map
 *
 * The title and its subtitle, the credits and the description, wrapped to their bands: a text is
 * never squeezed to fit.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

import { readMapCredit } from "../basemap-credit.js";

/** Smallest title band, in lines of the title's font, that also holds a subtitle. */
const SUBTITLE_MIN_LINES = 2.5;

/** Sizes tried for the title and its subtitle, as shares of their full ones. */
const TITLE_SIZES = [1, 0.85, 0.7];

/** Line height of the title, as a multiple of its font size. */
const TITLE_LINE_HEIGHT = 1.25;

/**
 * Draws the title centred in its band, with the subtitle under it when the band is high enough
 * for both. A long title is never squeezed: it takes several lines, then a smaller size, then the
 * subtitle's place; one that still does not fit ends with an ellipsis.
 */
export function drawTitle(
    ctx: CanvasRenderingContext2D,
    rect: { x: number; y: number; widthPx: number; heightPx: number },
    title: string,
    subtitle: string,
    dpi: number
): void {
    const full = Math.max(10, 3.5 * (dpi / 25.4));
    /** The lines of the band at a size, and the height they take. */
    const layOut = (share: number, second: string, maxLines = Infinity) => {
        const lines: { text: string; font: string; color: string; step: number }[] = [];
        const add = (text: string, size: number, weight: string, color: string): void => {
            ctx.font = `${weight}${Math.round(size)}px sans-serif`;
            for (const line of _wrapText(ctx, text, rect.widthPx, maxLines)) {
                lines.push({ text: line, font: ctx.font, color, step: size * TITLE_LINE_HEIGHT });
            }
        };
        add(title.trim(), full * share, "bold ", "#111");
        if (second) add(second, full * share * 0.75, "", "#444");
        return { lines, height: lines.reduce((sum, { step }) => sum + step, 0) };
    };

    ctx.save();
    ctx.textBaseline = "middle";
    ctx.textAlign = "center";
    const under = rect.heightPx >= full * SUBTITLE_MIN_LINES ? subtitle : "";
    const smallest = TITLE_SIZES.at(-1) ?? 1;
    const room = Math.max(1, Math.floor(rect.heightPx / (full * smallest * TITLE_LINE_HEIGHT)));
    const { lines, height } =
        TITLE_SIZES.map((share) => layOut(share, under)).find((p) => p.height <= rect.heightPx) ??
        layOut(smallest, "", room);
    let y = rect.y + (rect.heightPx - height) / 2;
    for (const { text, font, color, step } of lines) {
        ctx.font = font;
        ctx.fillStyle = color;
        ctx.fillText(text, rect.x + rect.widthPx / 2, y + step / 2, rect.widthPx);
        y += step;
    }
    ctx.restore();
}

/** Line height of the footer, as a multiple of its font size. */
const FOOTER_LINE_HEIGHT = 1.3;

/** The longest beginning of `text` that fits `maxWidth` once `end` is added; a letter at least. */
function _fitting(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, end = ""): string {
    const letters = [...text];
    while (letters.length > 1 && ctx.measureText(letters.join("") + end).width > maxWidth) {
        letters.pop();
    }
    return letters.join("");
}

/**
 * Breaks `text` into the lines that fit `maxWidth`, `maxLines` at most; what does not fit ends
 * the last line with an ellipsis. A word wider than the line — a text written without spaces —
 * goes on on the next one.
 */
function _wrapText(
    ctx: CanvasRenderingContext2D,
    text: string,
    maxWidth: number,
    maxLines: number
): string[] {
    const lines: string[] = [];
    let line = "";
    for (const word of text.split(/\s+/)) {
        const longer = line ? `${line} ${word}` : word;
        if (ctx.measureText(longer).width <= maxWidth) {
            line = longer;
            continue;
        }
        if (line) lines.push(line);
        line = word;
        for (let head = _fitting(ctx, line, maxWidth); head !== line;) {
            lines.push(head);
            line = line.slice(head.length);
            head = _fitting(ctx, line, maxWidth);
        }
    }
    if (line) lines.push(line);
    if (lines.length <= maxLines) return lines;
    const kept = lines.slice(0, maxLines);
    const end = kept.pop() ?? "";
    return [...kept, `${_fitting(ctx, end, maxWidth, " …")} …`];
}

/**
 * Draws the footer: the notices first — one line each, dark and bold, since they say that the map
 * may be out of date —, then the credits the map shows (basemap and data layers) and the optional
 * description, wrapped on as many lines as the band has left.
 */
export function drawFooter(
    ctx: CanvasRenderingContext2D,
    rect: { x: number; y: number; widthPx: number; heightPx: number },
    { description, notices = [] }: { description: string; notices?: readonly string[] },
    dpi: number
): void {
    const text = [readMapCredit(), description].filter(Boolean).join(" — ");
    if (!text && notices.length === 0) return;

    const fontSize = Math.round(Math.max(7, 2 * (dpi / 25.4)));
    const lineHeight = fontSize * FOOTER_LINE_HEIGHT;
    ctx.save();
    ctx.font = `${fontSize}px sans-serif`;
    ctx.textBaseline = "middle";
    const maxLines = Math.max(1, Math.floor(rect.heightPx / lineHeight) - notices.length);
    const plain = { font: ctx.font, color: "#555" };
    const strong = { font: `bold ${ctx.font}`, color: "#111" };
    const lines: { text: string; font: string; color: string }[] = [];
    for (const notice of notices) {
        ctx.font = strong.font;
        for (const line of _wrapText(ctx, notice, rect.widthPx, 1)) {
            lines.push({ text: line, ...strong });
        }
    }
    ctx.font = plain.font;
    for (const line of _wrapText(ctx, text, rect.widthPx, maxLines)) {
        lines.push({ text: line, ...plain });
    }
    const top = rect.y + rect.heightPx / 2 - ((lines.length - 1) * lineHeight) / 2;
    lines.forEach(({ text: line, font, color }, i) => {
        ctx.font = font;
        ctx.fillStyle = color;
        ctx.fillText(line, rect.x, top + i * lineHeight, rect.widthPx);
    });
    ctx.restore();
}
