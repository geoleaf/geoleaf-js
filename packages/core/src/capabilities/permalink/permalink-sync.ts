/*!
 * GeoLeaf Core – Permalink / Deep Linking
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 *
 * @description
 * Core logic for URL Permalink / Deep Linking (§1.3).
 *
 * Responsibilities:
 *   - `readUrl(config)` — parse the current URL and return a `PermalinkState` (or null).
 *   - `buildUrl(state, config)` — serialize a state object to a URL fragment or query string.
 *   - `applyState(state, map)` — restore map view + layer visibility + active filter from state.
 *   - `startSync(map, config)` — attach map event listeners that write the URL on every move.
 *
 * Security:
 *   - All numeric values are passed through `validateNumber()` / `validateCoordinates()`.
 *   - Layer IDs are validated as non-empty strings, capped at 100 entries.
 *   - Filter text is capped at 200 characters.
 *   - No `innerHTML` usage — no XSS surface.
 *
 * URL formats (§1.3.1, §1.3.4):
 *   Hash (default): `#gl_lat=48.857&gl_lng=2.347&gl_zoom=12`
 *   Query:          `?gl_lat=48.857&gl_lng=2.347&gl_zoom=12`
 *   Compact:        `#gl=<base64(JSON)>`
 *   Auto-compact:   transparent fallback when hash exceeds 200 chars.
 *
 * The apply-side restoration helpers live in `permalink-restore.ts` (source
 * budget split); this file keeps the capture / sync logic.
 *
 * @see permalink-api for the public facade
 * @see permalink-restore for the apply-side restoration helpers
 * @see config-types for PermalinkConfig
 */

import { GeoJSONShared } from "../../kernel/geojson/index.js";
import type { PermalinkConfig } from "../../kernel/config/geoleaf-config/config-types.js";
import { readUrl, buildUrl } from "./permalink-url.js";
import type { PermalinkState } from "./permalink-url.js";
import { getPermalinkGeoLeaf } from "./types.js";
import { getLog } from "../../utils/general/di-accessors.js";
import { asObject } from "../../utils/general/type-guards.js";
import type { PermalinkFilterField } from "./types.js";
import type { IMapAdapter } from "../../contracts/map-adapter.contract.js";
import { applyPermalinkLayerVisibility } from "./permalink-restore.js";
import { DEFAULT_PERMALINK_FIELDS, FILTER_PANEL_ID } from "./constants.js";
import {
    decodeFieldFilter,
    encodeFieldFilter,
    facetOfKind,
    sanitizeFieldFilters,
} from "./permalink-field-filters.js";

export type { PermalinkState };
export { readUrl, buildUrl };

/** Debounce delay in ms for map move/zoom events. */
const SYNC_DEBOUNCE_MS = 400;

/**
 * Grace period after `geoleaf:app:ready` before concluding `geoleaf:themes:ready` will never
 * fire. The selector mounts ON app:ready and emits in the same burst, so anything beyond a
 * couple of seconds is not lateness — it is absence (unregistered capability, or missing
 * theme containers). Kept well above one macrotask so a slow device never false-positives.
 */
const THEMES_READY_GRACE_MS = 2000;

// ── Helpers ───────────────────────────────────────────────────────────────────

function _debounce<T extends (...args: unknown[]) => void>(fn: T, delay: number): T {
    let timer: ReturnType<typeof setTimeout> | null = null;
    return function (this: unknown, ...args: Parameters<T>) {
        if (timer !== null) clearTimeout(timer);
        timer = setTimeout(() => {
            fn.apply(this, args);
        }, delay);
    } as T;
}

/** An angle to the tenth of a degree, `0` for one the map does not give. */
function _tenth(angle: number | undefined): number {
    return Math.round((angle ?? 0) * 10) / 10;
}

/**
 * Capture the current map state (centre, zoom, angle, hidden layers, active filter, theme,
 * basemap).
 *
 * @param map - Map adapter instance.
 * @param config - Active permalink configuration.
 * @returns Current serializable state.
 */
function _captureState(map: IMapAdapter, config: PermalinkConfig): PermalinkState {
    const center = map.getCenter();
    const fields = config.fields ?? DEFAULT_PERMALINK_FIELDS;

    const state: PermalinkState = {
        lat: Math.round(center.lat * 1e6) / 1e6,
        lng: Math.round(center.lng * 1e6) / 1e6,
        // Two decimals: past them, two views are the same on any screen.
        zoom: Math.round(map.getZoom() * 100) / 100,
    };
    const bearing = _tenth(map.getBearing?.());
    const pitch = _tenth(map.getPitch?.());
    if (bearing !== 0) state.bearing = bearing;
    if (pitch !== 0) state.pitch = pitch;

    _captureVisibilityFields(state, fields);
    _captureFilterState(state, fields);
    _captureThemeField(state, fields);
    _captureBasemapField(state, fields);
    _keepUnread(state);

    return state;
}

/** Writes the active basemap, when the profile lets the link carry it. */
function _captureBasemapField(state: PermalinkState, fields: readonly string[]): void {
    if (!fields.includes("basemap")) return;
    const basemap = getPermalinkGeoLeaf()?.Baselayers?.getActiveKey?.();
    if (basemap) state.basemap = basemap;
}

/**
 * What the opening address carried that no capability of this page can read — kept, so the next
 * write of the address does not drop it.
 *
 * 🛑 A link opened without `filter` lost its filter in silence, and the first write rebuilt the
 * address from what the page holds: recopied, the link had lost it for good. What no capability
 * reads is now said once, and carried over by every write. Set by {@link applyState}, emptied by
 * the next one.
 */
let _unread: Partial<PermalinkState> = {};

/**
 * Asks the running sync for a write of the address — set by {@link startSync}, cleared by its
 * teardown. Called when {@link _unread} gains a member.
 *
 * 🛑 `_unread` is filled by the DEFERRED restore (after `geoleaf:app:ready`, or its grace
 * period), while the last write of the address already happened — the view set by
 * {@link applyState} fires its `moveend` at once. Carried over only by the NEXT write, the
 * unread parameters waited for a gesture: a link copied before any lost them all the same.
 */
let _requestWrite: (() => void) | null = null;

/**
 * Stops waiting for the first basemap, whose tilt a restored angle replaces ({@link _restoreView}).
 * The event may never come — the basemap was there first — and the wait then outlived the map.
 */
let _stopAngleFollow: (() => void) | null = null;

/** Records what the page cannot read, and has the address rewritten with it at once. */
function _markUnread(patch: Partial<PermalinkState>): void {
    Object.assign(_unread, patch);
    _requestWrite?.();
}

/** The filter members of a state, by-kind slots and per-field entries alike. */
const FILTER_KEYS = ["filter", "categories", "tags", "rating", "fieldFilters"] as const;

/** Carries over what the page cannot read: the filter with no `filter`, the theme with no selector. */
function _keepUnread(state: PermalinkState): void {
    const gl = getPermalinkGeoLeaf();
    if (!gl?.Filter?.getActiveFilter) {
        for (const key of FILTER_KEYS) {
            if (_unread[key] !== undefined) Object.assign(state, { [key]: _unread[key] });
        }
    }
    if (_unread.theme !== undefined && !gl?.ThemeSelector?.getCurrentTheme) {
        state.theme = _unread.theme;
    }
}

/** Captures user-overridden hidden (`layers`) and shown (`shownLayers`) layer ids. */
function _captureVisibilityFields(state: PermalinkState, fields: readonly string[]): void {
    if (fields.includes("layers")) {
        try {
            const hidden: string[] = [];
            GeoJSONShared.state.layers.forEach((layerData, layerId) => {
                // userOverride=true + logicalState=false means the user explicitly hid this layer.
                const meta = layerData._visibility;
                if (meta && meta.userOverride === true && meta.logicalState === false) {
                    hidden.push(layerId);
                }
            });
            if (hidden.length > 0) state.layers = hidden;
        } catch {
            // GeoJSONShared not yet initialised — omit layers field
        }
    }
    if (fields.includes("shownLayers")) {
        try {
            const shown: string[] = [];
            GeoJSONShared.state.layers.forEach((layerData, layerId) => {
                // userOverride=true + logicalState=true means the user explicitly showed this layer.
                const meta = layerData._visibility;
                if (meta && meta.userOverride === true && meta.logicalState === true) {
                    shown.push(layerId);
                }
            });
            if (shown.length > 0) state.shownLayers = shown;
        } catch {
            // GeoJSONShared not yet initialised — omit shownLayers field
        }
    }
}

/**
 * Captures the active filter from the Filter capability's serialisation contract
 * (`GeoLeaf.Filter.getActiveFilter()`) — no DOM scraping, no ghost inputs — as ONE ENTRY PER
 * FIELD, keyed by the field's descriptor id (`PermalinkState.fieldFilters`).
 *
 * 🛑 **It used to range the filter by KIND**, in four slots: two `range` fields shared
 * `rating`, a range kept its lower bound, and a taxonomy field's sub-categories lost their
 * category. The four slots are no longer written by a capture; they are still read from a
 * link that carries them (`_restoreFilterState`).
 *
 * The whitelist gates by kind, as it always did — each of its four filter facets now reads
 * « the fields of that kind » (`facetOfKind`). A kind the permalink does not carry (`boolean`,
 * `proximity`) has no facet, and is not captured.
 */
function _captureFilterState(state: PermalinkState, fields: readonly string[]): void {
    const active = getPermalinkGeoLeaf()?.Filter?.getActiveFilter?.();
    if (!active?.fields?.length) return;
    const pairs: Array<[string, string]> = [];
    for (const field of active.fields) {
        const facet = facetOfKind(field.kind);
        if (facet === null || !fields.includes(facet)) continue;
        pairs.push(...encodeFieldFilter(field));
    }
    // Through the same door as an entry read from a URL: caps, and no key that would reach
    // the prototype — a descriptor id is whatever a profile wrote.
    const fieldFilters = pairs.length ? sanitizeFieldFilters(Object.fromEntries(pairs)) : undefined;
    if (fieldFilters) state.fieldFilters = fieldFilters;
}

/** Captures the currently active theme id from the ThemeSelector. */
function _captureThemeField(state: PermalinkState, fields: readonly string[]): void {
    if (!fields.includes("theme")) return;
    try {
        const themeId = getPermalinkGeoLeaf()?.ThemeSelector?.getCurrentTheme?.();
        if (typeof themeId === "string" && themeId.length > 0) {
            state.theme = themeId;
        }
    } catch {
        // ThemeSelector not available
    }
}

/**
 * Restores the filter (text / taxonomy / tag / rating) via the Filter capability's
 * contract (`GeoLeaf.Filter.applyFilter()`) — no ghost-injection. Maps each `gl_*`
 * value to the matching field via `getConfig()`'s descriptors; taxonomy is a single
 * flat value set (`gl_cats`), aligned with the generic filter engine.
 *
 * **The apply is gated on the panel being mounted.** Since S13, `applyFilter()`
 * reflects the state onto the REAL panel controls (`panel/write.ts`) instead of
 * injecting ghost inputs — so it needs `#gl-filter-panel` to exist. It does not yet
 * when this runs: the caller is deferred to `geoleaf:theme:applied`, and the panel is
 * mounted by `capabilities/filter/lifecycle.ts` on `geoleaf:app:ready`, which
 * `revealApp()` dispatches from a LATER listener of that same `theme:applied`
 * (`app/init-reveal.ts` is registered after `applyState`'s own listener).
 * Applying against a null panel silently dropped the write, and the panel mounted a
 * moment later came up blank while the sources stayed filtered — a deep link like
 * `#gl_filter=montagne` filtered the data but left the search box empty, and the next
 * panel interaction re-read the empty controls and cleared the filter.
 * `app:ready` is dispatched synchronously inside that same `theme:applied` turn, so
 * waiting for it costs no perceptible delay; `FilterLifecycle` registered its own
 * `app:ready` listener at boot, i.e. strictly before this one, so the panel is up.
 */
function _restoreFilterState(state: PermalinkState, fields: readonly string[]): void {
    const filter = getPermalinkGeoLeaf()?.Filter;
    if (!filter?.applyFilter || !filter.getConfig) {
        const carried = FILTER_KEYS.filter((key) => state[key] !== undefined);
        if (carried.length === 0) return;
        const patch: Partial<PermalinkState> = {};
        for (const key of carried) Object.assign(patch, { [key]: state[key] });
        _markUnread(patch);
        getLog()?.warn?.(
            "[Permalink] the `filter` capability is not available — filter restore dropped; " +
                "the link's filter parameters are kept in the address."
        );
        return;
    }
    const descriptors = filter.getConfig()?.fields ?? [];
    const out: PermalinkFilterField[] = [];
    for (const d of descriptors) {
        const field = _restoredField(d, state, fields);
        if (field) out.push(field);
    }
    if (!out.length) return;
    const apply = (): void => filter.applyFilter!({ fields: out });
    if (typeof document === "undefined" || document.getElementById(FILTER_PANEL_ID)) {
        apply();
        return;
    }
    document.addEventListener("geoleaf:app:ready", apply, { once: true });
}

/**
 * What a link restores for one filter field — two readers, one per format.
 *
 * A link carrying per-field entries (`gl_f.<id>`, since 3.15.0) is read field by field: the
 * entry named by the descriptor's id, read by its kind. A link from before carries the four
 * by-kind slots, and is read as it always was — every descriptor of a kind gets that kind's
 * slot. The two are never mixed: per-field entries, when present, are the whole filter.
 *
 * 🛑 **The whitelist is applied HERE for a per-field entry**, and nowhere earlier: the entry
 * does not name its kind, so the URL layer cannot tell a tag field from a text one. A forged
 * link naming a field whose kind the profile excluded restores nothing for it.
 */
function _restoredField(
    d: { id: string; kind: string },
    state: PermalinkState,
    fields: readonly string[]
): PermalinkFilterField | null {
    if (!state.fieldFilters) return _mapDescriptorToField(d, state);
    const facet = facetOfKind(d.kind);
    if (facet === null || !fields.includes(facet)) return null;
    return decodeFieldFilter(d, state.fieldFilters);
}

/**
 * Maps one filter descriptor to a serialised field from the BY-KIND slots of a link written
 * before 3.15.0 (or null). The slots were pruned to the whitelist when the link was parsed.
 */
function _mapDescriptorToField(
    d: { id: string; kind: string },
    state: PermalinkState
): PermalinkFilterField | null {
    switch (d.kind) {
        case "text":
            return typeof state.filter === "string" && state.filter
                ? { id: d.id, kind: "text", text: state.filter }
                : null;
        case "taxonomy": {
            const values = state.categories ?? [];
            return values.length ? { id: d.id, kind: "taxonomy", values } : null;
        }
        case "tag":
            return state.tags?.length ? { id: d.id, kind: "tag", values: [...state.tags] } : null;
        case "range":
            return typeof state.rating === "number" && state.rating > 0
                ? { id: d.id, kind: "range", range: { min: state.rating } }
                : null;
        default:
            return null;
    }
}

/**
 * Puts the view of a link on the map: centre, zoom, and the angle when the link says one.
 *
 * A link that names its basemap was written with the angle: none in it means a flat view facing
 * north ({@link PermalinkState.basemap}). An older link says nothing of it, and the map keeps
 * the angle it has.
 */
function _restoreView(state: PermalinkState, map: IMapAdapter): void {
    _stopAngleFollow?.();
    _stopAngleFollow = null;
    const center = { lat: state.lat, lng: state.lng };
    const isAngleSaid =
        state.basemap !== undefined || state.bearing !== undefined || state.pitch !== undefined;
    if (!isAngleSaid) {
        map.setView(center, state.zoom);
        return;
    }
    const restore = (): void =>
        map.setView(center, state.zoom, { bearing: state.bearing ?? 0, pitch: state.pitch ?? 0 });
    restore();
    if (typeof document === "undefined") return;

    // 🛑 A basemap in relief puts its own tilt on the map when it is activated, and at boot that
    // comes AFTER this restore whenever its style is slow: the first activation is followed, and
    // the angle put back. That one alone — a basemap chosen later keeps the camera it declares.
    const onBasemap = (event: Event): void => {
        if (event instanceof CustomEvent && asObject(event.detail)?.["previousKey"]) return;
        const now = map.getCenter();
        const isStillThere =
            Math.abs(map.getZoom() - state.zoom) < 0.01 &&
            Math.abs(now.lat - state.lat) < 1e-5 &&
            Math.abs(now.lng - state.lng) < 1e-5;
        // A reader who has moved since is not taken back.
        if (isStillThere) restore();
    };
    document.addEventListener("geoleaf:basemap:change", onBasemap, { once: true });
    _stopAngleFollow = () => document.removeEventListener("geoleaf:basemap:change", onBasemap);
}

/**
 * Apply a permalink state to the map and UI.
 *
 * Map view is applied immediately (synchronous).
 * If a theme needs to be restored, it is applied once `geoleaf:themes:ready` fires,
 * then layer visibility and filter are applied after the resulting `geoleaf:theme:applied`.
 * Without a theme change, layers and filter are deferred to the first `geoleaf:theme:applied`
 * — or, on a profile that applies no theme at all, to one macrotask after `geoleaf:app:ready`.
 *
 * @param state - State to restore.
 * @param map - Map adapter instance.
 * @param config - Active permalink configuration. Its `fields` whitelist gates the per-field
 *   filter entries of the state, by the kind of the field each one names; absent, every
 *   facet is let through.
 */
export function applyState(
    state: PermalinkState,
    map: IMapAdapter,
    config: PermalinkConfig = {}
): void {
    _unread = {};
    // Immediate: restore map view. The basemap is asked for earlier, by the boot itself
    // (`app/init-features.ts`): applied here, the default one would be loaded first.
    _restoreView(state, map);

    if (typeof document === "undefined") return;

    const hasLayers = !!(state.layers && state.layers.length > 0);
    const hasShownLayers = !!(state.shownLayers && state.shownLayers.length > 0);
    const hasFilter = typeof state.filter === "string";
    const hasCategories = !!state.categories?.length;
    const hasTags = !!state.tags?.length;
    const hasRating = typeof state.rating === "number" && state.rating > 0;
    const hasFieldFilters = !!state.fieldFilters && Object.keys(state.fieldFilters).length > 0;
    const hasTheme = typeof state.theme === "string" && state.theme.length > 0;
    const hasDeferred =
        hasLayers ||
        hasShownLayers ||
        hasFilter ||
        hasCategories ||
        hasTags ||
        hasRating ||
        hasFieldFilters ||
        hasTheme;
    if (!hasDeferred) return;

    const fields = config.fields ?? DEFAULT_PERMALINK_FIELDS;
    function _applyLayersAndFilter(): void {
        applyPermalinkLayerVisibility(state, hasLayers, hasShownLayers);
        _restoreFilterState(state, fields);
    }

    if (hasTheme) {
        // Wait for ThemeSelector to finish its initial load, then switch theme if needed.
        // geoleaf:themes:ready fires once, after the default theme:applied.
        //
        // ⚠️ WITH A FALLBACK, because that event has exactly ONE emitter and three conditions:
        // `theme-selector` must be registered, a profile active, and both theme containers
        // present in the page. A page that misses any of them never emits — and without the
        // fallback below, everything deferred here (layer visibility, filter, shown-layers)
        // was silently LOST, not just the theme switch. `geoleaf:app:ready` always fires (the
        // reveal has its own safety timeout), and themes:ready normally follows it in the
        // same mount burst: a grace period after app:ready is therefore a reliable "the
        // emitter is not coming" signal. The theme switch itself is dropped in that case —
        // with no selector mounted there is nothing that can switch — but dropped LOUDLY,
        // and the rest of the deferred state still applies.
        let _handled = false;
        const _onThemesReady = function (): void {
            const themeSelector = getPermalinkGeoLeaf()?.ThemeSelector;
            const currentTheme = themeSelector?.getCurrentTheme?.();
            if (state.theme && currentTheme !== state.theme && themeSelector?.setTheme) {
                // Register layers/filter restore to fire after the next theme:applied
                document.addEventListener("geoleaf:theme:applied", _applyLayersAndFilter, {
                    once: true,
                });
                // `keepView`: the view of the address was restored above, and it wins over the
                // view the restored theme declares.
                themeSelector.setTheme(state.theme, { keepView: true }).catch(() => {
                    // setTheme() failed — theme:applied may never fire; apply directly
                    document.removeEventListener("geoleaf:theme:applied", _applyLayersAndFilter);
                    _applyLayersAndFilter();
                });
            } else {
                // Correct theme already active — layers are loaded, apply immediately
                _applyLayersAndFilter();
            }
        };
        document.addEventListener(
            "geoleaf:themes:ready",
            function (): void {
                if (_handled) return;
                _handled = true;
                _onThemesReady();
            },
            { once: true }
        );
        document.addEventListener(
            "geoleaf:app:ready",
            function (): void {
                setTimeout(function (): void {
                    if (_handled) return;
                    _handled = true;
                    getLog()?.warn?.(
                        "[Permalink] geoleaf:themes:ready never fired — theme restore dropped, " +
                            "applying deferred layers/filter without it."
                    );
                    // No selector to read it back: kept in the address, like the filter.
                    // Filter first: it may mark more unread parameters, and a single write
                    // then carries them all.
                    _applyLayersAndFilter();
                    if (state.theme && !getPermalinkGeoLeaf()?.ThemeSelector?.getCurrentTheme) {
                        _markUnread({ theme: state.theme });
                    }
                }, THEMES_READY_GRACE_MS);
            },
            { once: true }
        );
    } else {
        // No theme change — defer layers/filter to the first theme:applied.
        //
        // ⚠️ WITH A FALLBACK, for the same reason as above: a profile that declares no `themes`
        // never emits `geoleaf:theme:applied`, and everything deferred here was silently LOST.
        // `geoleaf:app:ready` always fires. On a profile with themes it is dispatched from a
        // listener of that very `theme:applied`, so the latch below is already set; one
        // macrotask of delay lets what mounts ON app:ready — the filter panel — come up first.
        let applied = false;
        const applyOnce = function (): void {
            if (applied) return;
            applied = true;
            document.removeEventListener("geoleaf:theme:applied", applyOnce);
            _applyLayersAndFilter();
        };
        document.addEventListener("geoleaf:theme:applied", applyOnce, { once: true });
        document.addEventListener(
            "geoleaf:app:ready",
            function (): void {
                setTimeout(applyOnce, 0);
            },
            { once: true }
        );
    }
}

/**
 * Start URL synchronisation: listen to map `moveend` and write the URL.
 *
 * Uses `history.replaceState()` only — no browser history entry is created.
 * The write is debounced by {@link SYNC_DEBOUNCE_MS} ms.
 *
 * @param map - Map adapter instance.
 * @param config - Active permalink configuration.
 * @returns A teardown that removes every listener attached by this call (map `moveend`
 *          plus the four `document` listeners), so a re-init or reset never leaks them.
 */
export function startSync(map: IMapAdapter, config: PermalinkConfig): () => void {
    function _doWrite() {
        try {
            const state = _captureState(map, config);
            const fragment = buildUrl(state, config);
            if (!fragment) return;

            const mode = config.mode ?? "hash";
            if (mode === "query") {
                history.replaceState(
                    null,
                    "",
                    window.location.pathname + fragment + window.location.hash
                );
            } else {
                history.replaceState(
                    null,
                    "",
                    window.location.pathname + window.location.search + fragment
                );
            }
        } catch {
            // Silently ignore — history API may be unavailable (e.g. file:// protocol)
        }
    }

    // Map pan/zoom — debounced at 400 ms to avoid excessive writes while dragging.
    const writeOnMove = _debounce(_doWrite, SYNC_DEBOUNCE_MS);
    map.on("moveend", writeOnMove);

    // A deferred restore that found parameters the page cannot read rewrites the address with
    // them — short debounce, so the filter and the theme dropped in the same turn make one write.
    const writeOnUnread = _debounce(_doWrite, 50);
    _requestWrite = writeOnUnread;

    // Document listeners registered below — kept so the teardown removes the exact refs.
    const docListeners: Array<[string, () => void]> = [];
    if (typeof document !== "undefined") {
        const writeOnBasemap = _debounce(_doWrite, 50);
        document.addEventListener("geoleaf:basemap:change", writeOnBasemap);
        docListeners.push(["geoleaf:basemap:change", writeOnBasemap]);

        // Layer visibility toggled by the user — use a very short debounce (50 ms) so the
        // URL reflects the new state almost immediately and is never cancelled by a concurrent
        // moveend event firing within the 400 ms window.
        const writeOnVisibility = _debounce(_doWrite, 50);
        document.addEventListener("geoleaf:geojson:visibility-changed", writeOnVisibility);
        docListeners.push(["geoleaf:geojson:visibility-changed", writeOnVisibility]);

        // Filter changes and theme switches — short debounce too (they batch quickly).
        const writeOnFilter = _debounce(_doWrite, 50);
        document.addEventListener("geoleaf:filters:applied", writeOnFilter);
        docListeners.push(["geoleaf:filters:applied", writeOnFilter]);

        const writeOnTheme = _debounce(_doWrite, 50);
        document.addEventListener("geoleaf:theme:applied", writeOnTheme);
        docListeners.push(["geoleaf:theme:applied", writeOnTheme]);
    }

    // The restore made for THIS map: a session replaced by another must not stop the other's.
    const stopAngleFollow = _stopAngleFollow;

    // Teardown — symmetric with the registration above. Returned so the facade can stop
    // syncing on re-init / reset and never leak the map + document listeners.
    return function stopSync(): void {
        if (_requestWrite === writeOnUnread) _requestWrite = null;
        map.off("moveend", writeOnMove);
        stopAngleFollow?.();
        for (const [event, handler] of docListeners) {
            document.removeEventListener(event, handler);
        }
    };
}
