/*!
 * @geoleaf-plugins/measure — Floating measure sub-menu
 * © 2026 Mattieu Pottier — MIT License
 *
 * Draggable sub-menu — tool buttons, recap-box host, pill layout matching the left
 * toolbar bar, unit cycle buttons (m↔km, m²→ha→km²), icon-only tool/action buttons,
 * onToggle callback for pill active state.
 * https://geoleaf.dev
 */
import type { MeasureConfig, MeasureMap, MeasureType, MeasureToolId, Units } from "./types.js";
import { getMeasureConfig } from "./config.js";
import { _getNativeMap, _el, _getLabel } from "./internal.js";
import {
    wireDrag,
    wireFloatingPanel,
    wireTooltips,
    followTooltip,
    wireTouchDrag,
    positionMenuNear,
    refreshTooltip,
} from "@geoleaf/host-runtime";
import { createSVGIcon, type FloatingPanel } from "@geoleaf/host-runtime";
import { initRecapBox, setRecapMenuOpen, destroyRecapBox } from "./recap-box.js";
import { nextUnit, unitButtonName, unitButtonText, type UnitButtonType } from "./unit-labels.js";

// ---------------------------------------------------------------------------
// Module state
// ---------------------------------------------------------------------------

let _root: HTMLElement | null = null;
let _menuEl: HTMLElement | null = null;
let _isOpen = false;
let _activeTool: MeasureToolId | null = null;
let _units: Units = { distance: "auto", area: "auto" };
let _cfg: MeasureConfig | null = null;
let _distUnitBtn: HTMLButtonElement | null = null;
let _areaUnitBtn: HTMLButtonElement | null = null;
let _scrollEl: HTMLElement | null = null;
let _navUp: HTMLElement | null = null;
let _navDown: HTMLElement | null = null;
let _resizeObserver: ResizeObserver | null = null;
let _tooltipEl: HTMLDivElement | null = null;
let _onToggle: ((open: boolean) => void) | undefined;
let _onToolSelect: ((type: MeasureToolId | null, keyboardOpener?: HTMLElement) => void) | undefined;
let _onUnitsChange: ((u: Partial<Units>) => void) | undefined;
let _onClearAll: (() => void) | undefined;
let _onExport: (() => void) | undefined;
let _submenuOpenListener: ((e: Event) => void) | null = null;
/** The menu's keyboard: toolbar, roving focus, Escape, the handle's arrows. */
let _keys: FloatingPanel | null = null;
/** The control focused when the menu opened, for the focus to go back to. */
let _opener: Element | null = null;

/** Callbacks provided by the public API layer. */
interface MenuCallbacks {
    /** Called when the menu opens (true) or closes (false). */
    onToggle?: (open: boolean) => void;
    /**
     * A tool was armed or disarmed. `keyboardOpener` is the tool's button when the keyboard
     * (or an assistive technology) pressed it — the tool then measures through the core's
     * pointer instead of waiting for clicks.
     */
    onToolSelect?: (type: MeasureToolId | null, keyboardOpener?: HTMLElement) => void;
    onUnitsChange?: (u: Partial<Units>) => void;
    onClearAll?: () => void;
    onExport?: () => void;
}

// ---------------------------------------------------------------------------
// SVG icon constants
// ---------------------------------------------------------------------------

const _SVG_GRIP = "M5 8H19M5 12H19M5 16H19";
const _SVG_DISTANCE = "M4 20L20 4M7.5 18.5L9.5 16.5M11 15L13 13M14.5 11.5L16.5 9.5";
const _SVG_GPS =
    "M12 2C8.69 2 6 4.69 6 8c0 4.5 6 14 6 14s6-9.5 6-14c0-3.31-2.69-6-6-6zM10 8a2 2 0 104 0a2 2 0 10-4 0";
const _SVG_RECT =
    "M4.5 6h15a1.5 1.5 0 011.5 1.5v9a1.5 1.5 0 01-1.5 1.5h-15a1.5 1.5 0 01-1.5-1.5v-9a1.5 1.5 0 011.5-1.5z";
const _SVG_CIRCLE = "M3 12a9 9 0 1018 0a9 9 0 10-18 0";
const _SVG_POLYGON = "M12 3L20 7.5L20 16.5L12 21L4 16.5L4 7.5z";
const _SVG_ANNOT_TOOLTIP = "M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z";
const _SVG_CLEAR = "M3 6L5 6L21 6M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6m3 0V4h6v2";
const _SVG_EXPORT = "M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M7 10L12 15L17 10M12 15V3";
const _SVG_CHEVRON_UP = "M18 15l-6-6-6 6";
const _SVG_CHEVRON_DOWN = "M6 9l6 6 6-6";

// ---------------------------------------------------------------------------
// SVG helper — static source paths only, never user input
// ---------------------------------------------------------------------------

function _makeIcon(pathData: string): SVGElement {
    // Sized by the menu's stylesheet, hence no `width`/`height` attribute.
    return createSVGIcon(null, null, pathData);
}

// ---------------------------------------------------------------------------
// Unit cycling
// ---------------------------------------------------------------------------

function _cycleDistUnit(): void {
    _units.distance = nextUnit("dist", _units.distance);
    _syncUnitBtns();
    _onUnitsChange?.({ distance: _units.distance });
}

function _cycleAreaUnit(): void {
    _units.area = nextUnit("area", _units.area);
    _syncUnitBtns();
    _onUnitsChange?.({ area: _units.area });
}

function _syncUnitBtn(btn: HTMLButtonElement | null, type: UnitButtonType): void {
    if (!btn) return;
    const unit = type === "dist" ? _units.distance : _units.area;
    const text = unitButtonText(type, unit);
    const name = unitButtonName(type, unit);
    btn.textContent = text;
    // The accessible name must contain the text the button shows (WCAG 2.5.3, "Label in
    // Name"): a voice command says what is read on screen. A fixed unit is already in its
    // name; the automatic mode shows "~ m", which the word "automatic" does not carry. Joined
    // by a comma, not in parentheses: an accessibility checker reads a name without its
    // parentheticals, and would not find the shown text in one.
    btn.dataset.tooltip = name.includes(text) ? name : `${name}, ${text}`;
    btn.setAttribute("aria-label", btn.dataset.tooltip);
    // Cycled from the keyboard, the button keeps the focus: its shown tooltip follows.
    refreshTooltip(btn);
}

function _syncUnitBtns(): void {
    _syncUnitBtn(_distUnitBtn, "dist");
    _syncUnitBtn(_areaUnitBtn, "area");
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Initialises the floating menu with config and callbacks.
 * Idempotent: updates callbacks without rebuilding the DOM if already initialised.
 */
export function initMenu(cfg: MeasureConfig, cbs: MenuCallbacks = {}): void {
    _cfg = cfg;
    _onToggle = cbs.onToggle;
    _onToolSelect = cbs.onToolSelect;
    _onUnitsChange = cbs.onUnitsChange;
    _onClearAll = cbs.onClearAll;
    _onExport = cbs.onExport;
    _units = { distance: cfg.defaultDistanceUnit, area: cfg.defaultAreaUnit };
    if (!_root) {
        const map = _getNativeMap();
        if (map) _buildDOM(map, cfg);
    } else {
        _syncUnitBtns();
    }
}

/**
 * Toggles the sub-menu open or closed.
 * Lazy-initialises the DOM if initMenu() was not called before.
 */
export function toggleMeasureMenu(): void {
    // The control that asked — the map toolbar's button — is the one focused right now.
    if (!_isOpen) _opener = document.activeElement;
    if (!_root) {
        const map = _getNativeMap();
        if (!map) return;
        const cfg = _cfg ?? getMeasureConfig();
        _cfg = cfg;
        _units = { distance: cfg.defaultDistanceUnit, area: cfg.defaultAreaUnit };
        _buildDOM(map, cfg);
    }
    _isOpen ? _close() : _open();
}

/**
 * Sets the armed tool's VISUAL state only — does not notify `onToolSelect`.
 *
 * ⚠️ Use {@link selectTool} to actually arm a tool. This one is for the disarm paths
 * that have already torn the tools down themselves (`stopMeasure`, `clearAll`, the GPS
 * completion callback), where notifying would run `_deactivateAll()` a second time —
 * re-entrantly, in the GPS case.
 */
export function setActiveTool(type: MeasureToolId | null): void {
    _activeTool = type;
    _syncActiveButton();
}

/**
 * Arms `type` programmatically, exactly as clicking its button does.
 *
 * This is the path `GeoLeaf.Measure.startMeasure()` needs: `setActiveTool()` only lights
 * the button up, so the public API armed the UI and never wired a single drawing handler
 * (CDC finding #1). The two intents had drifted into two code paths — a click went
 * through `_onToolSelect`, the API did not.
 */
export function selectTool(type: MeasureToolId | null, keyboardOpener?: HTMLElement): void {
    _activeTool = type;
    _syncActiveButton();
    _onToolSelect?.(type, keyboardOpener);
}

/** Returns the currently armed tool, or null if none. */
export function getCurrentTool(): MeasureToolId | null {
    return _activeTool;
}

/** Updates the unit toggle buttons to reflect the given partial units. */
export function setCurrentUnits(u: Partial<Units>): void {
    _units = { ..._units, ...u };
    _syncUnitBtns();
}

/** Returns a copy of the currently active units. */
export function getCurrentUnits(): Units {
    return { ..._units };
}

/**
 * Overrides the floating menu position (viewport-absolute pixels). The tooltip shown for the
 * focused button moves with it.
 */
export function setMenuPosition(top: number, left: number): void {
    if (!_root) return;
    _root.style.setProperty("--gl-measure-top", `${top}px`);
    _root.style.setProperty("--gl-measure-left", `${left}px`);
    followTooltip();
}

/** Returns the rendered height of the menu element (0 if hidden or not built). */
export function getMenuHeight(): number {
    return _menuEl?.offsetHeight ?? 0;
}

/**
 * Places the menu to the right of the toolbar pill, vertically centred on it and
 * clamped inside the map container.
 *
 * Moved out of `public-api.openMeasureMenu` at PLUGINS S5 — the façade exposes the API,
 * it does not hold layout logic — and the geometry itself lives in
 * `@geoleaf/host-runtime`, shared with `plugin-editor` which computed it identically.
 * This function is the measure plugin's binding of it to its own menu.
 *
 * @param pillEl - The clicked toolbar button; its pill-bar ancestor is preferred as the
 * anchor so the menu aligns to the bar rather than to one button.
 * @param mapEl - The map container the result is clamped to.
 */
export function positionMeasureMenuNear(pillEl: Element, mapEl: HTMLElement): void {
    // The menu is placed in the window: what is measured from the map's edge needs that edge.
    const mapTop = Math.max(0, mapEl.getBoundingClientRect().top);
    _root?.style.setProperty("--gl-measure-map-top", `${mapTop}px`);
    positionMenuNear(pillEl, mapEl, {
        menuHeight: getMenuHeight(),
        setPosition: setMenuPosition,
    });
}

/** Removes the menu DOM and resets all module state. */
export function destroyMenu(): void {
    if (_submenuOpenListener) {
        document.removeEventListener("geoleaf:submenu:open", _submenuOpenListener);
        _submenuOpenListener = null;
    }
    _resizeObserver?.disconnect();
    _resizeObserver = null;
    _root?.parentNode?.removeChild(_root);
    destroyRecapBox();
    _root = null;
    _menuEl = null;
    _keys = null;
    _opener = null;
    _scrollEl = null;
    _navUp = null;
    _navDown = null;
    _tooltipEl = null;
    _isOpen = false;
    _activeTool = null;
    _cfg = null;
    _distUnitBtn = null;
    _areaUnitBtn = null;
    _onToggle = undefined;
    _onToolSelect = undefined;
    _onUnitsChange = undefined;
    _onClearAll = undefined;
    _onExport = undefined;
}

// ---------------------------------------------------------------------------
// DOM construction
// ---------------------------------------------------------------------------

type ToolDef = { id: MeasureType; lk: string; ak: string; svg: string };

const _GROUPS: Array<{ tools: ToolDef[] }> = [
    {
        tools: [
            {
                id: "distance",
                lk: "measure.tool.distance",
                ak: "measure.aria.distanceTool",
                svg: _SVG_DISTANCE,
            },
            { id: "gps", lk: "measure.tool.gps", ak: "measure.aria.gpsTool", svg: _SVG_GPS },
        ],
    },
    {
        tools: [
            { id: "rect", lk: "measure.tool.rect", ak: "measure.aria.rectTool", svg: _SVG_RECT },
            {
                id: "circle",
                lk: "measure.tool.circle",
                ak: "measure.aria.circleTool",
                svg: _SVG_CIRCLE,
            },
            {
                id: "polygon",
                lk: "measure.tool.polygon",
                ak: "measure.aria.polygonTool",
                svg: _SVG_POLYGON,
            },
        ],
    },
    {
        tools: [
            {
                id: "annotation-tooltip",
                lk: "measure.tool.annotationTooltip",
                ak: "measure.aria.annotationTooltipTool",
                svg: _SVG_ANNOT_TOOLTIP,
            },
        ],
    },
];

function _buildNavBtn(svg: string, dir: -1 | 1, label: string): HTMLElement {
    const btn = _el(
        "button",
        `gl-measure-menu__nav gl-measure-menu__nav--${dir < 0 ? "up" : "down"}`
    );
    btn.setAttribute("type", "button");
    btn.setAttribute("aria-label", label);
    btn.appendChild(_makeIcon(svg));
    btn.addEventListener("click", () => _scrollEl?.scrollBy({ top: dir * 80, behavior: "smooth" }));
    return btn;
}

function _updateNavVisibility(): void {
    if (!_scrollEl || !_navUp || !_navDown) return;
    const { scrollTop, scrollHeight, clientHeight } = _scrollEl;
    const hasOverflow = scrollHeight > clientHeight + 2;
    _navUp.classList.toggle("gl-is-visible", hasOverflow && scrollTop > 2);
    _navDown.classList.toggle(
        "gl-is-visible",
        hasOverflow && scrollTop + clientHeight < scrollHeight - 2
    );
}

function _buildDOM(map: MeasureMap, cfg: MeasureConfig): void {
    const container: HTMLElement = map.getContainer();

    _root = _el("div", "gl-measure-root");
    _root.style.setProperty(
        "--gl-measure-max-h",
        `${Math.max(200, container.clientHeight - 80)}px`
    );
    _applyPosition(cfg.menuPosition);

    _tooltipEl = document.createElement("div");
    // `gl-tooltip` carries the shared presentation
    // (host-runtime/src/css/tooltip.lazy.css); `gl-measure-tooltip` stays for
    // targeting and overrides.
    _tooltipEl.className = "gl-tooltip gl-measure-tooltip";
    _tooltipEl.setAttribute("aria-hidden", "true");
    _root.appendChild(_tooltipEl);

    // Role, name and keyboard come from `wireFloatingPanel`, below: a toolbar.
    _menuEl = _el("div", "gl-measure-menu gl-measure-menu--hidden");

    // Drag handle — outside scroll area, always visible. `wireFloatingPanel` makes it a named,
    // focusable control the arrows move the menu with: it was hidden from assistive technology
    // as a mouse-only affordance, which left the keyboard no way to move the menu at all.
    const handle = _el("div", "gl-measure-menu__handle");
    const grip = _el("span", "gl-measure-menu__grip");
    grip.appendChild(_makeIcon(_SVG_GRIP));
    handle.appendChild(grip);
    _menuEl.appendChild(handle);

    // Nav up
    _navUp = _buildNavBtn(_SVG_CHEVRON_UP, -1, _getLabel("measure.aria.scrollUp"));
    _menuEl.appendChild(_navUp);

    // Scrollable content area
    _scrollEl = _el("div", "gl-measure-menu__scroll");

    const activeGroups = _GROUPS
        .map((g) => g.tools.filter((t) => cfg.enabledTools.includes(t.id)))
        .filter((tools) => tools.length > 0);

    for (const [i, group] of activeGroups.entries()) {
        if (i > 0) _scrollEl.appendChild(_el("div", "gl-measure-menu__sep"));
        for (const tool of group) {
            _scrollEl.appendChild(_buildToolBtn(tool));
        }
    }

    _scrollEl.appendChild(_el("div", "gl-measure-menu__sep"));
    _distUnitBtn = _buildUnitBtn("dist");
    _areaUnitBtn = _buildUnitBtn("area");
    _scrollEl.appendChild(_distUnitBtn);
    _scrollEl.appendChild(_areaUnitBtn);

    _scrollEl.appendChild(_el("div", "gl-measure-menu__sep"));
    _scrollEl.appendChild(
        _buildActionBtn(_SVG_CLEAR, "measure.btn.clear", "measure.aria.clearBtn", "clear", () =>
            _onClearAll?.()
        )
    );
    _scrollEl.appendChild(
        _buildActionBtn(_SVG_EXPORT, "measure.btn.export", "measure.aria.exportBtn", "export", () =>
            _onExport?.()
        )
    );

    _menuEl.appendChild(_scrollEl);

    // Nav down
    _navDown = _buildNavBtn(_SVG_CHEVRON_DOWN, 1, _getLabel("measure.aria.scrollDown"));
    _menuEl.appendChild(_navDown);

    _root.appendChild(_menuEl);

    // Recap box, hosted under the menu — `.gl-measure-root` is a column flex container,
    // so appending after the menu places it exactly where the CDC puts it ("sous ce menu").
    initRecapBox(_root);
    setRecapMenuOpen(_isOpen);

    container.appendChild(_root);

    _scrollEl.addEventListener("scroll", _updateNavVisibility, { passive: true });
    if (typeof ResizeObserver !== "undefined") {
        _resizeObserver = new ResizeObserver(_updateNavVisibility);
        _resizeObserver.observe(_scrollEl);
    }

    _keys = wireFloatingPanel(_menuEl, {
        label: _getLabel("measure.menu.title"),
        onEscape: _close,
        // The scroll arrows are a pointer affordance: walking the tools scrolls the focused one
        // into view, so they stay out of the tab order.
        isTool: (b) => !b.classList.contains("gl-measure-menu__nav"),
        handle: {
            element: handle,
            label: _getLabel("measure.aria.dragMenu"),
            container,
            getRoot: () => _root,
            varPrefix: "measure",
        },
    });
    _navUp.tabIndex = -1;
    _navDown.tabIndex = -1;
    wireDrag(handle, container, () => _root, "measure");
    wireTouchDrag(handle, container, () => _root, "measure");
    wireTooltips(
        () => _root,
        () => _tooltipEl
    );

    _submenuOpenListener = (e: Event) => {
        const ce = e as CustomEvent<{ id: string }>;
        if (ce.detail?.id !== "measure" && _isOpen) _close();
    };
    document.addEventListener("geoleaf:submenu:open", _submenuOpenListener);
}

function _buildToolBtn(tool: ToolDef): HTMLButtonElement {
    const btn = _el("button", "gl-measure-tool-btn");
    btn.type = "button";
    btn.dataset.tool = tool.id;
    btn.dataset.tooltip = _getLabel(tool.lk);
    btn.setAttribute("aria-label", _getLabel(tool.ak));
    btn.setAttribute("aria-pressed", "false");
    btn.appendChild(_makeIcon(tool.svg));
    // `detail === 0`: a click the keyboard or an assistive technology made, not a pointer.
    btn.addEventListener("click", (e) =>
        _handleToolClick(tool.id, e.detail === 0 ? btn : undefined)
    );
    return btn;
}

function _buildUnitBtn(type: UnitButtonType): HTMLButtonElement {
    const btn = _el("button", "gl-measure-unit-btn");
    btn.type = "button";
    btn.dataset.unitType = type;
    _syncUnitBtn(btn, type);
    btn.addEventListener("click", type === "dist" ? _cycleDistUnit : _cycleAreaUnit);
    return btn;
}

function _buildActionBtn(
    svg: string,
    lk: string,
    ak: string,
    action: string,
    handler: () => void
): HTMLButtonElement {
    const btn = _el("button", "gl-measure-action-btn");
    btn.type = "button";
    btn.dataset.action = action;
    btn.dataset.tooltip = _getLabel(lk);
    btn.setAttribute("aria-label", _getLabel(ak));
    btn.appendChild(_makeIcon(svg));
    btn.addEventListener("click", handler);
    return btn;
}

// ---------------------------------------------------------------------------
// Position
// ---------------------------------------------------------------------------

/** Pixel offset of the `"top-left"` preset from the map's top-left corner. */
const _TOP_LEFT_OFFSET = { top: 10, left: 10 };

function _applyPosition(pos: MeasureConfig["menuPosition"]): void {
    if (!_root) return;
    // The only string the contract allows is "top-left", and config.ts has already
    // rejected anything else — so this is the named preset, not a catch-all fallback.
    const { top, left } = typeof pos === "object" ? pos : _TOP_LEFT_OFFSET;
    _root.style.setProperty("--gl-measure-top", `${top}px`);
    _root.style.setProperty("--gl-measure-left", `${left}px`);
}

// ---------------------------------------------------------------------------
// Open / close
// ---------------------------------------------------------------------------

function _open(): void {
    _isOpen = true;
    _menuEl?.classList.remove("gl-measure-menu--hidden");
    setRecapMenuOpen(true);
    _onToggle?.(true);
    document.dispatchEvent(
        new CustomEvent("geoleaf:submenu:open", { detail: { id: "measure" }, bubbles: false })
    );
    // The focus goes in, on the current tool — it stayed on the map toolbar before.
    _keys?.open(_opener);
}

function _close(): void {
    _isOpen = false;
    _menuEl?.classList.add("gl-measure-menu--hidden");
    // …and back to what opened the menu, if it was inside (Escape).
    _keys?.close();
    // Hide the box with the menu, but keep its rows: a measurement may still be running.
    setRecapMenuOpen(false);
    _onToggle?.(false);
    if (_activeTool !== null) {
        _activeTool = null;
        _syncActiveButton();
        _onToolSelect?.(null);
    }
}

// ---------------------------------------------------------------------------
// Tool handling
// ---------------------------------------------------------------------------

function _handleToolClick(id: MeasureType, keyboardOpener?: HTMLElement): void {
    // Clicking the armed tool disarms it; `selectTool` is the shared arming path, so a
    // click and `startMeasure()` can no longer diverge.
    selectTool(_activeTool === id ? null : id, keyboardOpener);
}

function _syncActiveButton(): void {
    if (!_menuEl) return;
    for (const btn of _menuEl.querySelectorAll<HTMLButtonElement>("button[data-tool]")) {
        const active = btn.dataset.tool === _activeTool;
        btn.classList.toggle("gl-measure-tool-btn--active", active);
        btn.setAttribute("aria-pressed", String(active));
    }
}
