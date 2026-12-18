/*!
 * @geoleaf/mcp — the licence of a layer, and whether it lets the data be copied
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * `add_layer` writes a layer's licence into `data.licence` and its credit into `data.attribution`,
 * the two keys the map shows in its attribution, as « credit · licence ». The export reads them
 * back to credit each layer in the README, and to decide whether its data may be embedded — copied
 * into the profile and served again.
 *
 * Only the open licences named below allow it. Any other licence — a custom one, "all rights
 * reserved", an unknown name — keeps the layer linked: copying data needs a licence that says so,
 * and a name this list does not know says nothing.
 */

/**
 * Open licences that allow redistribution, by the forms their names are written in, normalized
 * (lower case, no space, dash or dot).
 */
const REDISTRIBUTABLE = [
    /^odbl/,
    /^odcby/,
    /^pddl/,
    /^cc0/,
    /^ccby(sa)?\d*/,
    /^licenceouverte/,
    /^etalab/,
    // The identifiers data.gouv.fr gives licences: fr-lo, lov2, odc-odbl, odc-pddl, cc-zero.
    /^frlo$/,
    /^lov\d*$/,
    /^odcodbl/,
    /^odcpddl/,
    /^cczero/,
    /^openlicence/,
    /^ogl/,
    /^publicdomain/,
    /^domainepublic/,
    /^mit$/,
];

/** The words of a NonCommercial or NoDerivatives clause, as licence names write them. */
const RESTRICTING = new Set(["nc", "nd", "noncommercial", "noderivatives", "noderivs"]);

/** A layer's credit, as the export reads it. */
export interface Credit {
    readonly licence: string;
    readonly attribution: string;
}

/** A trimmed string, or `""` for anything else. */
function text(value: unknown): string {
    return typeof value === "string" ? value.trim() : "";
}

/**
 * Reads a layer's credit from its `data` block, as the map does: the credit is `data.attribution`,
 * or the image's own `data.raster.attribution` when the layer is an image, and the licence is
 * `data.licence`.
 *
 * @param data - The layer's `data` block.
 * @returns The licence and the attribution, or `null` when either is missing — then the layer
 *   cannot be exported.
 * @example
 * creditOf({ licence: "ODbL-1.0", attribution: "© OpenStreetMap contributors" });
 * // → { licence: "ODbL-1.0", attribution: "© OpenStreetMap contributors" }
 */
export function creditOf(data: unknown): Credit | null {
    if (data === null || typeof data !== "object") return null;
    const block = data as Record<string, unknown>;
    const raster = block["raster"];
    const own =
        raster !== null && typeof raster === "object"
            ? text((raster as Record<string, unknown>)["attribution"])
            : "";
    const attribution = own || text(block["attribution"]);
    const licence = text(block["licence"]);
    return licence !== "" && attribution !== "" ? { licence, attribution } : null;
}

/**
 * Whether a licence lets its data be copied into the profile.
 *
 * @param licence - The licence's name.
 * @returns `true` for an open licence of the list, or for several joined by `+` that all are;
 *   `false` for any other, an unknown one included.
 * @example
 * allowsEmbedding("ODbL-1.0"); // true
 * allowsEmbedding("Licence Ouverte 2.0"); // true
 * allowsEmbedding("CC-BY-NC-4.0"); // false
 * allowsEmbedding("All rights reserved"); // false
 * allowsEmbedding("fr-lo"); // true — data.gouv.fr's identifier of the Licence Ouverte
 * allowsEmbedding("Licence Ouverte 2.0 + ODbL-1.0"); // true — a layer and its joined table
 */
export function allowsEmbedding(licence: string): boolean {
    // A layer that carries a joined table carries both licences, joined by "+": each must allow.
    const parts = licence.split("+").filter((part) => part.trim() !== "");
    return parts.length > 0 && parts.every(allowsOne);
}

/** Whether one licence lets its data be copied. */
function allowsOne(licence: string): boolean {
    const words = licence.toLowerCase().split(/[^a-z0-9]+/);
    // A NoDerivatives or NonCommercial clause restricts what a published map may do with the copy:
    // such a layer stays linked. Read as whole words — "CC BY France" holds no `nc`.
    if (words.some((w) => RESTRICTING.has(w))) return false;
    const key = words.join("");
    return REDISTRIBUTABLE.some((pattern) => pattern.test(key));
}
