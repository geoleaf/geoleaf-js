/*!
 * GeoLeaf Core (feature-info capability) — Tooltip surface (hover)
 * © 2026 Mattieu Pottier — MIT License
 *
 * Manages a single lightweight tooltip `<div>` positioned at pixel coordinates
 * within the native map container. Tracks the highest-zIndex layer to ensure
 * only the topmost layer's tooltip is shown when layers overlap.
 *
 * WCAG 1.4.13: Escape dismisses it until the next hover begins; the pointer can move onto it
 * (a `leave` hides it after a short delay, cancelled while the pointer is on the tooltip).
 * https://geoleaf.dev
 */
import { buildTooltipText } from "../render/popup-content.js";
import { resolveTitleIcon, svgUseIcon } from "../render/dom.js";
import { hasFields, resolveSurfaceFields } from "../convert.js";

interface NativeMapLike {
    getContainer?: () => HTMLElement;
}

interface AdapterLike {
    getNativeMap?: () => NativeMapLike | null;
}

interface GeoLeafHost {
    GeoLeaf?: { Core?: { getMap?: () => AdapterLike | null | undefined } };
}

/**
 * Reads the active map adapter via `GeoLeaf.Core.getMap()` — NOT the
 * unrelated `GeoLeaf.getMap()` (a different, no-fallback registry). This is
 * the canonical accessor used throughout core and every other plugin.
 */
function getContainer(): HTMLElement | null {
    const g = globalThis as unknown as GeoLeafHost;
    const nativeMap = g.GeoLeaf?.Core?.getMap?.()?.getNativeMap?.();
    return nativeMap?.getContainer?.() ?? null;
}

let _el: HTMLDivElement | null = null;
let _activeZIndex = -Infinity;
/** Escape dismissed the tooltip: it stays hidden until a `leave` ends this hover. */
let _dismissed = false;
let _hideTimer: ReturnType<typeof setTimeout> | null = null;

/** How long the tooltip outlives a `leave`: enough for the pointer to reach it. */
const HIDE_DELAY_MS = 300;

function _clearHideTimer(): void {
    if (_hideTimer !== null) clearTimeout(_hideTimer);
    _hideTimer = null;
}

/** Escape, wherever the focus is: captured, so a surface that stops the key keeps no tooltip. */
function _onEscape(e: KeyboardEvent): void {
    if (e.key !== "Escape" || !_el || _el.style.display === "none") return;
    _dismissed = true;
    clearTooltip();
}

function _getOrCreateEl(): HTMLDivElement | null {
    if (_el) return _el;
    const container = getContainer();
    if (!container) return null;
    const div = document.createElement("div");
    div.className = "gl-fi-tooltip";
    div.setAttribute("aria-live", "polite");
    div.style.display = "none";
    // The pointer on the tooltip keeps it; leaving it hides it.
    div.addEventListener("mouseenter", _clearHideTimer);
    div.addEventListener("mouseleave", () => clearTooltip());
    document.addEventListener("keydown", _onEscape, true);
    container.appendChild(div);
    _el = div;
    return _el;
}

/**
 * Shows the tooltip at pixel `point` (mode `"safe"`). `text` is the already-escaped
 * pipe-joined tooltip string. When `iconSymbolId` is set (the feature's category
 * glyph for this surface), it is prefixed as a DOM `<svg><use>` (via
 * `createElementNS`) before the escaped text span; without it the content is the
 * exact escaped-string `innerHTML` of the original (byte-identical).
 */
function showTooltip(
    text: string,
    iconSymbolId: string | null,
    point: { x: number; y: number },
    zIndex: number
): void {
    if (!text && !iconSymbolId) {
        hideTooltip(zIndex);
        return;
    }
    // Only the topmost layer wins when multiple layers are hovered simultaneously.
    if (zIndex < _activeZIndex || _dismissed) return;
    _clearHideTimer();
    _activeZIndex = zIndex;

    const el = _getOrCreateEl();
    if (!el) return;

    if (iconSymbolId) {
        // DOM path — prefix the category glyph, then the escaped text span.
        el.replaceChildren();
        el.appendChild(svgUseIcon(iconSymbolId));
        if (text) {
            const span = document.createElement("span");
            // SAFE: `text` is escaped by buildTooltipText (mode "safe").
            span.innerHTML = text;
            el.appendChild(span);
        }
    } else {
        // SAFE text path — escaped string via innerHTML, byte-identical output.
        el.innerHTML = text;
    }

    el.style.top = `${point.y}px`;
    el.style.display = "";
    el.style.left = `${_clampedCentre(el, point.x)}px`;
}

/** Room kept between the tooltip and the map's edge, in pixels. */
const EDGE_MARGIN_PX = 4;

/**
 * The tooltip's horizontal centre, moved in so its box stays inside the map's container.
 *
 * 🛑 It is centred on the pointer (`translate(-50%)`): near an edge, half of it ran off the
 * screen — "ur Nord" for "Secteur Nord" at a phone's left edge. Measured once shown, since the
 * width depends on the text; nothing to do when the container or the box has no width yet.
 *
 * @param el - The tooltip, displayed.
 * @param x - The pointer's x, in the container's pixels.
 * @returns The x to place the tooltip's centre at.
 */
function _clampedCentre(el: HTMLElement, x: number): number {
    const width = el.parentElement?.clientWidth ?? 0;
    const half = el.getBoundingClientRect().width / 2;
    if (!(width > 0) || !(half > 0)) return x;
    const min = half + EDGE_MARGIN_PX;
    const max = width - half - EDGE_MARGIN_PX;
    if (min > max) return width / 2;
    return Math.min(Math.max(x, min), max);
}

/** Hides the tooltip at once. Only acts when `zIndex` matches the currently active layer. */
function hideTooltip(zIndex: number): void {
    if (zIndex < _activeZIndex) return;
    _clearHideTimer();
    _activeZIndex = -Infinity;
    if (_el) _el.style.display = "none";
}

/** Hides after {@link HIDE_DELAY_MS}, unless the pointer reaches the tooltip meanwhile. */
function _hideSoon(zIndex: number): void {
    if (zIndex < _activeZIndex) return;
    _clearHideTimer();
    _hideTimer = setTimeout(() => hideTooltip(zIndex), HIDE_DELAY_MS);
}

/** Handles a `geoleaf:feature:hover` event and updates the tooltip surface. */
export function handleHover(detail: {
    layerId: string;
    properties: Record<string, unknown>;
    point: { x: number; y: number };
    zIndex: number;
    phase: "move" | "leave";
}): void {
    if (detail.phase === "leave") {
        _dismissed = false;
        _hideSoon(detail.zIndex);
        return;
    }

    // ⚠️ The former fallback showed the FIRST property of an undeclared layer —
    // a third spelling of the same implicit rule the popup and the side panel each
    // spelled differently. A layer that declares no tooltip now shows none.
    const fields = resolveSurfaceFields(detail.layerId, "tooltip");
    if (!hasFields(fields) || fields.length === 0) return;

    const text = buildTooltipText(fields, detail.properties);
    const icon = resolveTitleIcon(detail.layerId, detail.properties, "tooltip");
    showTooltip(text, icon, detail.point, detail.zIndex);
}

/**
 * Hides the tooltip whatever layer shows it. For a capability turned off while a tooltip is on
 * screen: the `leave` that would have hidden it is no longer handled.
 */
export function clearTooltip(): void {
    _clearHideTimer();
    _activeZIndex = -Infinity;
    if (_el) _el.style.display = "none";
}

/** Removes the tooltip element from the DOM. Called on plugin destroy / reset. */
export function destroyTooltip(): void {
    _clearHideTimer();
    _dismissed = false;
    document.removeEventListener("keydown", _onEscape, true);
    if (_el) {
        _el.remove();
        _el = null;
    }
    _activeZIndex = -Infinity;
}
