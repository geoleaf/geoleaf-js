/*!
 * @geoleaf/core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * GeoLeaf UI – Mobile toolbar: pill DOM creation, nav arrows and filter state. The tooltip
 * lives in `toolbar-tooltip.ts`.
 */

import { DOMSecurity } from "../../security/dom-security.js";
import { domState } from "./mobile-toolbar-state.js";
import { getGeoLeaf } from "../../../utils/general/geoleaf-global.js";
import { getLabel } from "../../../utils/i18n/i18n.js";
import { resolveRovingIndex } from "../roving-tabindex.js";
import {
    lazySlotsToDraw,
    resolveUISlotVisibility,
    slotAvailabilityOptions,
    UI_SLOT_SVG_TAGS,
    hideSlotIcons,
} from "../ui-slot-builder.js";
import type { IModuleUISlot } from "../../../contracts/core-module.contract.ts";

type MobileIconDef = NonNullable<IModuleUISlot["mobileIcon"]>;

/**
 * Builds an SVG icon element from path data.
 *
 * Constructed node by node, never parsed from a markup string — the same rule the security
 * helpers enforce, applied here because the path data comes from configuration.
 *
 * @param pathData - The `d` attribute of the path.
 * @param size - Width and height in pixels. Defaults to `22`.
 * @returns The icon element, not yet attached.
 */
export function createSvgIcon(pathData: string, size = 22): SVGElement {
    const opts = { stroke: "currentColor", strokeWidth: "2", fill: "none" as const };
    return DOMSecurity.createSVGIcon(size, size, pathData, opts);
}

/**
 * Updates nav arrow visibility according to current scroll position.
 * Arrows appear only when the content overflows the visible area.
 */
export function updateNavVisibility(): void {
    if (!domState.scrollEl || !domState.navUp || !domState.navDown) return;
    const { scrollTop, scrollHeight, clientHeight } = domState.scrollEl;
    const hasOverflow = scrollHeight > clientHeight + 2;
    const canScrollUp = scrollTop > 2;
    const canScrollDown = scrollTop + clientHeight < scrollHeight - 2;

    domState.navUp.classList.toggle("gl-is-visible", hasOverflow && canScrollUp);
    domState.navDown.classList.toggle("gl-is-visible", hasOverflow && canScrollDown);
}

/**
 * Refreshes the visual state of the filter button (active / reset).
 */
export function refreshFilterButtonState(): void {
    let active = domState.options?.getFilterActiveState?.() ?? false;
    if (!active) {
        const panel = document.querySelector("#gl-filter-panel");
        if (panel) {
            const checkedCats = panel.querySelectorAll(
                ".gl-filter-tree__checkbox--category:checked, .gl-filter-tree__checkbox--subcategory:checked"
            ).length;
            const selectedTags = panel.querySelectorAll(
                ".gl-filter-panel__tag-badge.gl-is-selected"
            ).length;
            active = checkedCats > 0 || selectedTags > 0;
        }
    }
    domState.filterBtn?.classList.toggle("gl-map-toolbar__btn--active", active);
    domState.filterGroup?.classList.toggle("gl-has-active-filters", active);
}

function _getNavItems() {
    return [
        {
            id: "",
            label: getLabel("aria.toolbar.fullscreen"),
            tooltip: getLabel("aria.toolbar.fullscreen"),
            path: "M4 4h6M4 4v6M20 4h-6M20 4v6M4 20h6M4 20v-6M20 20h-6M20 20v-6",
            action: "fullscreen",
        },
        {
            id: "",
            label: getLabel("aria.toolbar.zoom_in"),
            tooltip: getLabel("aria.toolbar.zoom_in"),
            path: "M12 5v14M5 12h14",
            action: "zoom-in",
        },
        {
            id: "",
            label: getLabel("aria.toolbar.zoom_out"),
            tooltip: getLabel("aria.toolbar.zoom_out"),
            path: "M5 12h14",
            action: "zoom-out",
        },
        ...(domState.options?.showGeolocation !== false
            ? [
                  {
                      id: "geoloc",
                      label: getLabel("aria.toolbar.geoloc"),
                      tooltip: getLabel("aria.toolbar.geoloc"),
                      path: "M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10 10-4.5 10-10S17.5 2 12 2zm0 7a3 3 0 100 6 3 3 0 000-6z",
                  },
              ]
            : []),
    ];
}

function _getMapToolItems() {
    // Legend and table are rendered dynamically via registry.getUISlots()
    return [
        ...(domState.options?.showThemeSelector !== false
            ? [
                  {
                      id: "",
                      label: getLabel("aria.toolbar.themes"),
                      tooltip: getLabel("tooltip.toolbar.themes"),
                      path: "M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z",
                      action: "themes",
                  },
              ]
            : []),
        ...(domState.options?.showLayerManager !== false
            ? [
                  {
                      id: "layers",
                      label: getLabel("aria.toolbar.layers"),
                      tooltip: getLabel("tooltip.toolbar.layers"),
                      path: "M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5",
                  },
              ]
            : []),
    ];
}

function _getToolbarItems() {
    // Search is rendered dynamically via registry.getUISlots()
    //
    // The "add a POI" button left this list. It was built here behind
    // `showAddPoi && POIAddFormContract.isAddFormAvailable()`, i.e. a NAMESPACE
    // PROBE of a plugin, evaluated ONCE at boot (`_getToolbarItems` has one caller
    // and no rebuild exists). That only held because `addpoi` was loaded as an eager
    // `<script>` tag; any lazy plugin made the probe false forever and the button
    // vanished WITHOUT A WORD — the error guard meant to flag it living itself
    // behind the never-created button.
    // It therefore goes through the lazy-slot path (`getLazyUISlots`, below), which
    // `apps/geoleaf-app/init.js` declares BEFORE the plugin loads.
    return [
        ..._getNavItems(),
        ...(domState.options?.showProximity !== false
            ? [
                  {
                      id: "proximity",
                      label: getLabel("aria.toolbar.proximity"),
                      tooltip: getLabel("tooltip.toolbar.proximity"),
                      path: "M12 2v2M12 20v2M2 12h2M20 12h2M12 12m-3 0a3 3 0 1 0 6 0a3 3 0 1 0-6 0M12 12m-7 0a7 7 0 1 0 14 0a7 7 0 1 0-14 0",
                  },
              ]
            : []),
        ..._getMapToolItems(),
    ];
}

function _buildToolbarButton(
    b: { id: string; label: string; path: string; action?: string; tooltip: string },
    scroll: HTMLElement
): void {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "gl-map-toolbar__btn";
    if (b.id) btn.setAttribute("data-gl-sheet", b.id);
    btn.setAttribute("aria-label", b.label);
    btn.setAttribute("data-tooltip", b.tooltip);
    if (b.action) btn.setAttribute("data-gl-toolbar-action", b.action);
    if ((b.id && !["geoloc", "proximity"].includes(b.id)) || b.action === "themes")
        btn.setAttribute("aria-expanded", "false");
    // On / off buttons: they open nothing, they switch a state, and say which.
    if (b.id === "geoloc" || b.action === "fullscreen") btn.setAttribute("aria-pressed", "false");
    btn.appendChild(createSvgIcon(b.path));
    scroll.appendChild(btn);
}

/**
 * Places the filter group among the fixed buttons: immediately before the layers button, or
 * after the last fixed button when the layer manager is off.
 *
 * Anchored on a NAMED neighbour, not on a rank. The group used to be appended when the button
 * loop reached index 6 — but the fixed list varies with three flags (geolocation, theme selector,
 * layer manager), and with any one of them off it stops at six entries: index 6 was never
 * reached and the group was never created, without a word. The rank had already drifted once:
 * set as "after proximity" while the search button was still in the list, it silently became
 * "after themes" when the search left.
 *
 * Must run BEFORE the registry icons are appended, so that "no layers button" lands after the
 * last fixed button rather than at the end of the bar.
 */
function _placeFilterGroup(scroll: HTMLElement, filterGroup: HTMLElement): void {
    if (domState.options?.showFilterPanel === false) return;
    // `insertBefore(…, null)` appends — the "no layers button" case.
    scroll.insertBefore(filterGroup, scroll.querySelector('[data-gl-sheet="layers"]'));
}

function _attachNavScroll(btn: HTMLButtonElement, direction: number): void {
    const SCROLL_STEP = 80;
    btn.addEventListener("click", () => {
        if (domState.scrollEl) {
            domState.scrollEl.scrollBy({ top: direction * SCROLL_STEP, behavior: "smooth" });
        }
    });
}

function _createFilterGroup(): HTMLElement {
    const filterGroup = document.createElement("div");
    filterGroup.className = "gl-map-toolbar__group";
    domState.filterGroup = filterGroup;
    const filterBtn = document.createElement("button");
    filterBtn.type = "button";
    filterBtn.className = "gl-map-toolbar__btn";
    filterBtn.setAttribute("data-gl-sheet", "filters");
    filterBtn.setAttribute("aria-label", getLabel("aria.toolbar.filters"));
    filterBtn.setAttribute("aria-expanded", "false");
    filterBtn.appendChild(createSvgIcon("M4 4h16v2.5l-6 6v6l-4 2v-8l-6-6V4z"));
    domState.filterBtn = filterBtn;
    const resetBtn = document.createElement("button");
    resetBtn.type = "button";
    resetBtn.className = "gl-map-toolbar__reset";
    resetBtn.setAttribute("aria-label", getLabel("aria.toolbar.reset_filters"));
    resetBtn.setAttribute("data-gl-toolbar-action", "reset-filters");
    resetBtn.appendChild(createSvgIcon("M4 6h16M4 12h16M4 18h16M3 3l18 18", 18));
    domState.resetBtn = resetBtn;
    filterGroup.appendChild(filterBtn);
    filterGroup.appendChild(resetBtn);
    filterBtn.setAttribute("data-tooltip", getLabel("tooltip.toolbar.filters"));
    return filterGroup;
}

/**
 * Implements roving tabindex on the toolbar (WCAG 2.1 §1.5.5).
 * Only the active button exposes tabindex=0; arrow keys cycle focus.
 */
/** Every button of the toolbar, displayed or not. */
const TOOLBAR_BUTTONS = ".gl-map-toolbar__btn, .gl-map-toolbar__reset";

/** The toolbar's enabled, DISPLAYED buttons — a hidden one is no roving target. */
function _rovingButtons(toolbar: HTMLElement): HTMLButtonElement[] {
    return Array.from(
        toolbar.querySelectorAll<HTMLButtonElement>(
            ".gl-map-toolbar__btn:not([disabled]), .gl-map-toolbar__reset:not([disabled])"
        )
    ).filter((b) => b.offsetParent !== null);
}

/**
 * Takes the buttons appended after installation out of the tab order. Capabilities and
 * plugins (language, palette, theme toggle, a plugin's credential button) add theirs once
 * the bar is built: without a `tabindex`, each one was a tab stop of its own. The arrows
 * still reach them.
 */
function _adoptLateButtons(toolbar: HTMLElement): void {
    toolbar.querySelectorAll<HTMLElement>(TOOLBAR_BUTTONS).forEach((b) => {
        if (!b.hasAttribute("tabindex")) b.setAttribute("tabindex", "-1");
    });
    if (!toolbar.querySelector(`:is(${TOOLBAR_BUTTONS})[tabindex="0"]`)) {
        syncToolbarTabStops(toolbar);
    }
}

/**
 * Makes the toolbar ONE tab stop: its first displayed button keeps `tabindex="0"`, every
 * other one gets `-1`.
 *
 * ⚠️ Call it once the toolbar is IN the page. A detached button has no `offsetParent`, so
 * on a detached toolbar this finds no button and sets nothing — which is what happened
 * when it only ran at build time: every button stayed a tab stop until the first focus.
 *
 * @param toolbar - The `role="toolbar"` element.
 */
export function syncToolbarTabStops(toolbar: HTMLElement): void {
    // A button hidden now (the filter reset) is shown later: it must not come back a tab stop.
    toolbar
        .querySelectorAll<HTMLElement>(TOOLBAR_BUTTONS)
        .forEach((b) => b.setAttribute("tabindex", "-1"));
    _rovingButtons(toolbar)[0]?.setAttribute("tabindex", "0");
}

function _attachRovingTabindex(toolbar: HTMLElement): void {
    const _btns = (): HTMLButtonElement[] => _rovingButtons(toolbar);

    // Initialise when already attached; `initMobileToolbar` runs it again after insertion.
    syncToolbarTabStops(toolbar);

    toolbar.addEventListener("keydown", (e: KeyboardEvent) => {
        const btns = _btns();
        if (!btns.length) return;
        const idx = btns.indexOf(document.activeElement as HTMLButtonElement);
        if (idx === -1) return;

        const next = resolveRovingIndex(e.key, idx, btns.length);
        if (next === null) return;

        const current = btns[idx];
        const target = btns[next];
        if (!current || !target) return;

        e.preventDefault();
        current.setAttribute("tabindex", "-1");
        target.setAttribute("tabindex", "0");
        target.focus();
    });

    // Keep tabindex=0 in sync when a button receives focus by any means
    toolbar.addEventListener("focusin", (e: FocusEvent) => {
        const target = e.target as HTMLElement;
        const btn = target.closest<HTMLButtonElement>(
            ".gl-map-toolbar__btn, .gl-map-toolbar__reset"
        );
        if (!btn) return;
        _btns().forEach((b) => b.setAttribute("tabindex", b === btn ? "0" : "-1"));
    });
}

/**
 * Builds a mobile toolbar icon button for a registry module or lazy plugin slot,
 * or returns null when an idempotency, profileKey or requiresPlugin guard rejects it.
 * SVG icon is routed through the sanitizer to strip scripts/handlers.
 */
function _buildMobileIconButton(
    scroll: HTMLElement,
    id: string,
    icon: MobileIconDef,
    opts: {
        checkRequiresPlugin: boolean;
        useDefaultVisible: boolean;
        hasDesktopTabButton: boolean;
        moduleGateId?: string;
        requiresCapability?: string;
        availability?: { owner: string; predicate: () => boolean };
    }
): HTMLButtonElement | null {
    // Idempotent — skip if already rendered (e.g. after a re-render call)
    if (scroll.querySelector(`[data-gl-sheet="${id}"]`)) return null;

    // profileKey + requiresPlugin guards (shared with the desktop tab builder)
    if (!resolveUISlotVisibility(icon, opts)) return null;

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "gl-map-toolbar__btn";
    btn.setAttribute("data-gl-sheet", id);
    btn.setAttribute("aria-label", getLabel(icon.labelKey));
    btn.setAttribute("data-tooltip", getLabel(icon.labelKey));
    btn.setAttribute("aria-expanded", "false");
    if (icon.action) btn.setAttribute("data-gl-toolbar-action", icon.action);
    // Hide in pill on desktop when the module also exposes a desktopTabButton
    if (opts.hasDesktopTabButton) btn.setAttribute("data-gl-desktop-slot", "");
    // @security Route module-provided SVG through sanitizer to strip scripts/handlers
    DOMSecurity.setSafeHTML(btn, icon.icon, UI_SLOT_SVG_TAGS);
    hideSlotIcons(btn);
    return btn;
}

/**
 * Appends toolbar buttons for modules that declare a `mobileIcon` UI slot.
 *
 * Icons are rendered by **declared `mobileIcon.order`** (ascending), then by module
 * registration order for those that declare none — socle-init 7.5.
 *
 * ⚠️ The previous rule was registration order alone, and the comment here said so. That made
 * the toolbar layout an emergent property of `presets/manifest.full.ts`, whose order is
 * load-bearing for **three other, unrelated reasons** (Kahn tie-breaks, `sharedLifecycle`
 * sequencing, dependency edges). Reordering the manifest for any of them silently moved the
 * buttons, and nothing named the coupling. `filterTab` already carried an explicit `order`;
 * this aligns the two halves of `IModuleUISlot`.
 *
 * Each button gets `data-gl-sheet={moduleId}` for the existing sheet delegation.
 */
function _appendRegistryIcons(scroll: HTMLElement): void {
    const registry = getGeoLeaf()?.registry;
    if (!registry) return;

    const showMap: Record<string, boolean> = {
        legend: domState.options?.showLegend !== false,
        filters: domState.options?.showFilterPanel !== false,
    };

    // Stable sort on a copy: modules without `order` keep their relative registration order
    // and land after every ordered one. `Array.prototype.sort` is stable per spec, so the
    // comparator only has to be total on the ordered subset.
    const ordered = [...registry.getAll()].sort((a, b) => {
        const oa = a.ui?.mobileIcon?.order;
        const ob = b.ui?.mobileIcon?.order;
        if (oa === undefined && ob === undefined) return 0;
        if (oa === undefined) return 1;
        if (ob === undefined) return -1;
        return oa - ob;
    });

    for (const mod of ordered) {
        if (!mod.ui?.mobileIcon) continue;
        if (mod.id in showMap && !showMap[mod.id]) continue;
        const btn = _buildMobileIconButton(scroll, mod.id, mod.ui.mobileIcon, {
            checkRequiresPlugin: true,
            useDefaultVisible: true,
            hasDesktopTabButton: !!mod.ui.desktopTabButton,
            ...slotAvailabilityOptions(mod.id, mod.ui),
        });
        if (btn) scroll.appendChild(btn);
    }

    // Lazy plugins (S4): render the toolbar buttons of the plugins registered lazy, their bundle
    // loaded or not (`lazySlotsToDraw`). Buttons are added here so they appear at boot without
    // loading the bundle — and at the next one, once it is loaded.
    for (const slot of lazySlotsToDraw()) {
        const icon = slot.mobileIcon;
        if (!icon) continue;
        const btn = _buildMobileIconButton(scroll, slot.id, icon, {
            checkRequiresPlugin: false,
            useDefaultVisible: false,
            hasDesktopTabButton: !!slot.desktopTabButton,
            // Aligns the lazy path on what THIS PLUGIN's `entry.ts` does — only
            // three of six gate on `enabled`, hence the opt-in rather than a uniform
            // rule (detailed motive on `PluginLazyUI.gateOnModuleEnabled`).
            //
            // ⚠️ Conditional spread and not `: … : undefined` —
            // `exactOptionalPropertyTypes` refuses an EXPLICIT `undefined` on an
            // optional property, and it is right: "absent" and "present at
            // undefined" are not the same contract. The first draft wrote the
            // ternary, and the build went red (TS2379).
            ...(slot.gateOnModuleEnabled ? { moduleGateId: slot.pluginName } : {}),
            ...(slot.requiresCapability ? { requiresCapability: slot.requiresCapability } : {}),
        });
        if (btn) scroll.appendChild(btn);
    }
}

/**
 * Builds the mobile toolbar's DOM skeleton, without wiring any behaviour.
 *
 * Structure only: the buttons exist but do nothing until the state module binds them. The
 * split is what lets the toolbar be rebuilt on a layout change without re-registering
 * listeners.
 *
 * @returns The toolbar root, not yet attached.
 */
export function createToolbarDom(): HTMLElement {
    const wrapper = document.createElement("div");
    wrapper.className = "gl-map-toolbar-wrapper";
    // Held for the teardown and for the idempotence guard — this is the node the
    // orchestrator appends to `glMain`, and the one a host's DOM contract names.
    domState.toolbarWrapper = wrapper;

    const navUp = document.createElement("button");
    navUp.type = "button";
    navUp.className = "gl-map-toolbar__nav";
    navUp.setAttribute("aria-label", getLabel("aria.toolbar.scroll_up"));
    // Out of the Tab order, both arrows: they scroll for the pointer, while the keyboard moves
    // through the toolbar with its arrow keys and each focused button scrolls itself into view.
    // In the Tab order, an arrow that fades out once the end is reached kept the focus while
    // hidden (WCAG 2.4.11).
    navUp.tabIndex = -1;
    navUp.innerHTML =
        '<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 15l-6-6-6 6"/></svg>';
    wrapper.appendChild(navUp);
    domState.navUp = navUp;

    const toolbar = document.createElement("div");
    toolbar.className = "gl-map-toolbar";
    toolbar.setAttribute("role", "toolbar");
    toolbar.setAttribute("aria-label", getLabel("aria.toolbar.root"));
    domState.toolbar = toolbar;

    const scroll = document.createElement("div");
    scroll.className = "gl-map-toolbar__scroll";
    domState.scrollEl = scroll;

    const filterGroup = _createFilterGroup();

    const items = _getToolbarItems();
    items.forEach((b) => _buildToolbarButton(b, scroll));
    _placeFilterGroup(scroll, filterGroup);

    // Render module-driven toolbar icons from registry UI slots
    _appendRegistryIcons(scroll);

    toolbar.appendChild(scroll);
    wrapper.appendChild(toolbar);

    const navDown = document.createElement("button");
    navDown.type = "button";
    navDown.className = "gl-map-toolbar__nav";
    navDown.setAttribute("aria-label", getLabel("aria.toolbar.scroll_down"));
    navDown.tabIndex = -1;
    navDown.innerHTML =
        '<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 9l6 6 6-6"/></svg>';
    wrapper.appendChild(navDown);
    domState.navDown = navDown;

    _attachNavScroll(navUp, -1);
    _attachNavScroll(navDown, 1);

    scroll.addEventListener("scroll", updateNavVisibility, { passive: true });

    if (typeof ResizeObserver !== "undefined") {
        const ro = new ResizeObserver(() => updateNavVisibility());
        ro.observe(scroll);
        // Held so the teardown can disconnect it. An observer whose only reference is
        // this local keeps observing for the life of the page — and a second init adds
        // a second one, because nothing can reach the first to stop it.
        domState.resizeObserver = ro;
    }

    // Roving tabindex for keyboard navigation within role=toolbar (1.5.5)
    toolbar.setAttribute("aria-orientation", "vertical");
    _attachRovingTabindex(toolbar);
    if (typeof MutationObserver !== "undefined") {
        const mo = new MutationObserver(() => _adoptLateButtons(toolbar));
        mo.observe(toolbar, { childList: true, subtree: true });
        // Held for the teardown, like the resize observer above.
        domState.tabStopObserver = mo;
    }

    return wrapper;
}
