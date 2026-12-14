/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */
/**
 * The font stack a text the adapter draws asks for — read from the basemap style, never named.
 *
 * MapLibre fetches a glyph range per font name from the style's `glyphs` server, and a name that
 * server does not serve is a 404 per range, and no text. The cluster counts asked for
 * `Noto Sans Bold` whatever the basemap: the IGN plan's glyph server serves only its own family,
 * and every count fetched in vain. What a style's own symbol layers ask for, its server serves.
 */

/** A structural view of what this module reads of a style: its layers' `text-font`. */
export interface FontStyleLike {
    layers?: ReadonlyArray<{ type?: string; layout?: Record<string, unknown> }>;
}

/** The stacks the style's symbol layers name as plain string arrays, in style order. */
function _stacks(style: FontStyleLike | undefined): string[][] {
    const out: string[][] = [];
    for (const layer of style?.layers ?? []) {
        if (layer.type !== "symbol") continue;
        const fonts = layer.layout?.["text-font"];
        // A plain array only: an expression would have to be evaluated to be read.
        if (Array.isArray(fonts) && fonts.length > 0 && fonts.every((f) => typeof f === "string")) {
            out.push(fonts as string[]);
        }
    }
    return out;
}

/**
 * The font stack to draw a bold text with over `style`: the first stack of its symbol layers
 * whose first font is bold, else its first stack, else `Noto Sans Bold` — a style with no text
 * of its own says nothing of its glyph server.
 *
 * @param style - The style the text will be drawn over, or `undefined` before one has loaded.
 * @returns A font stack, never empty.
 */
export function boldFontStack(style: FontStyleLike | undefined): string[] {
    const stacks = _stacks(style);
    const bold = stacks.find((stack) => /bold/i.test(stack[0] ?? ""));
    return bold ?? stacks[0] ?? ["Noto Sans Bold"];
}
