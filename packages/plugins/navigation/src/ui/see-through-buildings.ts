/*!
 * @geoleaf-plugins/navigation — See-through buildings for a running session
 *
 * Lets the driver see the route through the basemap's 3D buildings, for the length of a session.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import { getNativeMap } from "@geoleaf/host-runtime";

/**
 * ## What hides the route
 *
 * With a terrain, the engine drapes every ground layer — lines included — on the relief, and
 * tests that relief against the depth the buildings wrote. A route ranked ABOVE the buildings is
 * therefore still hidden by the ones standing in front of it: under a tilted camera the line
 * stopped right after a turn. Without a terrain the engine draws such a line over the buildings,
 * and there is nothing to mend: this module then leaves the map alone.
 *
 * ## Why the opacity AND the order
 *
 * A translucent building writes its depth all the same, so fading it is not enough: the route,
 * drawn after it, still fails the depth test. The buildings are drawn AFTER the ground layers,
 * and translucent: the route is then under them, and shows through. The labels those buildings
 * now cover stay readable for the same reason.
 *
 * ## What is touched, and what is not
 *
 * The extrusions of the BASEMAP only. A layer the integrator declared keeps its rank and its
 * paint: the core owns both, and a profile that extrudes its own data chose to show it. No route
 * layer is read or written here: this package draws no route and does not know which layer holds
 * it — "after every ground layer" needs no name.
 *
 * Everything is given back when the session ends, and when the terrain goes away. A basemap
 * switch replaces the style and drops what was written: the next `styledata` writes it again.
 */

/** Enough to read a block as a building, little enough to read the route behind it. */
const SEE_THROUGH_OPACITY = 0.35;

const OPACITY = "fill-extrusion-opacity";

/** The layer types the engine drapes on the terrain. */
const GROUND_TYPES: ReadonlySet<string> = new Set([
    "background",
    "fill",
    "line",
    "raster",
    "hillshade",
    "color-relief",
]);

/** The prefix of every layer the core creates — its data layers, never the basemap's. */
const CORE_LAYER_PREFIX = "gl-";

/** The slice of the engine this needs — all of it public API. */
interface BuildingCapableMap {
    getLayersOrder(): string[];
    getLayer(id: string): { type: string } | undefined;
    getTerrain(): unknown;
    getPaintProperty(id: string, name: string): unknown;
    setPaintProperty(id: string, name: string, value: unknown): void;
    moveLayer(id: string, beforeId?: string): void;
    on(type: string, listener: () => void): unknown;
    off(type: string, listener: () => void): unknown;
}

/** What one building layer was before the session changed it. */
interface Original {
    /** Its declared opacity; `undefined` when the style declared none. */
    readonly opacity: unknown;
    /** What this module wrote in its place: anything else read back means a new style. */
    readonly written: number;
    /** Every layer drawn after it, in order, or `null` while it has not been moved. */
    followers: readonly string[] | null;
}

/**
 * The opacity to write over `declared`.
 *
 * Always different from a declared constant: reading it back is how a style that was replaced is
 * told from one already handled.
 *
 * @param declared The style's own value.
 * @returns The opacity, never higher than a declared constant.
 */
function fadedOpacity(declared: unknown): number {
    return typeof declared === "number" && declared <= SEE_THROUGH_OPACITY
        ? declared * 0.99
        : SEE_THROUGH_OPACITY;
}

/**
 * Makes the basemap's buildings see-through until the returned function is called.
 *
 * @returns Gives every building its opacity and its place back, and stops listening. Idempotent.
 *          With no map, or an engine that cannot list its layers, nothing happens and nothing
 *          throws: guidance must run without this comfort.
 */
export function makeBuildingsSeeThrough(): () => void {
    const map = getNativeMap<BuildingCapableMap>();
    if (typeof map?.getLayersOrder !== "function" || typeof map.moveLayer !== "function") {
        return () => {};
    }
    const originals = new Map<string, Original>();

    /** Fades `id`; `true` when the style's own value was there — first pass, or a new style. */
    const fade = (id: string): boolean => {
        const opacity = map.getPaintProperty(id, OPACITY);
        const known = originals.get(id);
        if (known && known.written === opacity) return false;
        const written = fadedOpacity(opacity);
        originals.set(id, { opacity, written, followers: known?.followers ?? null });
        map.setPaintProperty(id, OPACITY, written);
        return true;
    };

    /** Draws `id` after the topmost ground layer, unless it already is. */
    const raise = (id: string, fresh: boolean): void => {
        const order = map.getLayersOrder();
        const at = order.indexOf(id);
        let top = order.length - 1;
        while (top > at && !GROUND_TYPES.has(map.getLayer(order[top] ?? "")?.type ?? "")) top--;
        if (top === at) return;
        const original = originals.get(id);
        if (original && (fresh || !original.followers)) original.followers = order.slice(at + 1);
        map.moveLayer(id, order[top + 1]);
    };

    const giveBack = (): void => {
        // The reverse of the order they were raised in: each finds its own next layer in place.
        for (const [id, original] of [...originals].reverse()) {
            originals.delete(id);
            if (!map.getLayer(id)) continue;
            if (map.getPaintProperty(id, OPACITY) === original.written) {
                map.setPaintProperty(id, OPACITY, original.opacity);
            }
            // The anchor is looked up first: the engine loses a layer moved before an absent one.
            const next = original.followers?.find((other) => map.getLayer(other));
            if (next) map.moveLayer(id, next);
        }
    };

    const reconcile = (): void => {
        try {
            if (!map.getTerrain()) return giveBack();
            const buildings = map
                .getLayersOrder()
                .filter(
                    (id) =>
                        !id.startsWith(CORE_LAYER_PREFIX) &&
                        map.getLayer(id)?.type === "fill-extrusion"
                );
            // Topmost first, each inserted under the previous one: their own order is kept.
            for (const id of buildings.reverse()) raise(id, fade(id));
        } catch {
            // A style still loading refuses the writes: its own `styledata` calls back.
        }
    };

    map.on("styledata", reconcile);
    map.on("terrain", reconcile);
    reconcile();

    return () => {
        map.off("styledata", reconcile);
        map.off("terrain", reconcile);
        try {
            giveBack();
        } catch {
            // The style is being replaced, or the map is gone: nothing of ours survives either.
        }
    };
}
