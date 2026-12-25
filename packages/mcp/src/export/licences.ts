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
 * Only the open licences named below allow it by themselves. Any other licence — a custom one,
 * "all rights reserved", a known name written another way — is not copied unless the user
 * confirmed it for that layer: copying data needs a licence that says so, and a name this list
 * does not know says nothing.
 */

/**
 * The open licences that allow redistribution, each by the identifiers it is known by — its SPDX
 * identifier, the short name a data portal gives it, its usual name — normalized: lower case,
 * letters and digits only. A name is on the list whole or it is not: "ODbL, all rights reserved"
 * and "CC-BY Non-Commercial" start like open licences and are none.
 */
const REDISTRIBUTABLE: ReadonlySet<string> = new Set([
    // Open Data Commons.
    ...["odbl", "odbl10", "odcodbl", "odcodbl10", "opendatabaselicense"],
    ...["odcby", "odcby10", "pddl", "pddl10", "odcpddl", "odcpddl10"],
    // Creative Commons: public domain, attribution, share-alike — never NC nor ND.
    ...["cc0", "cc010", "cczero", "publicdomain", "domainepublic"],
    ...["ccby", "ccby10", "ccby20", "ccby25", "ccby30", "ccby40"],
    ...["ccbysa", "ccbysa10", "ccbysa20", "ccbysa25", "ccbysa30", "ccbysa40"],
    // France: the Licence Ouverte of Etalab, and the identifiers data.gouv.fr gives it.
    ...["licenceouverte", "licenceouverte10", "licenceouverte20", "openlicence", "openlicence20"],
    ...["etalab", "etalab10", "etalab20", "frlo", "lov1", "lov2"],
    // The Open Government Licences.
    ...["ogl", "ogluk10", "ogluk20", "ogluk30", "oglcanada20"],
    "mit",
]);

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
 * @returns `true` for an open licence of the list, written as one of its identifiers, or for
 *   several joined by `+` that all are; `false` for any other — an unknown one, and a known one
 *   with words added.
 * @example
 * allowsEmbedding("ODbL-1.0"); // true
 * allowsEmbedding("Licence Ouverte 2.0"); // true
 * allowsEmbedding("CC-BY-NC-4.0"); // false
 * allowsEmbedding("All rights reserved"); // false
 * allowsEmbedding("CC-BY Non-Commercial 4.0"); // false
 * allowsEmbedding("ODbL, all rights reserved"); // false
 * allowsEmbedding("fr-lo"); // true — data.gouv.fr's identifier of the Licence Ouverte
 * allowsEmbedding("Licence Ouverte 2.0 + ODbL-1.0"); // true — a layer and its joined table
 */
export function allowsEmbedding(licence: string): boolean {
    // A layer that carries a joined table carries both licences, joined by "+": each must allow.
    const parts = licence.split("+").filter((part) => part.trim() !== "");
    return parts.length > 0 && parts.every(allowsOne);
}

/** Whether one licence is on the list, by its normalized name. */
function allowsOne(licence: string): boolean {
    return REDISTRIBUTABLE.has(licence.toLowerCase().replace(/[^a-z0-9]+/g, ""));
}
