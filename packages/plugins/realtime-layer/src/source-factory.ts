/*!
 * @geoleaf-plugins/realtime-layer
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * SourceFactory — instantiates the appropriate IRealtimeSource implementation
 * based on the `data.realtime.source` value in the layer config.
 */

import type { IRealtimeSource } from "./sources/i-realtime-source.js";
import type { RealtimeConfig } from "./config.js";
import { PollingSource } from "./sources/polling-source.js";
import type * as PushSources from "./sources/push-sources.js";

/** The sources a server pushes to, once {@link loadSource} brought them. */
let _push: typeof PushSources | null = null;

/**
 * Brings the code of a source that is not in the plugin's entry: most feeds are polled, and the
 * two others are downloaded by the pages that open one.
 *
 * @param source - `data.realtime.source`.
 * @returns A promise to await before {@link createSource}, or `null` when there is none to.
 */
export function loadSource(source: RealtimeConfig["source"]): Promise<void> | null {
    if (_push || (source !== "sse" && source !== "websocket")) return null;
    return import("./sources/push-sources.js").then((loaded) => {
        _push = loaded;
    });
}

/** @throws When {@link loadSource} was not awaited. */
function _loadedPush(): typeof PushSources {
    if (!_push) throw new Error("[realtime-layer] source not loaded");
    return _push;
}

/**
 * Build the IRealtimeSource for the provided layer config.
 *
 * @param config - Validated RealtimeConfig for the layer.
 * @param layerId - Layer ID used in error messages only.
 * @returns The instantiated source.
 * @throws Error if the source type is unknown or required params are absent, or if its code was
 *   not brought first — see {@link loadSource}.
 */
export function createSource(config: RealtimeConfig, layerId: string): IRealtimeSource {
    switch (config.source) {
        case "polling": {
            if (!config.url) {
                throw new Error(
                    `[realtime-layer] "${layerId}": data.realtime.url is required for polling source`
                );
            }
            return new PollingSource(
                config.url,
                config.intervalMs ?? 30_000,
                config.decoder,
                config.fallbackUrl
            );
        }
        case "websocket": {
            if (!config.channel) {
                throw new Error(
                    `[realtime-layer] "${layerId}": data.realtime.channel is required for websocket source`
                );
            }
            return new (_loadedPush().WebSocketSource)(config.channel);
        }
        case "sse": {
            if (!config.url) {
                throw new Error(
                    `[realtime-layer] "${layerId}": data.realtime.url is required for sse source`
                );
            }
            return new (_loadedPush().SseSource)(config.url);
        }
        default: {
            throw new Error(
                `[realtime-layer] "${layerId}": unknown source type "${config.source}"`
            );
        }
    }
}
