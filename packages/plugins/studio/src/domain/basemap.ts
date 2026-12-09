/*!
 * @geoleaf-plugins/studio — a basemap entry, from what the wizard asked
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The map knows seven basemap types (`tile`, `raster`, `maplibre`, `image`, `hillshade`, `wmts`,
 * `wms`). The wizard speaks of what the user has in hand — a tile template, a style, a PMTiles
 * archive, a WMS or a WMTS service — and writes the type the map reads: a template is `tile`, a
 * style is `maplibre`, a PMTiles archive is a `tile` whose address carries the `pmtiles://`
 * prefix the map registers. Nothing here names a provider: the presets are data.
 */

import { type JsonObject } from "./json.js";

/** What the wizard offers to add, by what the user has in hand. */
export type BasemapChoice =
    | { readonly kind: "xyz"; readonly url: string }
    | { readonly kind: "style"; readonly url: string }
    | { readonly kind: "pmtiles"; readonly url: string }
    | {
          readonly kind: "wms";
          readonly url: string;
          readonly layers: string;
          readonly format: string;
      }
    | {
          readonly kind: "wmts";
          readonly url: string;
          readonly layer: string;
          readonly tileMatrixSet: string;
          readonly format: string;
      };

/** The words of an entry the user gives whatever the kind. */
export interface BasemapLabels {
    readonly label: string;
    readonly attribution: string;
}

/**
 * Builds the entry of `basemaps.json` for a choice.
 *
 * @param id - The entry's identifier, also its key.
 * @param choice - What the user has in hand, addresses already checked.
 * @param labels - Its label and attribution.
 * @returns The entry, as the map reads it.
 * @example
 * basemapEntry("plan", { kind: "style", url: "https://example.org/style.json" },
 *   { label: "Plan", attribution: "© Example" });
 * // { id: "plan", label: "Plan", type: "maplibre", style: "https://example.org/style.json",
 * //   attribution: "© Example" }
 */
export function basemapEntry(id: string, choice: BasemapChoice, labels: BasemapLabels): JsonObject {
    const head: JsonObject = { id, label: labels.label || id };
    const tail: JsonObject = labels.attribution ? { attribution: labels.attribution } : {};
    switch (choice.kind) {
        case "xyz":
            return { ...head, type: "tile", url: choice.url, ...tail };
        case "pmtiles":
            return { ...head, type: "tile", url: `pmtiles://${choice.url}`, ...tail };
        case "style":
            return { ...head, type: "maplibre", style: choice.url, ...tail };
        case "wms":
            return {
                ...head,
                type: "wms",
                wms: {
                    url: choice.url,
                    layers: choice.layers,
                    format: choice.format,
                    transparent: choice.format !== "image/jpeg",
                    crs: "EPSG:3857",
                },
                ...tail,
            };
        case "wmts":
            return {
                ...head,
                type: "wmts",
                wmts: {
                    getCapabilitiesUrl: choice.url,
                    layer: choice.layer,
                    tileMatrixSet: choice.tileMatrixSet,
                    format: choice.format,
                },
                ...tail,
            };
    }
}

/**
 * Derives a free identifier from a label: lowercase, unaccented, dashes, and a number when the
 * name is taken.
 *
 * @param label - The label typed or offered.
 * @param taken - The identifiers in use.
 * @returns An identifier no entry uses.
 * @example
 * basemapId("Plan IGN", new Set(["plan-ign"])); // "plan-ign-2"
 */
export function basemapId(label: string, taken: ReadonlySet<string>): string {
    const base =
        label
            .normalize("NFD")
            .replace(/[̀-ͯ]/g, "")
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-+|-+$/g, "")
            .slice(0, 40) || "basemap";
    if (!taken.has(base)) return base;
    let n = 2;
    while (taken.has(`${base}-${n}`)) n += 1;
    return `${base}-${n}`;
}
