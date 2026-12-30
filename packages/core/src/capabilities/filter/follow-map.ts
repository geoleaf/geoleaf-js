/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Says when the fields of the filter must be looked at again: another map, a layer shown or
 * hidden, a layer whose entities changed.
 *
 * A change of map is ONE change. It hides every layer, then shows its own one after the other:
 * looked at in between, the panel would be empty and every choice lost. So nothing is said from
 * the moment a map is being applied until it is.
 */

import { isLayerStored } from "./shown-fields.js";

/** What changed: another map, or the layers of this one. */
export type MapChange = "map" | "layers";

/** The quiet moment after which a burst of layer events counts as one. */
const QUIET_MS = 100;
/** The longest a continuous burst of writes keeps the panel waiting. */
const MAX_WAIT_MS = 1000;
/** A map whose application never ends must not freeze the filter for good. */
const SWITCH_TIMEOUT_MS = 5000;

/** Waits between two looks for an added layer in the store, ms: it is on the map before. */
const STORE_WAITS_MS = [0, 50, 100, 200, 400, 800, 1600] as const;

const LAYER_EVENTS = [
    "geoleaf:layer:toggle",
    "geoleaf:layer:updated",
    "geoleaf:geojson:visibility-changed",
] as const;

/**
 * Calls back once a layer added to the map is in the data store — never for one that is only
 * drawn, like the ends of a route or the circle of an area. The filter redraws the first at each
 * pass: counted as a layer, it would call for the next pass, without end.
 */
function whenAddedLayerStored(then: () => void): () => void {
    const waits = new Set<ReturnType<typeof setTimeout>>();
    const look = (layerId: string, attempt: number): void => {
        const wait = STORE_WAITS_MS[attempt];
        if (wait === undefined) return;
        const timer = setTimeout(() => {
            waits.delete(timer);
            if (isLayerStored(layerId)) then();
            else look(layerId, attempt + 1);
        }, wait);
        waits.add(timer);
    };
    const onAdded = (event: Event): void => {
        const detail: unknown = event instanceof CustomEvent ? event.detail : null;
        if (typeof detail !== "object" || detail === null || !("layerId" in detail)) return;
        look(String(detail.layerId), 0);
    };
    document.addEventListener("geoleaf:layer:added", onAdded);
    return () => {
        waits.forEach((timer) => clearTimeout(timer));
        document.removeEventListener("geoleaf:layer:added", onAdded);
    };
}

/**
 * Follows the map.
 *
 * @param onChange - Called once per change, after it settled.
 * @returns Stops following.
 */
export function followMap(onChange: (change: MapChange) => void): () => void {
    let quiet: ReturnType<typeof setTimeout> | undefined;
    let deadline: ReturnType<typeof setTimeout> | undefined;
    let switching: ReturnType<typeof setTimeout> | undefined;

    const settle = (): void => {
        clearTimeout(quiet);
        clearTimeout(deadline);
        deadline = undefined;
    };
    const say = (change: MapChange): void => {
        settle();
        onChange(change);
    };
    const onLayer = (): void => {
        if (switching !== undefined) return;
        clearTimeout(quiet);
        quiet = setTimeout(() => say("layers"), QUIET_MS);
        deadline ??= setTimeout(() => say("layers"), MAX_WAIT_MS);
    };
    const onApplied = (): void => {
        clearTimeout(switching);
        switching = undefined;
        say("map");
    };
    const onApplying = (): void => {
        settle();
        clearTimeout(switching);
        switching = setTimeout(onApplied, SWITCH_TIMEOUT_MS);
    };

    const stopAdded = whenAddedLayerStored(onLayer);
    document.addEventListener("geoleaf:theme:applying", onApplying);
    document.addEventListener("geoleaf:theme:applied", onApplied);
    for (const event of LAYER_EVENTS) document.addEventListener(event, onLayer);
    return () => {
        settle();
        clearTimeout(switching);
        stopAdded();
        document.removeEventListener("geoleaf:theme:applying", onApplying);
        document.removeEventListener("geoleaf:theme:applied", onApplied);
        for (const event of LAYER_EVENTS) document.removeEventListener(event, onLayer);
    };
}
