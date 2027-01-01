/*!
 * @geoleaf-plugins/guided-tour — An entity to show the card of
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Opens the card of an entity of the open map, for the steps about cards. It takes one already on
 * screen, as near the middle as it can, so the map does not move.
 */
import { isUnknownRecord } from "@geoleaf/host-runtime";
import { hostMap, type TourHost } from "../tour/host-view.js";
import type { LayerTest } from "../tour/scene.js";
import type { Stage } from "../tour/stage.js";
import { showLayerLike } from "./example-layer.js";

interface Candidate {
    readonly layerId: string;
    /** `null`: its source gives it none. */
    readonly featureId: string | number | null;
    readonly distance: number;
    readonly feature: GeoJSON.Feature;
}

/** How many entities of a layer are looked at: a large one would hold the page. */
const LOOKED_AT = 400;
/** How long one may take to come on screen. */
const ARRIVAL = 4000;

/** Where an entity starts. */
export function firstPosition(
    geometry: GeoJSON.Geometry | null
): { lng: number; lat: number } | null {
    if (!geometry || !("coordinates" in geometry)) return null;
    let at: unknown = geometry.coordinates;
    while (Array.isArray(at) && Array.isArray(at[0])) at = at[0];
    const position: readonly unknown[] = Array.isArray(at) ? at : [];
    const [lng, lat] = position;
    return typeof lng === "number" && typeof lat === "number" ? { lng, lat } : null;
}

/** How far from the middle of the map, in halves of it; more than 1 is off screen. */
function distanceFromMiddle(geometry: GeoJSON.Geometry | null): number {
    const map = hostMap();
    const at = firstPosition(geometry);
    if (!map || !at) return Infinity;
    const size = map.getContainer();
    const point = map.latLngToPoint(at);
    const x = Math.abs((2 * point.x) / size.clientWidth - 1);
    const y = Math.abs((2 * point.y) / size.clientHeight - 1);
    return Math.max(x, y);
}

/** The identifier of an entity, wherever its source puts it. */
function idOf({ id, properties }: GeoJSON.Feature): string | number | null {
    const own = isUnknownRecord(properties) ? properties["id"] : undefined;
    return id ?? (typeof own === "string" || typeof own === "number" ? own : null);
}

function candidatesOf(host: TourHost, layerId: string): Candidate[] {
    const features = host.Layers?.getFeatures(layerId) ?? [];
    return features.slice(0, LOOKED_AT).flatMap((feature) => {
        const { properties, geometry } = feature;
        const featureId = idOf(feature);
        if (host.FeatureInfo?.canOpen(layerId, properties ?? {}) === false) return [];
        return [{ layerId, featureId, distance: distanceFromMiddle(geometry), feature }];
    });
}

/** The entity nearest to the middle of the map, among these layers when they are shown. */
export function nearestOf(
    host: TourHost,
    ids: readonly string[] = host.Layers?.listLayerIds() ?? []
): Candidate | null {
    const all = ids
        .filter((id) => host.Layers?.isVisible(id))
        .flatMap((id) => candidatesOf(host, id));
    return all.sort((a, b) => a.distance - b.distance)[0] ?? null;
}

/**
 * Opens a card, closed again when the steps about it are over.
 *
 * @param stage - The stage of the step.
 * @param layerId - The layer it must come from; any of them when absent, the open card included.
 * @returns `false`: nothing to open.
 */
export async function openExampleCard(
    { host, onLeave, until }: Stage,
    layerId?: string
): Promise<boolean> {
    const { FeatureInfo, MapAccess } = host;
    if (!FeatureInfo || !MapAccess) return false;
    const open = FeatureInfo.getOpenFeature();
    if (open && (layerId === undefined || open.layerId === layerId)) return true;
    // A theme changed for the example is still moving the map, and its entities are on their way.
    const nearest = (): Candidate | null =>
        nearestOf(host, layerId === undefined ? undefined : [layerId]);
    const inView = (): Candidate | null => {
        const one = nearest();
        return one && one.distance <= 1 ? one : null;
    };
    // An area may start off screen and still fill it: when its layer matters, the nearest will do.
    const found = (await until(inView, ARRIVAL)) ?? (layerId === undefined ? null : nearest());
    if (!found) return false;
    if (!MapAccess.openFeature(found.layerId, found.featureId, { feature: found.feature }))
        return false;
    onLeave(() => FeatureInfo.close());
    return true;
}

/** The example of a step about the cards of a kind of layer; the first kind the map has. */
export function openCardLike(...tests: readonly LayerTest[]): (stage: Stage) => Promise<boolean> {
    return async (stage) => {
        const layerId = await showLayerLike(stage, ...tests);
        return layerId !== null && openExampleCard(stage, layerId);
    };
}
