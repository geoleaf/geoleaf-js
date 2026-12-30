/*!
 * @geoleaf-plugins/editor — A point just drawn: is it already on the map?
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * What a drawn point goes through before its form: an entity already there is asked about. The
 * search and the question are those of the placement mode, which a host arms by itself.
 */
import { getEditorConfig } from "../config.js";
import { _getLabel, _notify } from "../internal.js";
import { askAboutNeighbour, DEFAULT_SNAP_METERS } from "./placement-mode.js";
import { findNearbyFeature, type SnappedFeature } from "./poi-snap.js";
import type { TerraDrawAdapterInstance } from "./terra-draw-adapter.js";

/** What the point is handed to, once settled. */
interface DrawnPointHandlers {
    /** Opens its creation form. */
    create(): void;
    /** Takes the point off the map: it is no new entity. */
    discard(): void;
    /** Opens the entity already there; `false` when it could not be. */
    editExisting(layerId: string, featureId: string): Promise<boolean>;
}

/**
 * Settles a point just drawn: its form opens, unless an entity is already there — the user then
 * says whether to modify that one, to create all the same, or to give up.
 *
 * @param adapter - The drawing engine, started.
 * @param drawnId - The point's id in the engine.
 * @param handlers - What it is handed to.
 */
export function settleDrawnPoint(
    adapter: TerraDrawAdapterInstance,
    drawnId: string,
    handlers: DrawnPointHandlers
): void {
    // The next tap answers the question or the form: it draws no second point.
    adapter.setMode(null);
    const drawn = adapter.getFeature(drawnId)?.geometry;
    if (drawn?.type !== "Point") return;
    const [lng = 0, lat = 0] = drawn.coordinates;
    const near = findNearbyFeature(
        { lat, lng },
        getEditorConfig().poiSnapMeters ?? DEFAULT_SNAP_METERS
    );
    if (!near) return handlers.create();
    void askAboutNeighbour(near).then((intent) => {
        if (intent === "create") return handlers.create();
        handlers.discard();
        return intent === "edit" ? editInstead(handlers, near) : undefined;
    });
}

/** Opens the entity already there, or says why it cannot be. */
async function editInstead(handlers: DrawnPointHandlers, near: SnappedFeature): Promise<void> {
    if (!near.id) _notify("error", _getLabel("editor.error.noFeatureId"));
    else if (!(await handlers.editExisting(near.layerId, near.id)))
        _notify("error", _getLabel("editor.placement.editUnavailable"));
}
