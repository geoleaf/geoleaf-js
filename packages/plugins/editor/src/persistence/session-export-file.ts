/*!
 * @geoleaf-plugins/editor — Session GeoJSON export: the file
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Exports the entities created during the current browsing session as GeoJSON — what
 * `session-export.ts` tracked. A chunk of its own, fetched when the export is asked for: it is a
 * gesture of the end of a session, and the editor's boot does not carry it.
 */
import { Log, downloadBlob } from "@geoleaf/host-runtime";

import { resolveFeatureId } from "../feature-id.js";

import { isSessionFeature } from "./session-export.js";

/** The internal properties, removed before export. */
const _STRIP = new Set([
    "_layerConfig",
    "_popupConfig",
    "_sidepanelConfig",
    "_tooltipConfig",
    "_syncStatus",
]);

interface LayerData {
    listLayerIds?(): string[];
    getFeatures?(layerId: string): unknown[];
}

function _layers(): LayerData | null {
    return (
        (Reflect.get(globalThis, "GeoLeaf") as { Layers?: LayerData } | undefined)?.Layers ?? null
    );
}

/**
 * Removes an entity's internal properties.
 *
 * @param feature - Entity as the host layer carries it.
 * @returns an exportable copy.
 */
function _strip(feature: {
    id?: unknown;
    geometry?: unknown;
    properties?: Record<string, unknown> | null;
}): Record<string, unknown> {
    const properties = Object.fromEntries(
        Object.entries(feature.properties ?? {}).filter(([key]) => !_STRIP.has(key))
    );
    return { type: "Feature", id: feature.id, geometry: feature.geometry, properties };
}

/**
 * Gathers the session's entities from their host layers.
 *
 * @returns the tracked entities, cleaned of their internal properties.
 */
export function collectSessionFeatures(): Record<string, unknown>[] {
    const layers = _layers();
    if (!layers?.listLayerIds || !layers.getFeatures) return [];
    const out: Record<string, unknown>[] = [];
    for (const layerId of layers.listLayerIds()) {
        let features: unknown[];
        try {
            features = layers.getFeatures(layerId) ?? [];
        } catch (e) {
            // A declared but never-loaded layer throws; it must not blind the
            // export to the others — same guard as `drawing/poi-snap.ts`.
            Log.debug("[editor/session-export] Layer unreadable, skipped:", layerId, e);
            continue;
        }
        for (const raw of features) {
            const f = raw as { id?: string | number; properties?: Record<string, unknown> | null };
            // Same reading order as the picker and the duplicate guard — `../feature-id.js`.
            const rawId = resolveFeatureId(f);
            if (rawId === "") continue;
            if (!isSessionFeature(rawId)) continue;
            out.push(_strip(f));
        }
    }
    return out;
}

/** Today's date as `YYYY-MM-DD`, for the file name. */
function _today(): string {
    return new Date().toISOString().slice(0, 10);
}

/**
 * Downloads a GeoJSON of the entities created during this session.
 *
 * ⚠️ `@geoleaf/host-runtime`'s `downloadBlob` rather than a local anchor
 * factory: the source carried a 12-line copy of it (`_download`), while the
 * seam already existed.
 *
 * @returns the number of exported entities — `0` when there is nothing to export.
 */
export async function exportSessionFeatures(): Promise<number> {
    const features = collectSessionFeatures();
    if (!features.length) return 0;
    const json = JSON.stringify({ type: "FeatureCollection", features }, null, 2);
    const blob = new Blob([json], { type: "application/geo+json" });
    await downloadBlob(blob, `geoleaf-session-${_today()}.geojson`);
    return features.length;
}
