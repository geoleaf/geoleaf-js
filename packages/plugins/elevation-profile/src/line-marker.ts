/*!
 * @geoleaf-plugins/elevation-profile — The point on the map
 *
 * Where the cursor stands, shown on the line itself.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import { createEl, getNativeMap } from "@geoleaf/host-runtime";
import type { Position } from "./elevation-outcome.js";

/** The slice of a MapLibre marker used here. */
interface MarkerLike {
    setLngLat(position: [number, number]): MarkerLike;
    addTo(map: unknown): MarkerLike;
    remove(): unknown;
}

interface EngineLike {
    readonly Marker?: new (options: object) => MarkerLike;
}

/** The point. */
interface LineMarker {
    /** Moves it, showing it the first time. */
    moveTo(position: Position): void;
    /** Takes it off the map. */
    remove(): void;
}

/**
 * Prepares the point. Without a map or its engine nothing is shown, and the curve works alone.
 *
 * @returns The point, not shown yet.
 */
export function createLineMarker(): LineMarker {
    let marker: MarkerLike | null = null;
    return {
        moveTo([lon, lat]) {
            if (marker) {
                marker.setLngLat([lon, lat]);
                return;
            }
            const map = getNativeMap();
            // Read at each call: the engine is global, and may be loaded after this plugin.
            const engine = Reflect.get(globalThis, "maplibregl") as EngineLike | undefined;
            if (!map || !engine?.Marker) return;
            // Hidden from screen readers: the cursor says the same place in words.
            const element = createEl("div", "gl-ep-marker", { "aria-hidden": "true" });
            // Seen through the relief: behind a ridge, the engine would fade it to a fifth.
            marker = new engine.Marker({ element, opacityWhenCovered: "1" })
                .setLngLat([lon, lat])
                .addTo(map);
        },
        remove() {
            marker?.remove();
            marker = null;
        },
    };
}
