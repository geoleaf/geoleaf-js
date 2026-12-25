/*!
 * @geoleaf-plugins/editor — Putting back the geometry of an entry kept across a reload
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The two ways an entry found again gets its geometry back, then its form: a shape is given to
 * the drawing engine, a captured position gets its marker. Part of the chunk fetched on demand
 * (`local-draft-engine.ts`): nothing here boots with the editor.
 */

import { openAddForm, openCaptureForm } from "./add-form/placement-form.js";
import { placeAt } from "./drawing/placement-mode.js";
import type { TerraDrawAdapterInstance } from "./drawing/terra-draw-adapter.js";
import { resumeCreate } from "./events.js";
import type { LocalDraft } from "./local-draft.js";

/** Whether a kept geometry is one the drawing engine holds: a point, a line or a polygon. */
function _isDrawable(feature: {
    geometry: { type: string };
}): feature is Parameters<TerraDrawAdapterInstance["addFeature"]>[0] {
    return ["Point", "LineString", "Polygon"].includes(feature.geometry.type);
}

/**
 * Gives a shape kept across a reload back to the drawing engine, and opens its form again —
 * the layer chosen, the values put back. From there it is a draft like any other: Cancel
 * removes it, Save submits it.
 *
 * @param adapter - The drawing engine, started.
 * @param kept - The entry, as `readLocalDraft` handed it.
 * @returns `false` when the engine refused the shape, or when no bridge is wired: nothing was
 *   opened, and the entry stays kept.
 * @example
 * if (!resumeDrawnShape(adapter, kept)) notifyUnavailable();
 */
export function resumeDrawnShape(adapter: TerraDrawAdapterInstance, kept: LocalDraft): boolean {
    const feature = {
        type: "Feature",
        geometry: kept.geometry,
        properties: { ...kept.properties },
    };
    if (!_isDrawable(feature)) return false;
    const id = adapter.addFeature(feature);
    if (!id) return false;
    const opened = resumeCreate(adapter, id, kept);
    // No bridge to open the form: the shape just given is taken back, the entry stays kept.
    if (!opened) adapter.removeFeatures([id]);
    return opened;
}

/**
 * Puts a position kept across a reload back on the map — its marker, draggable as after a
 * tap — and opens its form again, the layer chosen and the values put back.
 *
 * The duplicate guard is not asked again: the user answered it before the reload.
 *
 * @param kept - The entry, as `readLocalDraft` handed it.
 * @returns `false` when the entry carries no position: nothing was opened, and it stays kept.
 * @example
 * if (!resumeCapture(kept)) notifyUnavailable();
 */
export function resumeCapture(kept: LocalDraft): boolean {
    const [lng, lat] = kept.geometry.type === "Point" ? kept.geometry.coordinates : [];
    if (typeof lng !== "number" || typeof lat !== "number") return false;
    let reopened = false;
    void placeAt(
        { lat, lng },
        null,
        (result) => {
            if (!result.latlng) return;
            // The first report opens the form; the next ones are drags of the marker.
            if (reopened) return openAddForm(result.latlng);
            reopened = true;
            openCaptureForm(
                {
                    ...result.latlng,
                    ...(kept.accuracy !== undefined && { accuracy: kept.accuracy }),
                },
                { layerId: kept.layerId, values: kept.values }
            );
        },
        0
    );
    return reopened;
}
