/*!
 * @geoleaf-plugins/guided-tour — An elevation profile to look at
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Draws the profile of a path of the map, as the button of its card does. A profile the user has
 * opened stays.
 */
import type { LayerTest } from "../../tour/scene.js";
import type { Stage } from "../../tour/stage.js";
import { findMark } from "../../tour/marks.js";
import { showLayerLike } from "../example-layer.js";
import { firstPosition, nearestOf } from "../example-card.js";
import { hasAction, isCircuit } from "../card-fields.js";

const OPEN_ACTION = "elevation-profile.open";
/** The tiles of the altitudes are fetched for the example. */
const TIMEOUT = 12_000;

/** A layer of lines whose cards open their profile. */
export const hasProfile = hasAction(OPEN_ACTION);
/** A path says more than a railway: it is taken first. */
const isPath: LayerTest = (layer) => isCircuit(layer) && hasProfile(layer);

/** Draws a profile in the panel. `false`: no path in view, or no altitude. */
export async function openProfile(stage: Stage): Promise<boolean> {
    const isDrawn = (): HTMLElement | null => findMark("elevation.curve");
    if (isDrawn()) return true;
    const layerId = await showLayerLike(stage, isPath, hasProfile);
    if (layerId === null) return false;
    const path = await stage.until(() => nearestOf(stage.host, [layerId]));
    if (!path) return false;
    const { featureId, feature } = path;
    const lngLat = firstPosition(feature.geometry) ?? undefined;
    const detail = {
        actionId: OPEN_ACTION,
        layerId,
        featureId,
        lngLat,
        properties: feature.properties,
    };
    document.dispatchEvent(new CustomEvent("geoleaf:popup:action", { detail }));
    return (await stage.until(isDrawn, TIMEOUT)) !== null;
}
