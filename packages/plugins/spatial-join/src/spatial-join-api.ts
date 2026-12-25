/*!
 * @geoleaf-plugins/spatial-join — Domain module
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Implementation behind the public façade of `@geoleaf-plugins/spatial-join`: when each join runs.
 *
 * A join runs once both its layers are there, then again after any write of either layer — a
 * point added, an OGC refresh, a contour layer built again by a theme. Writes are watched on
 * `document`: `geoleaf:layer:added` (a layer built) and `geoleaf:layer:updated` (a layer's store
 * written). A burst of writes gives one run, `debounceMs` after the last; the runs that write the
 * same contours never overlap — two joins counting different points into one layer each read the
 * other's write, the next waiting for the current.
 *
 * 🛑 **The plugin writes the contours, and that write is itself a `geoleaf:layer:updated`.** Two
 * things keep it from feeding itself. Its own write is bracketed (`_writing`): its synchronous
 * echo is ignored. And a write that would change nothing is not made (`withAggregates`): the
 * echo that arrives LATER — a layer with an attribute join completes its write asynchronously —
 * starts one run, which finds the values in place and stops there.
 *
 * `public-api.ts` only delegates here (INV-FACADE).
 */

import { getGeoLeaf, Log, errorMessage } from "@geoleaf/host-runtime";

import { getPluginConfig, type JoinDeclaration, type PluginConfig } from "./config.js";
import { DeclaredPoints } from "./declared-points.js";
import { runJoin, type LayersSeam } from "./join-run.js";
import {
    clearReports,
    emptyReport,
    getReport,
    publishReport,
    type SpatialJoinReport,
} from "./report.js";
import { validateJoins } from "./validate.js";

let _wired = false;
let _config: PluginConfig | null = null;
let _joins: JoinDeclaration[] = [];
const _timers = new Map<string, ReturnType<typeof setTimeout>>();
/** Per contour layer, the last run queued: the runs that write one layer, one after the other. */
const _chains = new Map<string, Promise<unknown>>();
/** Bumped by every stop: a run of an earlier start is stale, so it writes and reports nothing. */
let _epoch = 0;
/** Per layer, how many writes the plugin did not make itself. */
const _generation = new Map<string, number>();
const _writing = new Set<string>();
/** What was read of the point layers the map has not loaded, for the runs that follow. */
const _declaredPoints = new DeclaredPoints();
/** Aborted by a stop, so that a read of a layer not shown ends with the application. */
let _abort = new AbortController();

const layers = (): LayersSeam => (getGeoLeaf()?.["Layers"] ?? {}) as LayersSeam;
const generationOf = (layerId: string): number => _generation.get(layerId) ?? 0;

/** One run of a join, queued after the runs writing the same contours. Resolves with its report. */
function enqueue(join: JoinDeclaration): Promise<SpatialJoinReport | null> {
    const run = async (): Promise<SpatialJoinReport | null> => {
        const epoch = _epoch;
        const start = [generationOf(join.points), generationOf(join.contours)];
        let report: SpatialJoinReport | null;
        try {
            report = await runJoin(join, {
                layers: layers(),
                useWorker: _config?.worker !== false,
                isStale: () =>
                    epoch !== _epoch ||
                    generationOf(join.points) !== start[0] ||
                    generationOf(join.contours) !== start[1],
                writing: (layerId, on) => (on ? _writing.add(layerId) : _writing.delete(layerId)),
                declaredPoints: _declaredPoints,
                signal: _abort.signal,
            });
        } catch (err) {
            Log.warn(`[SpatialJoin] the join "${join.id}" failed:`, err);
            report = emptyReport(join.id, "error", String(errorMessage(err) ?? err));
        }
        if (report && _config) publishReport(report);
        return report;
    };
    const next = (_chains.get(join.contours) ?? Promise.resolve()).then(run);
    _chains.set(
        join.contours,
        next.catch(() => undefined)
    );
    return next;
}

/** Asks for a run of a join, once the writes have gone quiet. */
function schedule(join: JoinDeclaration): void {
    const pending = _timers.get(join.id);
    if (pending) clearTimeout(pending);
    _timers.set(
        join.id,
        setTimeout(() => {
            _timers.delete(join.id);
            void enqueue(join);
        }, _config?.debounceMs ?? 0)
    );
}

/** A layer was built or written: the joins that read it run again. */
function onLayerEvent(e: Event): void {
    const layerId = (e as CustomEvent<{ layerId?: string }>).detail?.layerId;
    if (!layerId || _writing.has(layerId)) return;
    _generation.set(layerId, generationOf(layerId) + 1);
    _declaredPoints.forget(layerId);
    for (const join of _joins) {
        if (join.points === layerId || join.contours === layerId) schedule(join);
    }
}

/**
 * Starts the plugin on the current application: reads the joins, reports those that cannot run,
 * and runs the others — at once for the layers already there, later for the rest.
 *
 * @returns `false` when the profile switched the plugin off, `true` once it watches its layers.
 * @example
 * startSpatialJoin(); // → true
 */
function startSpatialJoin(): boolean {
    if (_config) return true;
    const config = getPluginConfig();
    if (!config.enabled) return false;
    _config = config;
    const { runnable, refused } = validateJoins(config.joins);
    for (const [id, reason] of refused) {
        Log.warn(`[SpatialJoin] the join "${id}" is refused: ${reason}`);
        publishReport(emptyReport(id, "refused", reason));
    }
    _joins = runnable;
    document.addEventListener("geoleaf:layer:added", onLayerEvent);
    document.addEventListener("geoleaf:layer:updated", onLayerEvent);
    for (const join of _joins) schedule(join);
    return true;
}

/**
 * Takes the plugin down: listeners, pending runs and reports. A run in progress ends without
 * publishing. The plugin can start again on the next application.
 *
 * @example
 * stopSpatialJoin();
 */
export function stopSpatialJoin(): void {
    _epoch++;
    _abort.abort();
    _abort = new AbortController();
    _declaredPoints.clear();
    document.removeEventListener("geoleaf:layer:added", onLayerEvent);
    document.removeEventListener("geoleaf:layer:updated", onLayerEvent);
    for (const timer of _timers.values()) clearTimeout(timer);
    _timers.clear();
    _chains.clear();
    _generation.clear();
    _writing.clear();
    _joins = [];
    _config = null;
    clearReports();
}

/**
 * Runs a join now, without waiting for a write — after the host changed something the plugin
 * cannot see, a field of the points edited in place, say. The points of a layer the map has not
 * loaded are read again from their source.
 *
 * @param id - The join's id.
 * @returns Its report once the run ends. For a refused join, its refusal; `null` for an unknown id,
 *   or when the run gave up because a layer changed meanwhile (the run that change asked for
 *   follows).
 * @example
 * const report = await refreshJoin("sites-par-zone");
 */
export function refreshJoin(id: string): Promise<SpatialJoinReport | null> {
    const join = _joins.find((j) => j.id === id);
    if (!join) return Promise.resolve(getReport(id));
    _declaredPoints.forget(join.points);
    return enqueue(join);
}

/**
 * Starts the plugin when the application is ready, and at once when it already is (a plugin
 * loaded after the boot).
 *
 * @example
 * initLifecycle();
 */
export function initLifecycle(): void {
    if (_wired || typeof document === "undefined") return;
    _wired = true;
    document.addEventListener("geoleaf:app:ready", () => startSpatialJoin());
    // The map adapter exists once the app has booted: a plugin loaded later starts at once.
    if (getGeoLeaf()?.Core?.getMap?.()) startSpatialJoin();
}
