/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Filter capability — lifecycle / event wiring (S5, F4).
 *
 * Mounts the mapping-driven panel and wires it to the sources. The data-dependent
 * mount is deferred to `geoleaf:app:ready` (POI / GeoJSON loaded — so `tag: "auto"`
 * options and the initial apply see the data), through `whenAppReady()`: an init that
 * runs after the reveal mounts at once. (It used to register a plain listener, « catching
 * the async event » — which a profile without a default theme dispatched before this
 * module's init, and the panel never mounted.)
 *
 * When the resolved config carries no `fields` (an un-migrated profile, still on
 * the legacy `searchConfig` panel), the lifecycle is inert — nothing mounts, so the
 * legacy panel stays untouched (additive).
 *
 * Invoked by `FilterModule` (registered in `boot.ts` only when
 * `modules.filter.enabled`).
 */

import { getFilterConfig } from "./config.js";
import { renderFilterPanel } from "./panel/render.js";
import { applyFilterFromPanel, resolveOptionsWithData } from "./apply.js";
import { resetFilterControls } from "./panel/write.js";
import { readActiveFilter } from "./panel/state.js";
import { Core } from "../../api/geoleaf.core.js";
import { FilterPanelProximity } from "./panel/proximity/proximity.js";
import type { IMapAdapter } from "../../contracts/map-adapter.contract.js";
import type { GeoLeafFiltersAppliedDetail } from "../../contracts/event-bus.contract.js";
import type { FilterConfig } from "./types.js";
import { whenAppReady } from "../../kernel/shared/index.js";
import { getLabel } from "../../utils/i18n/i18n.js";

/** Debounce for auto-apply on control changes (kept from the legacy panel). */
const DEBOUNCE_MS = 300;
/**
 * The longest an active filter waits before judging a written layer again.
 *
 * The wait above is trailing: under writes closer together than itself it never ends, and the
 * map kept the verdict from before the burst for as long as it lasted. Bounded for the
 * layer's writes only — a user still typing must not have the filter applied under their hands.
 */
const STORE_MAX_WAIT_MS = 1000;

let _started = false;
let _panel: HTMLElement | null = null;
let _cleanups: Array<() => void> = [];
let _debounceTimer: ReturnType<typeof setTimeout> | null = null;
let _storeDeadline: ReturnType<typeof setTimeout> | null = null;
/**
 * True while the pending auto-apply was asked for by a control of the panel. A pass armed by a
 * layer's write alone replays the SAME filter on new data, and says so (`reason: "data"`); a
 * control touched while it waits makes it a pass on the filter again.
 */
let _controlPending = false;

/** Disarms the pending auto-apply, whichever timer holds it, and forgets who asked for it. */
function _clearTimers(): void {
    if (_debounceTimer) clearTimeout(_debounceTimer);
    if (_storeDeadline) clearTimeout(_storeDeadline);
    _debounceTimer = null;
    _storeDeadline = null;
    _controlPending = false;
}

/** Mounts + wires the panel once the app (data) is ready, if the profile is migrated. */
function _onAppReady(): void {
    const config = getFilterConfig();
    if (config.enabled === false || !config.fields?.length) return; // inert (un-migrated)
    _mountPanel(config);
}

/** Renders the panel from the config, mounts it and wires every interaction. */
function _mountPanel(config: FilterConfig): void {
    if (typeof document === "undefined") return;
    // Drop any pre-existing container (legacy panel / retry) to avoid a duplicate id.
    document.getElementById("gl-filter-panel")?.remove();

    const panel = renderFilterPanel(config, resolveOptionsWithData(config));
    const host = document.querySelector(".gl-main") ?? document.body;
    host.appendChild(panel);
    _panel = panel;

    _wirePanel(panel, config);
    _wireToggle(panel);
    _initProximity();
}

/** Wires Apply / Reset / Close actions + debounced auto-apply on control changes. */
function _wirePanel(panel: HTMLElement, config: FilterConfig): void {
    // Every pass disarms both timers: an Apply click, the quiet moment or the deadline, whichever
    // comes first, leaves nothing armed behind it.
    const apply = (reason: GeoLeafFiltersAppliedDetail["reason"]): void => {
        _clearTimers();
        applyFilterFromPanel(_panel, config, reason);
    };
    // What a timer applies: the filter if a control asked for the pass, the data otherwise.
    const applyPending = (): void => apply(_controlPending ? "filter" : "data");
    const debouncedApply = (): void => {
        if (_debounceTimer) clearTimeout(_debounceTimer);
        _debounceTimer = setTimeout(applyPending, DEBOUNCE_MS);
    };
    const onControlChange = (): void => {
        _controlPending = true;
        debouncedApply();
    };
    const onClick = (e: Event): void => {
        const target = e.target as HTMLElement | null;
        const action = target?.closest?.("[data-gl-action]")?.getAttribute("data-gl-action");
        if (action === "filter-apply") apply("filter");
        else if (action === "filter-reset") {
            resetFilterControls(panel);
            apply("filter");
        } else if (action === "filter-close") panel.classList.remove("gl-is-open");
    };

    // 🛑 A layer's store changed — a creation, an edit, a deletion, a restore: an active filter
    // judges it again. It did not: on the GPU path a new feature was absent from the filter's
    // id list, so hidden even when it passed; on the re-feed path it was shown even when it
    // failed, and the "no feature matches" line kept the last pass's verdict. No filter
    // active, nothing to judge.
    //
    // ⚠️ A filter pass writes the map, never the store, so THIS MODULE cannot fire the event
    // again. A host can: one that answered every `geoleaf:filters:applied` by reloading its
    // data and rewriting the layer closed the loop from outside — write, pass, event, write —
    // and it never ended. Hence the pass says it was asked by the data (`reason: "data"`),
    // which is what lets a listener tell it from a filter that changed.
    const onLayerUpdated = (): void => {
        if (readActiveFilter(_panel, config).length === 0) return;
        debouncedApply();
        _storeDeadline ??= setTimeout(applyPending, STORE_MAX_WAIT_MS);
    };

    panel.addEventListener("click", onClick);
    panel.addEventListener("input", onControlChange);
    panel.addEventListener("change", onControlChange);
    document.addEventListener("geoleaf:layer:updated", onLayerUpdated);
    _cleanups.push(() => panel.removeEventListener("click", onClick));
    _cleanups.push(() => panel.removeEventListener("input", onControlChange));
    _cleanups.push(() => panel.removeEventListener("change", onControlChange));
    _cleanups.push(() => document.removeEventListener("geoleaf:layer:updated", onLayerUpdated));
}

/**
 * Wires the structural toolbar toggle button (`#gl-filter-toggle`) to the panel, names it in
 * the active language, and keeps its `aria-expanded` true to the panel's state.
 *
 * The state is read from the panel, not from the button's own clicks: the panel also
 * closes from its own close button and from the mobile sheet, and a button that only
 * counted its clicks would then say « open » over a closed panel.
 *
 * The name is written here because the button is the HOST's markup: whatever label the page
 * ships is in one language, the page's at best, while the map may resolve another. It names
 * the control (« Filters »), not an action: the state is `aria-expanded`'s, and a name that
 * said « open » would contradict it once the panel is open.
 */
function _wireToggle(panel: HTMLElement): void {
    const toggle = document.getElementById("gl-filter-toggle");
    if (!toggle) return;
    const name = getLabel("aria.filter_panel.toggle");
    toggle.setAttribute("aria-label", name);
    toggle.setAttribute("title", name);
    const sync = (): void => {
        toggle.setAttribute("aria-expanded", String(panel.classList.contains("gl-is-open")));
    };
    if (panel.id) toggle.setAttribute("aria-controls", panel.id);
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(panel, { attributes: true, attributeFilter: ["class"] });
    const onToggle = (): void => {
        panel.classList.toggle("gl-is-open");
    };
    toggle.addEventListener("click", onToggle);
    _cleanups.push(() => {
        toggle.removeEventListener("click", onToggle);
        observer.disconnect();
    });
}

/** Initialises the reused (in-place) proximity module with the active map adapter. */
function _initProximity(): void {
    const adapter = Core.getMap() as unknown as IMapAdapter | null;
    if (adapter && typeof FilterPanelProximity?.initProximityFilter === "function") {
        FilterPanelProximity.initProximityFilter(adapter);
        // Teardown mirrors the mount. `initProximityFilter` attaches DOCUMENT-level
        // listeners (plus a circle and a draggable marker) that only `destroy()` releases,
        // and `_cleanups` is the sole path `_reset()` walks. Registering the cleanup here
        // — rather than calling `destroy()` from `_reset` — keeps it paired with the setup
        // that created the state, so it never fires for a proximity that never mounted.
        _cleanups.push(() => FilterPanelProximity.destroy?.());
    }
}

/** Idempotent event wiring for the Filter capability. Safe to call multiple times. */
export const FilterLifecycle = {
    init(): void {
        if (_started || typeof document === "undefined") return;
        _started = true;
        // Data-dependent mount deferred to app:ready (POI/GeoJSON loaded) — at once if the
        // app is already.
        whenAppReady(_onAppReady);
    },

    /** Detaches listeners, unmounts the panel and removes the shims (module destroy / test). */
    _reset(): void {
        // `_started` resets whatever the teardown throws: left `true`, the next `init()` —
        // an application mounted again — would return at once, and this capability would
        // never come back.
        try {
            _clearTimers();
            _cleanups.forEach((fn) => fn());
            _cleanups = [];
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
