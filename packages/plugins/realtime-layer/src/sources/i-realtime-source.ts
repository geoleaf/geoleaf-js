/*!
 * @geoleaf-plugins/realtime-layer
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * IRealtimeSource — contract for all realtime data sources.
 *
 * Implementations: polling-source, websocket-source, sse-source.
 * Custom sources should implement this interface too.
 */

/**
 * Interface that every realtime source must implement.
 */
export interface IRealtimeSource {
    /**
     * Start fetching / subscribing.
     *
     * @returns `false` when the source could not open (no `EventSource`, no `GeoLeaf.Ws`) —
     *   the layer then reports `active: false` instead of announcing a stream that is not there.
     *   `void` (a custom source written before this) counts as opened.
     */
    start(): boolean | void;
    /** Stop fetching / unsubscribe and free resources. */
    stop(): void;
    /**
     * Register a handler called each time new raw data arrives.
     * The handler is called with the raw payload (string, object, or ArrayBuffer
     * depending on the source). The manager calls `decode()` on the registered
     * decoder before forwarding to `layer-updater`.
     *
     * `isFallback` is `true` for a snapshot served because the source did not answer: it is
     * shown for want of anything better, and never counts as an answer.
     */
    onData(handler: (data: unknown, isFallback?: boolean) => void): void;
    /**
     * Register a handler called when the source stops answering — once per outage, not once per
     * attempt. Optional: a source that cannot tell is simply never reported.
     */
    onOutage?(handler: () => void): void;
    /**
     * Register a handler called when a source that had stopped answering answers again, or is
     * stopped: nothing is out any more. Optional: without it, the next data says as much.
     */
    onRecovery?(handler: () => void): void;
}
