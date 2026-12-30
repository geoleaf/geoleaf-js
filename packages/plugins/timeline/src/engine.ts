/*!
 * @geoleaf-plugins/timeline — The map engine, as used here
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The slice of the map engine this plugin calls, and the one wait it needs. The plugin bundles no
 * type of the engine: a shape written here is checked by what it is used for.
 */

/** A layer as the engine holds it. */
export interface EngineLayer {
    readonly id: string;
    readonly type: string;
    readonly source: string;
    readonly layout?: Readonly<Record<string, unknown>>;
    readonly paint?: Readonly<Record<string, unknown>>;
    readonly filter?: unknown;
    readonly [key: string]: unknown;
}

/** A source as the engine holds it. */
export interface EngineSource {
    readonly type: string;
    serialize?(): Record<string, unknown>;
    setTiles?(tiles: string[]): unknown;
    updateImage?(options: { url: string }): unknown;
    setData?(data: unknown): unknown;
}

/** The engine's map. */
export interface EngineMap {
    getLayer(id: string): { serialize(): EngineLayer } | undefined;
    getLayersOrder(): string[];
    addLayer(layer: EngineLayer, beforeId?: string): unknown;
    removeLayer(id: string): unknown;
    getPaintProperty(id: string, name: string): unknown;
    setPaintProperty(id: string, name: string, value: unknown): unknown;
    setLayoutProperty(id: string, name: string, value: unknown): unknown;
    setFilter(id: string, filter: unknown): unknown;
    getSource(id: string): EngineSource | undefined;
    addSource(id: string, source: Record<string, unknown>): unknown;
    removeSource(id: string): unknown;
    isSourceLoaded(id: string): boolean;
    triggerRepaint(): void;
    on(type: string, listener: (event: unknown) => void): unknown;
    off(type: string, listener: (event: unknown) => void): unknown;
}

/**
 * Waits until sources have drawn what they were last asked for.
 *
 * @param map - The map.
 * @param sourceIds - The sources; one the map no longer holds counts as loaded.
 * @param signal - Gives up the wait.
 * @param maxMs - The longest wait.
 * @returns The sources still loading: none when all is drawn.
 */
export function whenLoaded(
    map: EngineMap,
    sourceIds: readonly string[],
    signal: AbortSignal,
    maxMs: number
): Promise<string[]> {
    const pending = (): string[] =>
        sourceIds.filter((id) => map.getSource(id) !== undefined && !map.isSourceLoaded(id));
    if (sourceIds.length === 0 || signal.aborted) return Promise.resolve([]);
    return new Promise((resolve) => {
        let rendered = 0;
        const finish = (left: string[]): void => {
            clearTimeout(timer);
            map.off("render", onRender);
            signal.removeEventListener("abort", onAbort);
            resolve(left);
        };
        const onAbort = (): void => finish([]);
        // The engine hands a change to its sources when it next renders: before that render, a
        // source about to reload still says it is loaded.
        const onRender = (): void => {
            rendered++;
            if (rendered > 1 && pending().length === 0) finish([]);
            else map.triggerRepaint();
        };
        const timer = setTimeout(() => finish(pending()), maxMs);
        map.on("render", onRender);
        signal.addEventListener("abort", onAbort);
        map.triggerRepaint();
    });
}

/** What the engine's `error` and `sourcedata` events carry, as read here. */
interface SourceEvent {
    readonly sourceId?: string;
    readonly tile?: { readonly state?: string };
}

/**
 * Watches sources for what never comes: an address refused, or every tile missing.
 *
 * @param map - The map.
 * @param sourceIds - The sources, new to the map: what they gave before is not known here.
 * @returns A function that stops the watch, and gives the sources that failed and drew nothing.
 */
export function watchFailures(map: EngineMap, sourceIds: readonly string[]): () => string[] {
    const failed = new Set<string>();
    const drawn = new Set<string>();
    const isWatched = (id: string | undefined): id is string =>
        id !== undefined && sourceIds.includes(id);
    const onError = (event: unknown): void => {
        const { sourceId } = event as SourceEvent;
        if (isWatched(sourceId)) failed.add(sourceId);
    };
    // A tile answered « not found » is no error to the engine: its state alone says it.
    const onData = (event: unknown): void => {
        const { sourceId, tile } = event as SourceEvent;
        if (!isWatched(sourceId)) return;
        if (tile?.state === "errored") failed.add(sourceId);
        if (tile?.state === "loaded") drawn.add(sourceId);
    };
    map.on("error", onError);
    map.on("sourcedata", onData);
    return () => {
        map.off("error", onError);
        map.off("sourcedata", onData);
        return [...failed].filter((id) => !drawn.has(id));
    };
}
