/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Keyboard pointer — designates the centre of the map with the keyboard.
 *
 * The map moves under a fixed crosshair: arrows pan (Shift for large steps), `+` and `-` zoom,
 * the panel's main button takes the centre, Escape cancels. The centre is said through the
 * shared polite region once a move ends. The same panel takes typed coordinates or an address,
 * which move the centre there — validation stays one gesture, whatever brought the centre.
 *
 * While it runs, the map is in exclusive mode (layer clicks and hover popups stand aside), and
 * a click on the map designates the clicked point: the pointer user is not locked out.
 *
 * One pointer at a time: starting one cancels the previous.
 */

import type { IMapAdapter } from "../../../contracts/map-adapter.contract.js";
import type { GeoLeafLatLng } from "../../../contracts/map-adapter.types.js";
import { announce } from "../../../kernel/shared/index.js";
import { handleFocusTrap } from "../../../utils/controls/focus-trap.js";
import { getLabel } from "../../../utils/i18n/i18n.js";
import { addressSearchAvailable, searchAddress, type AddressMatch } from "../address-search.js";
import { getMapAccessConfig } from "../config.js";
import { parseCoordinates } from "../coordinate-parser.js";
import { buildPointerPanel, renderMatches, type PointerPanel } from "./pointer-panel.js";

/** Large step = this many small steps, with Shift. */
const LARGE_STEP_FACTOR = 4;

/** What a run of the pointer does with each gesture. */
interface PointerRunOptions {
    readonly prompt: string;
    /** A run of points (undo and finish) rather than a single one. */
    readonly session: boolean;
    readonly returnFocusTo: HTMLElement | null;
    /** The centre was validated, or the map clicked. */
    onPick(lngLat: GeoLeafLatLng): void;
    /** Backspace or the undo button; returns `false` when there was nothing to undo. */
    onUndo?(): boolean;
    /** The finish button. */
    onFinish?(): void;
    /** Escape or the cancel button. */
    onCancel(): void;
}

/** A running pointer. */
export interface PointerRun {
    /** Removes the pointer and gives the focus back. Idempotent. */
    close(): void;
    /** Rewrites the session's point count. */
    setCount(text: string): void;
}

let _active: { run: PointerRun; cancel: () => void } | null = null;

/** `lat, lng — zoom z`, with a fixed number of decimals: what is said is what can be typed back. */
function _positionText(adapter: IMapAdapter): string {
    const c = adapter.getCenter();
    return getLabel(
        "map_access.pointer.position",
        c.lat.toFixed(5),
        c.lng.toFixed(5),
        adapter.getZoom().toFixed(1)
    );
}

/** Pans by pixels, through the adapter's `panBy` or, without it, by projecting the centre. */
function _pan(adapter: IMapAdapter, dx: number, dy: number): void {
    if (adapter.panBy) {
        adapter.panBy(dx, dy);
        return;
    }
    const p = adapter.latLngToPoint(adapter.getCenter());
    adapter.panTo(adapter.pointToLatLng({ x: p.x + dx, y: p.y + dy }));
}

/** The map keys, outside a text field. Returns `true` when the key was the pointer's. */
function _mapKey(adapter: IMapAdapter, e: KeyboardEvent, opts: PointerRunOptions): boolean {
    const step = getMapAccessConfig().panStepPx * (e.shiftKey ? LARGE_STEP_FACTOR : 1);
    switch (e.key) {
        case "ArrowUp":
            _pan(adapter, 0, -step);
            return true;
        case "ArrowDown":
            _pan(adapter, 0, step);
            return true;
        case "ArrowLeft":
            _pan(adapter, -step, 0);
            return true;
        case "ArrowRight":
            _pan(adapter, step, 0);
            return true;
        case "+":
        case "=":
            adapter.setZoom(adapter.getZoom() + 1);
            return true;
        case "-":
            adapter.setZoom(adapter.getZoom() - 1);
            return true;
        case "Backspace":
            if (!opts.session) return false;
            _undo(opts);
            return true;
        default:
            return false;
    }
}

/** Undoes the last point and says so — or says there was none. */
function _undo(opts: PointerRunOptions): void {
    const undone = opts.onUndo?.() ?? false;
    const key = undone ? "map_access.pointer.undone" : "map_access.pointer.nothing_to_undo";
    announce(getLabel(key), { key: "map-access:pointer" });
}

/** Centres the map on a found position and hands the focus to validation. */
function _goTo(adapter: IMapAdapter, panel: PointerPanel, lngLat: GeoLeafLatLng): void {
    adapter.panTo(lngLat);
    panel.matches.replaceChildren();
    panel.searchStatus.textContent = "";
    panel.validate.focus();
}

/** Says something under the field, and through the polite region. */
function _searchSay(panel: PointerPanel, key: string, ...args: string[]): void {
    const text = getLabel(key, ...args);
    panel.searchStatus.textContent = text;
    announce(text, { key: "map-access:pointer-search" });
}

/** Coordinates first, then an address when a search exists — no quota spent on a pair. */
async function _submit(adapter: IMapAdapter, panel: PointerPanel, token: { n: number }) {
    const text = panel.input.value;
    const parsed = parseCoordinates(text);
    if (parsed.ok) return _goTo(adapter, panel, parsed.lngLat);
    if (parsed.reason === "out-of-range")
        return _searchSay(panel, "map_access.pointer.search.out_of_range");
    if (!addressSearchAvailable())
        return _searchSay(panel, "map_access.pointer.search.no_geocoding");
    const mine = ++token.n;
    let found: readonly AddressMatch[];
    try {
        found = await searchAddress(text);
    } catch {
        if (mine === token.n) _searchSay(panel, "map_access.pointer.search.failed");
        return;
    }
    if (mine !== token.n) return; // A later search owns the field.
    if (found.length === 0) return _searchSay(panel, "map_access.pointer.search.not_found");
    renderMatches(panel.matches, found, (m) => _goTo(adapter, panel, { lng: m.lng, lat: m.lat }));
    _searchSay(panel, "map_access.pointer.search.results", String(found.length));
}

/** Wires the panel's buttons and form. */
function _wireControls(adapter: IMapAdapter, panel: PointerPanel, opts: PointerRunOptions): void {
    const token = { n: 0 };
    panel.form.addEventListener("submit", (e) => {
        e.preventDefault();
        void _submit(adapter, panel, token);
    });
    const step = () => getMapAccessConfig().panStepPx;
    for (const b of panel.panButtons) {
        b.addEventListener("click", () =>
            _pan(adapter, Number(b.dataset["dx"]) * step(), Number(b.dataset["dy"]) * step())
        );
    }
    panel.validate.addEventListener("click", () => opts.onPick(adapter.getCenter()));
    panel.undo?.addEventListener("click", () => _undo(opts));
    panel.finish?.addEventListener("click", () => opts.onFinish?.());
    panel.cancel.addEventListener("click", () => opts.onCancel());
}

/** Handles the keys on the panel: trap, Escape, then the map keys outside the text field. */
function _onKeydown(adapter: IMapAdapter, panel: PointerPanel, opts: PointerRunOptions) {
    return (e: KeyboardEvent): void => {
        if (e.key === "Tab") return handleFocusTrap(panel.root, e);
        if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            opts.onCancel();
            return;
        }
        if (e.target === panel.input || e.ctrlKey || e.metaKey || e.altKey) return;
        if (_mapKey(adapter, e, opts)) {
            e.preventDefault();
            e.stopPropagation();
        }
    };
}

/**
 * Starts the pointer over the map. A pointer already running is cancelled first.
 *
 * @param adapter - The map adapter.
 * @param opts - What each gesture does.
 * @returns The running pointer; the caller closes it when its promise or session settles.
 */
export function runPointer(adapter: IMapAdapter, opts: PointerRunOptions): PointerRun {
    _active?.cancel();
    const panel = buildPointerPanel(opts.prompt, opts.session);
    const container = adapter.getContainer();
    container.append(panel.crosshair, panel.root);

    const onMoveEnd = (): void => {
        const text = _positionText(adapter);
        panel.position.textContent = text;
        announce(text, { key: "map-access:position" });
    };
    const onClick = (e: unknown): void => {
        const ll = (e as { latlng?: GeoLeafLatLng } | null)?.latlng;
        if (ll && Number.isFinite(ll.lat) && Number.isFinite(ll.lng)) opts.onPick(ll);
    };
    const onKeydown = _onKeydown(adapter, panel, opts);

    _wireControls(adapter, panel, opts);
    panel.root.addEventListener("keydown", onKeydown);
    adapter.on("moveend", onMoveEnd);
    adapter.on("click", onClick);
    adapter.enterExclusiveMode?.("crosshair");
    panel.position.textContent = _positionText(adapter);

    let closed = false;
    const run: PointerRun = {
        close() {
            if (closed) return;
            closed = true;
            adapter.off("moveend", onMoveEnd);
            adapter.off("click", onClick);
            adapter.exitExclusiveMode?.();
            panel.root.remove();
            panel.crosshair.remove();
            if (_active?.run === run) _active = null;
            if (opts.returnFocusTo?.isConnected) opts.returnFocusTo.focus();
        },
        setCount(text: string) {
            if (panel.count) panel.count.textContent = text;
        },
    };
    _active = { run, cancel: () => opts.onCancel() };
    panel.validate.focus();
    return run;
}
