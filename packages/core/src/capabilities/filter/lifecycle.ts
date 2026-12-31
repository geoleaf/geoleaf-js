/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Filter capability — lifecycle and event wiring.
 *
 * Mounts the panel once the application is ready (`whenAppReady()`: at once when it already is),
 * then keeps it true to the map: the fields shown are those that can act on a layer displayed now
 * (`shown-fields.ts`). A control applies the filter by itself, after a short quiet moment: there
 * is nothing to press.
 *
 * When neither the profile nor its taxonomies give a field, nothing mounts.
 *
 * Invoked by `FilterModule` (whose `init()` is skipped when `modules.filter.enabled` is `false`).
 */

import { getFilterConfig } from "./config.js";
import { renderFilterPanel, updateFilterPanel } from "./panel/render.js";
import { applyFilterFromPanel } from "./apply.js";
import { resetFilterControls, writePanelControls } from "./panel/write.js";
import { readActiveFilter, shownFieldIds } from "./panel/state.js";
import { forgetPending, keepPending, pendingState, readWholeFilter } from "./pending-state.js";
import { resolveShownFields } from "./shown-fields.js";
import { serializeActiveFilter } from "./serialize.js";
import { followMap, type MapChange } from "./follow-map.js";
import { Core } from "../../api/geoleaf.core.js";
import { FilterPanelProximity } from "./panel/proximity/proximity.js";
import { createProximityControl } from "./panel/proximity/proximity-control.js";
import type { FilterConfig } from "./types.js";
import { whenAppReady } from "../../kernel/shared/index.js";

/** The quiet moment after the last touch of a control, before the filter applies. */
const DEBOUNCE_MS = 300;

/** The interface's id of the pane that holds the panel. */
const PANE_ID = "filters";

let _started = false;
let _panel: HTMLElement | null = null;
let _cleanups: Array<() => void> = [];

/** Mounts and wires the panel, when there is something to filter by. */
function _onAppReady(): void {
    const config = getFilterConfig();
    if (config.enabled === false || !config.fields?.length) return;
    // Drop any container left by an application mounted before, to avoid a duplicate id.
    document.getElementById("gl-filter-panel")?.remove();
    const panel = renderFilterPanel(resolveShownFields(config));
    (document.querySelector(".gl-main") ?? document.body).appendChild(panel);
    _panel = panel;
    _wireControls(panel, config);
    _wireProximity(panel, config);
    _cleanups.push(followMap((change) => _followChange(panel, config, change)));
}

/**
 * Brings the panel to what the map now shows, and judges the layers again when a filter is, or
 * was, active: a map just applied, a layer just shown or written has not been filtered yet.
 *
 * On another map, a choice that means nothing there is dropped; on the same one, it stays.
 */
function _followChange(panel: HTMLElement, config: FilterConfig, change: MapChange): void {
    const before = readWholeFilter(panel, config);
    const asked = serializeActiveFilter(before);
    const drawn = updateFilterPanel(
        panel,
        resolveShownFields(config, change === "layers" ? before : [])
    );
    const fields = config.fields?.filter(({ id }) => drawn.has(id)) ?? [];
    writePanelControls(panel, asked, { ...config, fields });
    if (change === "map") forgetPending();
    else _keepUnshown(panel, config);
    if (before.length === 0) return;
    const isSame =
        JSON.stringify(serializeActiveFilter(readWholeFilter(panel, config))) ===
        JSON.stringify(asked);
    applyFilterFromPanel(panel, config, isSame ? "data" : "filter");
}

/** Hands over to the panel what waited for it, and keeps what it still cannot show. */
function _keepUnshown(panel: HTMLElement, config: FilterConfig): void {
    const waiting = pendingState();
    if (waiting.fields.length === 0) return;
    const ids = new Set(waiting.fields.map(({ id }) => id));
    const fields = config.fields?.filter(({ id }) => ids.has(id)) ?? [];
    writePanelControls(panel, waiting, { ...config, fields });
    keepPending(
        waiting,
        serializeActiveFilter(readActiveFilter(panel, config)),
        shownFieldIds(panel)
    );
}

/** The element an event started in, or the nearest around it, that answers a selector. */
function _closest(event: Event, selector: string): HTMLElement | null {
    return event.target instanceof Element ? event.target.closest<HTMLElement>(selector) : null;
}

/** Applies the filter as the controls move, and clears it on demand. */
function _wireControls(panel: HTMLElement, config: FilterConfig): void {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const apply = (): void => {
        clearTimeout(timer);
        applyFilterFromPanel(panel, config, "filter");
    };
    const onControl = (event: Event): void => {
        const group = _closest(event, "[data-gl-filter-id]");
        // The user has spoken for this field: what a link asked of it no longer counts.
        if (group) forgetPending(group.dataset["glFilterId"]);
        clearTimeout(timer);
        timer = setTimeout(apply, DEBOUNCE_MS);
    };
    const onClick = (event: Event): void => {
        if (!_closest(event, "[data-gl-action='filter-clear']")) return;
        resetFilterControls(panel);
        apply();
    };
    panel.addEventListener("click", onClick);
    panel.addEventListener("input", onControl);
    panel.addEventListener("change", onControl);
    _cleanups.push(() => {
        clearTimeout(timer);
        panel.removeEventListener("click", onClick);
        panel.removeEventListener("input", onControl);
        panel.removeEventListener("change", onControl);
    });
}

/** Puts the control of the area in its group, when the profile declares the field. */
function _wireProximity(panel: HTMLElement, config: FilterConfig): void {
    const map = Core.getMap();
    if (!map) return;
    FilterPanelProximity.initProximityFilter(map);
    _cleanups.push(() => FilterPanelProximity.destroy());
    const field = config.fields?.find(({ kind }) => kind === "proximity");
    const host = panel.querySelector(".gl-filter-panel__proximity");
    if (!field || !host) return;
    const control = createProximityControl({
        map,
        field,
        apply: () => applyFilterFromPanel(panel, config, "filter"),
    });
    host.appendChild(control.element);
    const onClosed = (event: Event): void => {
        const detail: unknown = event instanceof CustomEvent ? event.detail : null;
        if (typeof detail !== "object" || detail === null || !("tabId" in detail)) return;
        if (detail.tabId === PANE_ID) control.disarm();
    };
    document.addEventListener("geoleaf:filters:applied", control.redraw);
    document.addEventListener("geoleaf:panel:opened", control.redraw);
    document.addEventListener("geoleaf:panel:closed", onClosed);
    _cleanups.push(() => {
        document.removeEventListener("geoleaf:filters:applied", control.redraw);
        document.removeEventListener("geoleaf:panel:opened", control.redraw);
        document.removeEventListener("geoleaf:panel:closed", onClosed);
    });
}

/** Idempotent event wiring for the Filter capability. Safe to call multiple times. */
export const FilterLifecycle = {
    init(): void {
        if (_started || typeof document === "undefined") return;
        _started = true;
        whenAppReady(_onAppReady);
    },

    /** Detaches the listeners and unmounts the panel (module destroy / test). */
    _reset(): void {
        // `_started` resets whatever the teardown throws: left `true`, the next `init()` —
        // an application mounted again — would return at once, and this capability would
        // never come back.
        try {
            _cleanups.forEach((fn) => fn());
            _cleanups = [];
            forgetPending();
            _panel?.remove();
            _panel = null;
            if (typeof document !== "undefined") {
                document.removeEventListener("geoleaf:app:ready", _onAppReady);
            }
        } finally {
            _started = false;
        }
    },
};
