/*!
 * @geoleaf/mcp — a profile prepared for offline reading
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * No new mode: the preparation is the offline module's own. The export declares each embedded
 * layer for offline reading — `offline.enabled`, with `maxFeatures`, which the schema requires
 * once enabled, set to the features the file holds — and the map's bounds, given or taken from
 * the embedded data. A linked layer is not declared: its source may be gone in the field.
 *
 * The offline engine is opt-in, and so is the button that opens its window: once a layer is
 * declared, the export switches both on — the `offline` module, and the profile's cache button —
 * or the map holds offline layers that nothing can download.
 *
 * A large GeoJSON is signalled: FlatGeobuf or PMTiles read faster and weigh less on a phone. So is
 * a profile with no basemap declared for offline download: its layers then show on an empty
 * background, offline.
 */

import {
    addModule,
    CORE_DIR,
    type DataAsset,
    type ProfileDraft,
    PROFILE_FILE,
    layerAssets,
    layerConfigPath,
    isJsonObject,
    materialize,
    moduleFilePath,
    readSummary,
    setValue,
} from "@geoleaf/profile-kit";

/** An embedded GeoJSON above this weight is signalled for offline use. */
const OFFLINE_GEOJSON_WARN_BYTES = 10 * 1024 * 1024;

/** `[west, south, east, north]`. */
export type Bbox = readonly [number, number, number, number];

/** What the offline preparation did. */
interface OfflineOutcome {
    readonly draft: ProfileDraft;
    readonly declared: readonly string[];
    readonly warnings: readonly string[];
}

function union(a: Bbox | null, b: Bbox | null): Bbox | null {
    if (a === null) return b;
    if (b === null) return a;
    return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])];
}

function summaryOf(asset: DataAsset): { count: number; bbox: Bbox | null } | null {
    const summary = readSummary(asset.summary);
    return summary === null ? null : { count: summary.count, bbox: summary.bbox };
}

/** The basemaps file, where a basemap is declared for offline download. */
const BASEMAPS_PATH = `${CORE_DIR}/basemaps.json`;

/** Whether a basemap of the profile is declared for offline download. */
function hasOfflineBasemap(draft: ProfileDraft): boolean {
    const file = draft.files.get(BASEMAPS_PATH);
    if (file === undefined) return false;
    const basemaps = materialize(file, () => undefined)["basemaps"];
    if (!isJsonObject(basemaps)) return false;
    return Object.values(basemaps).some((b) => isJsonObject(b) && b["offline"] === true);
}

/** The UI file, where the profile shows the button that opens the offline window. */
const UI_PATH = `${CORE_DIR}/ui.json`;

/**
 * Switches the offline engine on, and the button that opens its window: both are opt-in, and
 * neither the declared layers nor the bounds start them. The application must also run its
 * service worker (`modules.pwa`), which a profile cannot switch on — the README says so.
 */
function withOfflineEngine(draft: ProfileDraft): ProfileDraft {
    let next = addModule("offline").apply(draft);
    next = setValue(moduleFilePath("offline"), "/enabled", true).apply(next);
    return setValue(UI_PATH, "/ui/showCacheButton", true).apply(next);
}

/**
 * Declares the embedded layers for offline reading and sets the map's bounds.
 *
 * @param draft - The draft being exported.
 * @param embedded - The layers whose data is in the profile.
 * @param linked - The layers that read a source.
 * @param bounds - The bounds asked for, or `null` to take those of the embedded data.
 * @returns The draft, the layers declared, and the warnings for the README and the client.
 */
export function prepareOffline(
    draft: ProfileDraft,
    embedded: readonly string[],
    linked: readonly string[],
    bounds: Bbox | null
): OfflineOutcome {
    let next = draft;
    let extent: Bbox | null = null;
    const declared: string[] = [];
    const warnings = linked.map((id) => `${id}: linked, not available offline`);
    for (const id of embedded) {
        const asset = layerAssets(next, id)[0];
        const summary = asset === undefined ? null : summaryOf(asset);
        if (asset === undefined || summary === null || summary.count === 0) {
            warnings.push(`${id}: its feature count is unknown, not declared offline`);
            continue;
        }
        if (asset.path.endsWith(".geojson") && asset.size > OFFLINE_GEOJSON_WARN_BYTES) {
            warnings.push(
                `${id}: a GeoJSON of ${Math.round(asset.size / 1048576)} MB; FlatGeobuf or PMTiles weigh less offline`
            );
        }
        next = setValue(layerConfigPath(id), "/offline", {
            enabled: true,
            maxFeatures: summary.count,
        }).apply(next);
        extent = union(extent, summary.bbox);
        declared.push(id);
    }
    if (declared.length > 0) next = withOfflineEngine(next);
    if (!hasOfflineBasemap(next))
        warnings.push(
            "no basemap declared offline: true — offline, the layers show on an empty background"
        );
    const box = bounds ?? extent;
    if (box === null)
        warnings.push("no bounds given, and none known from the data: map.bounds not set");
    else
        next = setValue(PROFILE_FILE, "/map/bounds", [
            [box[1], box[0]],
            [box[3], box[2]],
        ]).apply(next);
    return { draft: next, declared, warnings };
}
