/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * The layers being loaded, and how long the others wait for them.
 *
 * A set of layers — the boot's, a theme's — used to be waited for whole: one server that took the
 * connection and never answered held the start of the application, the theme bar and every other
 * message until its own deadline, twice in a row, since the boot and the start theme both ask for
 * the layer. Now:
 *
 * - a layer being loaded is loaded once: a second request joins the first;
 * - a set is waited for as long as it progresses: once nothing has landed for three seconds,
 *   what is left is LATE. The set goes on without it, nobody waits for it again, and its own load
 *   continues — the layer joins the map when it lands.
 *
 * The patience starts again at each layer that lands, so that a slow network, where every layer
 * takes its time, still shows a whole set.
 */

/** How long a set waits after the last layer that landed, in milliseconds. */
const PATIENCE_MS = 3000;

/** One layer of a set, and its load under way. */
export interface PendingLoad {
    /**
     * The layer's id, or `undefined` when the caller knows none: it is then never remembered as
     * late, and every set waits for it again.
     */
    id: string | undefined;
    load: Promise<unknown>;
}

/** Loads under way, by layer and reader, with the map they load into. */
const _loads = new Map<string, { map: unknown; load: Promise<unknown> }>();

/** Layers a set went on without, until their load ends. */
const _late = new Set<string>();

/**
 * Starts the load of a layer, or joins the one under way for the same map. A load started for a
 * map since destroyed is not joined: it can only end in failure.
 *
 * @param key - The layer, and the plugin that reads it when there is one.
 * @param map - The map it loads into.
 * @param start - Starts the load; not called when one is joined.
 * @returns The load.
 */
export function joinPendingLoad<T>(key: string, map: unknown, start: () => Promise<T>): Promise<T> {
    const under = _loads.get(key);
    if (under && under.map === map) return under.load as Promise<T>;
    const load = start().finally(() => {
        if (_loads.get(key)?.load === load) _loads.delete(key);
    });
    _loads.set(key, { map, load });
    return load;
}

/** Whether a layer is being loaded, late or not. */
export function isAnyLayerLoading(): boolean {
    return _loads.size > 0;
}

/** Forgets which layers are late: a new boot waits for all of its layers. */
export function forgetLateLoads(): void {
    _late.clear();
}

/**
 * How many of these layers a set went on without, their load still under way.
 *
 * @param layerIds - The layers that were asked for.
 * @returns The count.
 */
export function countLateLoads(layerIds: readonly string[]): number {
    return layerIds.filter((id) => _late.has(id)).length;
}

/** Leaves a load behind: it is late until it ends, and then handed to `onLate`. */
function _leaveBehind({ id, load }: PendingLoad, onLate?: (id?: string) => void): void {
    if (id !== undefined) _late.add(id);
    const land = (): void => {
        if (id !== undefined) _late.delete(id);
        onLate?.(id);
    };
    load.then(land, land);
}

/**
 * Waits for a set of loads as long as it progresses, then goes on without the late ones.
 *
 * @param set - The loads, already started.
 * @param onLate - Called when a load left behind ends, loaded or not.
 * @returns What each load resolved to, in order, `null` for a late one; rejects as soon as a load
 *   still waited for does.
 * @example
 * const layers = await settleWithin([{ id: "sites", load: loadLayer("sites") }]);
 */
export function settleWithin(
    set: readonly PendingLoad[],
    onLate?: (id?: string) => void
): Promise<unknown[]> {
    return new Promise((resolve, reject) => {
        const results: unknown[] = set.map(() => null);
        const waited = new Set(set.filter(({ id }) => id === undefined || !_late.has(id)));
        const landed = new Set<PendingLoad>();
        let timer: ReturnType<typeof setTimeout> | undefined;
        let isOver = false;
        const end = (): void => {
            isOver = true;
            clearTimeout(timer);
            for (const one of set) if (!landed.has(one)) _leaveBehind(one, onLate);
            resolve(results);
        };
        const goOn = (): void => {
            clearTimeout(timer);
            if (waited.size === 0) end();
            else timer = setTimeout(end, PATIENCE_MS);
        };
        set.forEach((one, i) => {
            one.load.then(
                (value) => {
                    if (isOver) return;
                    results[i] = value;
                    landed.add(one);
                    waited.delete(one);
                    goOn();
                },
                (err: unknown) => {
                    if (isOver || !waited.has(one)) return;
                    isOver = true;
                    clearTimeout(timer);
                    reject(err instanceof Error ? err : new Error(String(err)));
                }
            );
        });
        goOn();
    });
}
