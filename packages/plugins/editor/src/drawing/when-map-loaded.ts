/*!
 * @geoleaf-plugins/editor — waiting for the map to be loaded
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The wait between picking a drawing tool and starting the drawing engine: the engine starts on
 * a loaded map, and a map whose last tiles failed counts as loaded.
 */

/** The part of the native map this wait reads. */
interface MapLoadSignal {
    loaded(): boolean;
    on(type: string, listener: () => void): void;
    off(type: string, listener: () => void): void;
}

/** The map events after which `loaded()` can have turned true. */
const SETTLING_EVENTS = ["idle", "data", "error"] as const;

/**
 * Resolves once the map is loaded — its style and its tiles settled — or at once when it is.
 *
 * `idle` alone does not tell it: a map whose last tiles in flight end in error becomes loaded
 * without painting again, and no `idle` follows. Offline, with the basemap's tiles refused, the
 * drawing engine waited for it forever and never started. So `loaded()` is read again after
 * each `idle`, `data` and `error` event, and the listeners are removed once it holds.
 *
 * @param map - The native map the drawing engine is about to start on.
 * @returns A promise that resolves when `map.loaded()` holds.
 */
export function whenMapLoaded(map: MapLoadSignal): Promise<void> {
    if (map.loaded()) return Promise.resolve();
    return new Promise<void>((resolve) => {
        const check = (): void => {
            if (!map.loaded()) return;
            for (const type of SETTLING_EVENTS) map.off(type, check);
            resolve();
        };
        for (const type of SETTLING_EVENTS) map.on(type, check);
    });
}
