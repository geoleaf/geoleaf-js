/*!
 * GeoLeaf Core (feature-info capability) — Content that follows its feature
 * © 2026 Mattieu Pottier — MIT License
 *
 * A card shows the feature as it was when it was opened. When its layer is written again — live
 * measurements, an edit — the card is drawn again here, touching only what changed: the focus, the
 * place in a long card and an open photo stay as they are.
 * https://geoleaf.dev
 */
import { Layers } from "../../../api/geoleaf.layers.js";
import type { GeoLeafFeatureClickDetail } from "../types.js";

/** A detail of the card's own: it is rewritten as the feature changes, and the event's is not. */
export function ownDetail(detail: GeoLeafFeatureClickDetail): GeoLeafFeatureClickDetail {
    return { ...detail, properties: { ...detail.properties }, lngLat: { ...detail.lngLat } };
}

/** Gives an object the content of another, and keeps the object itself. */
function rewriteInPlace(target: Record<string, unknown>, fresh: Record<string, unknown>): void {
    for (const key of Object.keys(target)) {
        if (!(key in fresh)) Reflect.deleteProperty(target, key);
    }
    Object.assign(target, fresh);
}

/**
 * Reads the feature again from its layer.
 *
 * The properties are rewritten IN PLACE: a button drawn earlier keeps this very object, and would
 * otherwise act on the values of the opening.
 *
 * @param detail - The card's own detail, rewritten.
 * @param layerId - The layer that was written.
 * @returns `false` when the card is not concerned, or when its feature left the layer: what it last
 *   said stays on screen.
 */
export function rereadFeature(detail: GeoLeafFeatureClickDetail, layerId: string): boolean {
    const { featureId } = detail;
    if (detail.layerId !== layerId || featureId === null || featureId === undefined) return false;
    const feature = Layers.getFeatureById(layerId, featureId);
    if (!feature) return false;
    rewriteInPlace(detail.properties, feature.properties ?? {});
    if (feature.geometry?.type === "Point") {
        const [lng, lat] = feature.geometry.coordinates;
        if (lng !== undefined && lat !== undefined) Object.assign(detail.lngLat, { lng, lat });
    }
    return true;
}

/** Whether two elements differ by their children only. */
function isSameShell(a: Node, b: Node): boolean {
    return a.cloneNode(false).isEqualNode(b.cloneNode(false));
}

/**
 * Brings what is on screen to what it must now say.
 *
 * The comparison is with what was DRAWN, not with what is on screen: a gallery turned to its third
 * photo has not changed, and stays there.
 *
 * @param live - The node on screen.
 * @param drawn - What was drawn there, as {@link Node.cloneNode} kept it.
 * @param next - What must be there now. Its changed parts are moved to the screen.
 */
export function patchContent(live: Node, drawn: Node, next: Node): void {
    if (drawn.isEqualNode(next)) return;
    const lives = [...live.childNodes];
    const drawns = [...drawn.childNodes];
    const nexts = [...next.childNodes];
    const isAligned =
        nexts.length > 0 &&
        nexts.length === drawns.length &&
        lives.length === drawns.length &&
        isSameShell(drawn, next);
    if (!isAligned) {
        live.parentNode?.replaceChild(next, live);
        return;
    }
    lives.forEach((child, i) => {
        const [before, after] = [drawns[i], nexts[i]];
        if (before && after) patchContent(child, before, after);
    });
}
