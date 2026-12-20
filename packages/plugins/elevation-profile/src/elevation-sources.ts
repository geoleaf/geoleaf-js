/*!
 * @geoleaf-plugins/elevation-profile — Which elevation answers
 *
 * The elevation declared to the plugin, else the active basemap's; then the fallback.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import { getGeoLeaf, Log } from "@geoleaf/host-runtime";

import type { DemDeclaration, PluginConfig } from "./config.js";
import type { DemEncoding } from "./dem-decode.js";
import { fillTemplate, type DemTiles, type TileReader } from "./dem-tiles.js";
import type { IElevationSource } from "./elevation-outcome.js";

/** The elevation block of a basemap, as the core declares it. */
interface BasemapDem {
    readonly demUrl?: unknown;
    readonly demEncoding?: unknown;
    readonly demMaxZoom?: unknown;
    readonly demAttribution?: unknown;
}

/**
 * Checks elevation tiles before anything is asked of them.
 *
 * 🛑 Refused, never corrected: an address that is not `https://` once resolved, one carrying
 * credentials, one missing a tile coordinate or holding a placeholder nothing fills, an unknown
 * encoding, and a missing credit — the licence of elevation data asks for it, and a guess would
 * credit the wrong owner.
 *
 * @param declared What the profile says.
 * @returns The tiles, or `null` when they are refused.
 */
export function checkDem(declared: DemDeclaration): (DemTiles & { attribution: string }) | null {
    const { url, encoding = "terrarium", maxZoom = 15, attribution } = declared;
    if (typeof url !== "string" || !["{z}", "{x}", "{y}"].every((c) => url.includes(c)))
        return null;
    if (encoding !== "terrarium" && encoding !== "mapbox") return null;
    if (typeof attribution !== "string" || attribution.trim() === "") return null;
    if (!Number.isInteger(maxZoom) || maxZoom < 0 || maxZoom > 24) return null;

    const sample = fillTemplate(url, 0, 0, 0);
    if (sample.includes("{")) return null;
    let resolved: URL;
    try {
        resolved = new URL(sample, globalThis.document?.baseURI);
    } catch {
        return null;
    }
    if (resolved.protocol !== "https:" || resolved.username || resolved.password) return null;
    return { url, encoding: encoding satisfies DemEncoding, maxZoom, attribution };
}

/**
 * The elevation the active basemap declares — for its relief, or else for its shading.
 *
 * @returns What it declares, or `null` when it has none, or none that is credited.
 */
function basemapDem(): DemDeclaration | null {
    const basemaps = getGeoLeaf()?.["Baselayers"] as { getActiveLayer?(): unknown } | undefined;
    const basemap = basemaps?.getActiveLayer?.() as
        { terrain?: BasemapDem; hillshade?: BasemapDem } | null | undefined;
    const declared = [basemap?.terrain, basemap?.hillshade].filter((block) => block?.demUrl);
    const credited = declared.find((block) => block?.demAttribution);
    if (!credited) {
        if (declared.length > 0) {
            Log.warn(
                "[elevation-profile] the active basemap declares elevation tiles without a" +
                    " demAttribution: they are not read for profiles."
            );
        }
        return null;
    }
    return {
        url: credited.demUrl as string,
        attribution: credited.demAttribution as string,
        ...(credited.demEncoding !== undefined && { encoding: credited.demEncoding as string }),
        ...(credited.demMaxZoom !== undefined && { maxZoom: credited.demMaxZoom as number }),
    };
}

/**
 * The sources to ask, in order, or `null` when one of them is refused.
 *
 * A refused source stops everything, the fallback included: whoever wrote the address believes
 * it is read, and an altitude from elsewhere would hide the mistake.
 *
 * @param config The plugin's configuration.
 * @param reader What reads the tiles.
 * @returns The sources, possibly none.
 */
export function elevationSources(
    config: Pick<PluginConfig, "dem" | "fallbackDem">,
    reader: TileReader
): IElevationSource[] | null {
    const first = config.dem ?? basemapDem();
    const declared: Array<[IElevationSource["id"], DemDeclaration | false | null]> = [
        [config.dem ? "dem" : "basemap", first],
        ["fallback", config.fallbackDem],
    ];
    const sources: IElevationSource[] = [];
    for (const [id, declaration] of declared) {
        if (!declaration) continue;
        const dem = checkDem(declaration);
        if (!dem) {
            Log.error(
                `[elevation-profile] the elevation tiles (${id}) are refused: they need an https://` +
                    " address with {z}, {x} and {y}, a known encoding and an attribution."
            );
            return null;
        }
        sources.push({
            id,
            attribution: dem.attribution,
            sample: (positions, signal) => reader.sample(dem, positions, signal),
        });
    }
    return sources;
}
