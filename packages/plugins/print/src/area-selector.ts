/*!
 * @geoleaf-plugins/print — The area, chosen on the map
 *
 * A rectangle drawn over the map container, then adjusted by its corners or moved by its inside.
 * It is told at each release: the preview follows, and nothing has to be confirmed.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

import type { EmpriseBbox } from "./types.js";
import { _getNativeMap } from "./internal.js";
import { buildEmpriseResult, type EmpriseResult } from "./emprise-result.js";

const MIN_PX = 8;

export type { EmpriseResult };

interface AreaSelector {
    activate(): void;
    deactivate(): void;
    /** Deactivates the selector and removes its overlay from the map container, for good. */
    destroy(): void;
}

type Phase = "idle" | "drawing" | "drawn";
interface PxRect {
    x: number;
    y: number;
    w: number;
    h: number;
}

/**
 * Creates the selector over `container`, hidden until it is activated.
 *
 * @param container - The map's element (`nativeMap.getContainer()`).
 * @param onArea - Called each time a rectangle is drawn, adjusted or moved.
 */
export function createAreaSelector(
    container: HTMLElement,
    onArea: (result: EmpriseResult) => void
): AreaSelector {
    // --- State ---
    let phase: Phase = "idle";
    let pxRect: PxRect = { x: 0, y: 0, w: 0, h: 0 };
    let startX = 0,
        startY = 0;
    let activeHandle: string | null = null;
    let isMoving = false;
    let moveOrigin: PxRect | null = null;
    let moveAnchorX = 0,
        moveAnchorY = 0;

    // --- DOM ---
    const overlay = _mkEl<HTMLDivElement>("div", "gl-emprise-overlay", container);
    // Structural styles inline — works even if CSS injection is delayed or absent.
    Object.assign(overlay.style, {
        position: "absolute",
        top: "0",
        right: "0",
        bottom: "0",
        left: "0",
        zIndex: "500",
        pointerEvents: "auto",
        userSelect: "none",
        display: "none", // shown by activate()
    });

    const rectEl = _mkEl<HTMLDivElement>("div", "gl-emprise-rect", overlay);
    const handles = {
        tl: _mkEl<HTMLDivElement>("div", "gl-emprise-handle gl-emprise-handle--tl", overlay),
        tr: _mkEl<HTMLDivElement>("div", "gl-emprise-handle gl-emprise-handle--tr", overlay),
        bl: _mkEl<HTMLDivElement>("div", "gl-emprise-handle gl-emprise-handle--bl", overlay),
        br: _mkEl<HTMLDivElement>("div", "gl-emprise-handle gl-emprise-handle--br", overlay),
    };
    // Hidden initially
    rectEl.style.display = "none";
    _setHandleDisplay("none");

    // --- Helpers ---
    function _disableDrag() {
        _getNativeMap()?.dragPan?.disable?.();
    }
    function _enableDrag() {
        _getNativeMap()?.dragPan?.enable?.();
    }
    function _cr() {
        return container.getBoundingClientRect();
    }
    function _clamp(v: number, lo: number, hi: number) {
        return Math.max(lo, Math.min(hi, v));
    }

    function _toLocal(cx: number, cy: number): { x: number; y: number } {
        const r = _cr();
        return { x: cx - r.left, y: cy - r.top };
    }

    function _setHandleDisplay(d: string) {
        for (const h of Object.values(handles)) h.style.display = d;
    }

    function _applyRect(r: PxRect) {
        const cr = _cr();
        const x = _clamp(r.x, 0, cr.width);
        const y = _clamp(r.y, 0, cr.height);
        const w = _clamp(r.w, 0, cr.width - x);
        const h = _clamp(r.h, 0, cr.height - y);
        pxRect = { x, y, w, h };

        Object.assign(rectEl.style, {
            left: x + "px",
            top: y + "px",
            width: w + "px",
            height: h + "px",
        });

        const pos: Record<string, [number, number]> = {
            tl: [x, y],
            tr: [x + w, y],
            bl: [x, y + h],
            br: [x + w, y + h],
        };
        for (const [id, [hx, hy]] of Object.entries(pos)) {
            Object.assign(handles[id as keyof typeof handles].style, {
                left: hx + "px",
                top: hy + "px",
            });
        }
    }

    // --- Telling ---
    function _tell() {
        const nm = _getNativeMap();
        if (!nm) return;

        const { x, y, w, h } = pxRect;
        const tl = nm.unproject([x, y]);
        const br = nm.unproject([x + w, y + h]);
        const bbox: EmpriseBbox = {
            minLng: Math.min(tl.lng, br.lng),
            maxLng: Math.max(tl.lng, br.lng),
            minLat: Math.min(tl.lat, br.lat),
            maxLat: Math.max(tl.lat, br.lat),
        };
        // The middle of the drawn rectangle, as the screen shows it (a pitched map is not linear).
        const mid = nm.unproject([x + w / 2, y + h / 2]);
        onArea(buildEmpriseResult(nm, bbox, w, h, { lng: mid.lng, lat: mid.lat }));
    }

    // --- Phase: draw ---
    function _beginDraw(cx: number, cy: number) {
        const p = _toLocal(cx, cy);
        startX = p.x;
        startY = p.y;
        phase = "drawing";
        _disableDrag();
        overlay.style.cursor = "crosshair";
        rectEl.style.display = "block";
        _setHandleDisplay("none");
        _applyRect({ x: startX, y: startY, w: 0, h: 0 });
    }

    function _progressDraw(cx: number, cy: number) {
        const p = _toLocal(cx, cy);
        _applyRect({
            x: Math.min(p.x, startX),
            y: Math.min(p.y, startY),
            w: Math.abs(p.x - startX),
            h: Math.abs(p.y - startY),
        });
    }

    function _endDraw() {
        if (pxRect.w < MIN_PX || pxRect.h < MIN_PX) {
            _reset();
            return;
        }
        phase = "drawn";
        overlay.style.cursor = "default";
        _setHandleDisplay("block");
        _tell();
    }

    function _reset() {
        phase = "idle";
        rectEl.style.display = "none";
        _setHandleDisplay("none");
        overlay.style.cursor = "crosshair";
        _enableDrag();
    }

    // --- Pointer-agnostic primitives -------------------------------------------------
    // Extracted from the three mouse handlers so the touch path feeds them
    // instead of copying their bodies — the resize block alone runs some
    // twenty lines, and `jscpd` (3% threshold) would see it go by. They take
    // raw `clientX/Y`, like `_beginDraw`/`_progressDraw` just above: the file's idiom.

    /** What a press triggers, deciding nothing about `preventDefault`. */
    type PressKind = "handle" | "move" | "draw";

    function _pressAt(t: HTMLElement, cx: number, cy: number): PressKind {
        if (phase === "drawn") {
            for (const [id, h] of Object.entries(handles)) {
                if (h === t || h.contains(t)) {
                    activeHandle = id;
                    return "handle";
                }
            }
            if (t === rectEl || rectEl.contains(t)) {
                isMoving = true;
                moveOrigin = { ...pxRect };
                moveAnchorX = cx;
                moveAnchorY = cy;
                return "move";
            }
            // Press outside the drawn rectangle → we start a new draw.
        }
        _beginDraw(cx, cy);
        return "draw";
    }

    function _dragTo(cx: number, cy: number) {
        if (phase === "drawing") {
            _progressDraw(cx, cy);
            return;
        }

        if (activeHandle) {
            const p = _toLocal(cx, cy);
            let { x, y, w, h } = pxRect;
            if (activeHandle === "tl") {
                w += x - p.x;
                h += y - p.y;
                x = p.x;
                y = p.y;
            } else if (activeHandle === "tr") {
                w = p.x - x;
                h += y - p.y;
                y = p.y;
            } else if (activeHandle === "bl") {
                w += x - p.x;
                x = p.x;
                h = p.y - y;
            } else {
                w = p.x - x;
                h = p.y - y;
            }
            if (w > MIN_PX && h > MIN_PX) _applyRect({ x, y, w, h });
            return;
        }

        if (isMoving && moveOrigin) {
            const dx = cx - moveAnchorX,
                dy = cy - moveAnchorY;
            _applyRect({
                x: moveOrigin.x + dx,
                y: moveOrigin.y + dy,
                w: moveOrigin.w,
                h: moveOrigin.h,
            });
        }
    }

    function _release() {
        const isAdjusted = activeHandle !== null || isMoving;
        if (phase === "drawing") _endDraw();
        if (isAdjusted) _tell();
        activeHandle = null;
        isMoving = false;
        moveOrigin = null;
    }

    // --- Mouse events ---
    function _onMouseDown(e: MouseEvent) {
        if (e.button !== 0) return;
        const kind = _pressAt(e.target as HTMLElement, e.clientX, e.clientY);
        if (kind === "handle" || kind === "move") e.preventDefault();
    }

    function _onMouseMove(e: MouseEvent) {
        _dragTo(e.clientX, e.clientY);
    }

    function _onMouseUp() {
        _release();
    }

    // --- Touch ---
    //
    // ⚠️ Single-finger guard kept: a second finger means pinch, and swallowing
    // it here would break the map's zoom to draw a rectangle.
    function _onTouchStart(e: TouchEvent) {
        if (e.touches.length !== 1) return;
        const t = e.touches[0];
        if (!t) return;
        const kind = _pressAt(e.target as HTMLElement, t.clientX, t.clientY);
        if (kind === "handle" || kind === "move") e.preventDefault();
    }
    function _onTouchMove(e: TouchEvent) {
        if (e.touches.length !== 1) return;
        // Unconditional, and deliberately before the state test: it is what
        // keeps the browser from scrolling during the gesture, whatever the phase.
        e.preventDefault();
        const t = e.touches[0];
        if (!t) return;
        _dragTo(t.clientX, t.clientY);
    }
    function _onTouchEnd() {
        _release();
    }

    // --- Public interface ---
    function activate() {
        phase = "idle";
        rectEl.style.display = "none";
        _setHandleDisplay("none");

        overlay.style.display = "block";
        overlay.style.cursor = "crosshair";
        overlay.addEventListener("mousedown", _onMouseDown);
        document.addEventListener("mousemove", _onMouseMove);
        document.addEventListener("mouseup", _onMouseUp);
        // ⚠️ `{ passive: false }` on `touchstart`, and it is NOT a default
        // being restored: `touchstart` is only passive by default on `window`
        // / `document` / `document.body`. Here the listener is on `overlay`,
        // so `{ passive: true }` was a CHOICE — one that made the handle/move
        // branches' `preventDefault()` inoperative, with a Chrome warning on top.
        overlay.addEventListener("touchstart", _onTouchStart, { passive: false });
        overlay.addEventListener("touchmove", _onTouchMove, { passive: false });
        overlay.addEventListener("touchend", _onTouchEnd);
        // A claimed-away gesture (scroll takeover, OS interruption) never
        // emits `touchend`: without this, `activeHandle` and `isMoving` stayed
        // set indefinitely and the document `mousemove` kept resizing with no button down.
        overlay.addEventListener("touchcancel", _onTouchEnd);
        _disableDrag();
    }

    function deactivate() {
        phase = "idle";
        overlay.style.display = "none";
        overlay.removeEventListener("mousedown", _onMouseDown);
        document.removeEventListener("mousemove", _onMouseMove);
        document.removeEventListener("mouseup", _onMouseUp);
        overlay.removeEventListener("touchstart", _onTouchStart);
        overlay.removeEventListener("touchmove", _onTouchMove);
        overlay.removeEventListener("touchend", _onTouchEnd);
        overlay.removeEventListener("touchcancel", _onTouchEnd);
        _enableDrag();
    }

    function destroy() {
        deactivate();
        overlay.remove();
    }

    return { activate, deactivate, destroy };
}

// --- DOM factory helper ---
function _mkEl<T extends HTMLElement>(tag: string, cls: string, parent: HTMLElement): T {
    const el = document.createElement(tag) as T;
    el.className = cls;
    parent.appendChild(el);
    return el;
}
