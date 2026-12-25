/*!
 * @geoleaf/core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * @file source-yield.ts
 * @description Tells which tiled sources of the map gave nothing at all, from the engine's own
 * events — for the basemap (`kernel/basemaps/basemap-failure.ts`) and for the tiled layers
 * (`kernel/geojson/layers/tiled-layer-watch.ts`), which say it to the user.
 *
 * The engine reports a refused tile on `error`, and goes on. A tile answered 404 it reports as no
 * error: it reads it as « nothing here ». Two verdicts, then, which are not the same sentence:
 *   · `refused` — the source's description, or its tiles, were refused and none came;
 *   · `absent` — the server answers, and has nothing for what the map shows. It may be a wrong
 *     address as well as data that lies elsewhere: only « nothing came for this area » is true.
 *
 * A source that gave ONE tile gets no verdict, nor does a single missing tile. Off the network
 * nothing is judged: a tile that is not in the cache says nothing of its source.
 */

/** What a source that gave nothing is told to be — see the header of this file. */
type SourceVerdict = "refused" | "absent";

/** The map members read here. */
interface SourceEventMap {
    on(type: string, listener: (event: SourceEvent) => void): unknown;
    off(type: string, listener: (event: SourceEvent) => void): unknown;
    /** Whether no tile is on its way. Optional: a map that does not say is taken as settled. */
    areTilesLoaded?(): boolean;
}

/** What to watch, and what to do of a verdict. */
interface SourceYieldActs {
    /** Whether a source is watched. Asked at each event, and again before a verdict. */
    readonly watches: (sourceId: string) => boolean;
    /** Called with the sources that gave nothing, together; each once until it gives a tile. */
    readonly onVerdicts: (verdicts: ReadonlyMap<string, SourceVerdict>, hasLive: boolean) => void;
    /** Called when a source gives its first tile. */
    readonly onLive?: (sourceId: string) => void;
}

/** What the engine's `error` and `sourcedata` events carry, as read here. */
interface SourceEvent {
    sourceId?: string;
    sourceDataType?: string;
    source?: { type?: string };
    tile?: { state?: string; latestFeatureIndex?: unknown };
    /** The map, on every event of the engine. */
    target?: unknown;
}

interface Tally {
    isLive: boolean;
    isJudged: boolean;
    refused: number;
    absent: number;
}

/** How long after a missing tile the sources are judged, in milliseconds: the others answer. */
const JUDGE_DELAY_MS = 3_000;
/** Missing tiles from which a source that gave none is judged. */
const MIN_MISSING_TILES = 2;
/** How many times an `absent` verdict waits for the tiles still on their way. */
const MAX_WAITS = 4;

/** A vector tile answered 404 is `loaded` too: the engine then builds it without an index. */
function _isAbsent(event: SourceEvent): boolean {
    if (event.tile?.state === "errored") return true;
    return event.source?.type === "vector" && !event.tile?.latestFeatureIndex;
}

function _verdictOf(tally: Tally): SourceVerdict | null {
    if (tally.isLive || tally.isJudged) return null;
    if (tally.refused >= MIN_MISSING_TILES) return "refused";
    return tally.refused + tally.absent >= MIN_MISSING_TILES ? "absent" : null;
}

function _isOffline(): boolean {
    return typeof navigator !== "undefined" && navigator.onLine === false;
}

/**
 * Watches the tiled sources of a map and tells which gave nothing.
 *
 * @param map - The native map.
 * @param acts - Which sources, and what to do of a verdict: see {@link SourceYieldActs}.
 * @returns A function that stops the watch and drops a verdict not yet given.
 */
export function watchSourceYield(map: SourceEventMap, acts: SourceYieldActs): () => void {
    const tallies = new Map<string, Tally>();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let waits = 0;

    const tallyOf = (id: string): Tally => {
        let tally = tallies.get(id);
        if (!tally) {
            tally = { isLive: false, isJudged: false, refused: 0, absent: 0 };
            tallies.set(id, tally);
        }
        return tally;
    };
    const arm = (): void => {
        timer ??= setTimeout(judge, JUDGE_DELAY_MS);
    };
    const isSettled = (): boolean => waits >= MAX_WAITS || map.areTilesLoaded?.() !== false;
    // Asked again from scratch once the network is back, or the source watched anew.
    const isJudgeable = (id: string): boolean => !_isOffline() && acts.watches(id);
    const judge = (): void => {
        timer = undefined;
        const canSayAbsent = isSettled();
        const verdicts = new Map<string, SourceVerdict>();
        let isWaiting = false;
        for (const [id, tally] of tallies) {
            const verdict = _verdictOf(tally);
            if (!verdict) continue;
            if (!isJudgeable(id)) tallies.delete(id);
            else if (verdict === "absent" && !canSayAbsent) isWaiting = true;
            else {
                tally.isJudged = true;
                verdicts.set(id, verdict);
            }
        }
        waits = isWaiting ? waits + 1 : 0;
        if (isWaiting) arm();
        if (verdicts.size === 0) return;
        acts.onVerdicts(
            verdicts,
            [...tallies.values()].some((tally) => tally.isLive)
        );
    };

    const onError = (event: SourceEvent): void => {
        const id = event.sourceId;
        if (!id || !acts.watches(id)) return;
        // No tile: the source's own description was refused, nothing will be drawn from it.
        tallyOf(id).refused += event.tile ? 1 : MIN_MISSING_TILES;
        arm();
    };
    const onSourceData = (event: SourceEvent): void => {
        const id = event.sourceId;
        if (!id || !acts.watches(id)) return;
        // The source was added, or its description read again: what it gave before is past.
        if (event.sourceDataType === "metadata") tallies.delete(id);
        const state = event.tile?.state;
        if (state !== "loaded" && state !== "errored") return;
        const tally = tallyOf(id);
        if (tally.isLive) return;
        if (_isAbsent(event)) {
            tally.absent += 1;
            arm();
            return;
        }
        tally.isLive = true;
        acts.onLive?.(id);
    };
    map.on("error", onError);
    map.on("sourcedata", onSourceData);
    return () => {
        clearTimeout(timer);
        map.off("error", onError);
        map.off("sourcedata", onSourceData);
    };
}
