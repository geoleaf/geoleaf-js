/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * A layer whose value changes with the date holds one property per date, and one name for them all
 * (`time.columns` and `time.as`). A scale computed on the date shown would move with it, and the same
 * colour would stop meaning the same thing: it is computed on every date.
 */

function _isObject(value: unknown): value is object {
    return typeof value === "object" && value !== null;
}

/** The properties a value is read from, one per date, when it is the one the layer names. */
function _columnsOf(time: unknown, field: string): object | null {
    if (!_isObject(time) || !("as" in time) || !("columns" in time)) return null;
    return time.as === field && _isObject(time.columns) ? time.columns : null;
}

/**
 * The properties a scale on `field` is computed on: every dated one when `field` is the name they
 * share, `field` itself otherwise.
 *
 * @param field - The property a style classifies or sizes by.
 * @param def - The layer's definition.
 * @returns The properties.
 * @example
 * datedFields("forest", { time: { as: "forest", columns: { 1990: "f90", 2020: "f20" } } });
 * // → ["f90", "f20"]
 */
export function datedFields(field: string, def: unknown): string[] {
    const declared = _isObject(def) && "time" in def ? _columnsOf(def.time, field) : null;
    const columns = Object.values(declared ?? {}).filter((c): c is string => typeof c === "string");
    return columns.length > 0 ? columns : [field];
}
