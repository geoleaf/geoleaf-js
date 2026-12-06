/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * The entity list, seen from the map: an entry that takes the focus hovers its entity.
 *
 * A pointer user hovering an entity sees its tooltip at the entity; a keyboard user walking the
 * list gets the same tooltip, at the same place, when an entry takes the focus — the same
 * `geoleaf:feature:hover` event the pointer produces, `move` on focus and `leave` when the
 * focus goes. Clusters have no tooltip and emit nothing.
 *
 * The event is the kernel's, so whatever listens to a hover (the info tooltip first) needs no
 * second path for the keyboard.
 */

import type { IMapAdapter } from "../../../contracts/map-adapter.contract.js";
import { dispatchGeoLeafEvent } from "../../../kernel/events/index.js";
import type { EntityEntry } from "./entity-groups.js";

/**
 * Above every layer's stacking order: the entry the user is on wins over a tooltip left by
 * the pointer elsewhere.
 */
const KEYBOARD_Z_INDEX = Number.MAX_SAFE_INTEGER;

/** The feature entry a focus event concerns, with its key. */
function _featureEntry(
    target: EventTarget | null,
    entries: () => ReadonlyMap<string, EntityEntry>
): EntityEntry | null {
    const key = target instanceof HTMLElement ? target.dataset["key"] : undefined;
    const entry = key ? entries().get(key) : undefined;
    return entry && entry.entity.kind === "feature" ? entry : null;
}

/** Emits a hover for a feature entry, in the map's pixels. */
function _hover(adapter: IMapAdapter, entry: EntityEntry, phase: "move" | "leave"): void {
    const e = entry.entity;
    if (e.kind !== "feature") return;
    dispatchGeoLeafEvent("geoleaf:feature:hover", {
        layerId: e.layerId,
        featureId: phase === "move" ? e.featureId : null,
        properties: phase === "move" ? e.properties : {},
        lngLat: e.lngLat,
        point: adapter.latLngToPoint(e.lngLat),
        zIndex: KEYBOARD_Z_INDEX,
        phase,
    });
}

/**
 * Emits a hover when a feature entry of `groups` takes or loses the focus.
 *
 * @param groups - The list's container of entries (delegation: entries are rebuilt).
 * @param adapter - The map adapter, for the entity's pixel position.
 * @param entries - The current entries, read at event time.
 */
export function wireEntryHover(
    groups: HTMLElement,
    adapter: IMapAdapter,
    entries: () => ReadonlyMap<string, EntityEntry>
): void {
    groups.addEventListener("focusin", (ev) => {
        const entry = _featureEntry(ev.target, entries);
        if (entry) _hover(adapter, entry, "move");
    });
    groups.addEventListener("focusout", (ev) => {
        const entry = _featureEntry(ev.target, entries);
        if (entry) _hover(adapter, entry, "leave");
    });
}
