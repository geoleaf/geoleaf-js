/*!
 * @geoleaf/core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * GeoLeaf Utils — the credit of a data layer
 *
 * A layer's `data` block says where its data comes from (`attribution`) and under which licence
 * (`licence`). The map shows both in its attribution while the layer is drawn: "credit · licence".
 * One rule for every kind of layer, so that a GeoJSON, a vector-tile and a raster layer credit the
 * same way. The text is returned as declared: the adapter cleans it before it reaches a source.
 */

/** The separator between a layer's credit and its licence. */
const SEPARATOR = " · ";

/** A non-blank string, trimmed; `""` for anything else. */
function _text(value: unknown): string {
    return typeof value === "string" ? value.trim() : "";
}

/**
 * The credit a layer shows in the map's attribution.
 *
 * @param data - The layer's `data` block, whatever its shape; anything but an object gives `""`.
 * @param declared - A credit the layer's kind declares itself (`data.raster.attribution`); when
 *   not blank, it stands for `data.attribution`.
 * @returns `"credit · licence"`, either part alone when the other is missing or blank, or `""`
 *   when the layer declares neither.
 * @example
 * ```ts
 * layerCredit({ attribution: "© IGN France", licence: "Licence Ouverte 2.0" });
 * // "© IGN France · Licence Ouverte 2.0"
 * layerCredit({ licence: "ODbL" });
 * // "ODbL"
 * ```
 */
export function layerCredit(data: unknown, declared?: unknown): string {
    const block =
        data !== null && typeof data === "object" ? (data as Record<string, unknown>) : {};
    const credit = _text(declared) || _text(block.attribution);
    return [credit, _text(block.licence)].filter((part) => part !== "").join(SEPARATOR);
}
