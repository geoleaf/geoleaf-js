/*!
 * @geoleaf-plugins/print — The print panel
 *
 * The preview of the page and its settings: the area and its locked scale, the paper format, what
 * the page carries, its title and its description, and the export. The preview follows each of
 * them.
 *
 * Structure lives in `panel-dom.ts`, geometry in `page-args.ts`, the export in
 * `panel-export.ts`; `flow.ts` places the panel in the interface and chooses the area. This file
 * owns the state and the wiring between them.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

import { themeSubtitle } from "./default-title.js";
import type * as MaplibreGL from "maplibre-gl";
import { getGeoLeaf } from "@geoleaf/host-runtime";
import { OffscreenSession } from "./offscreen-render.js";
import { createComposedCanvas, prepareLegend } from "./layout-composer.js";
import type { PreparedLegend } from "./overlays/legend-inline.js";
import { getPrintConfig } from "./config.js";
import { _getNativeMap, canvasCeiling } from "./internal.js";
import { buildPanelDom, scaleLabel, showPreview } from "./panel-dom.js";
import { buildComposeArgs, type ComposeArgs } from "./page-args.js";
import { mapViewport, type MapViewport } from "./page-format.js";
import { downloadExport, runExport, showFailure, type ExportState } from "./panel-export.js";
import { formatScaleDenominator } from "./scale-format.js";
import type { EmpriseResult } from "./area-selector.js";
import type { EmpriseBbox, PrintFlowOptions } from "./types.js";

// ---------------------------------------------------------------------------
// Constants and types
// ---------------------------------------------------------------------------

const DEBOUNCE_MS = 150;

/** What the panel tells its flow. */
interface PanelHooks {
    /** A page was exported and downloaded, or `null` when none can be made. */
    onEnd(result: Blob | null): void;
    /** The user wants to choose the area on the map. */
    onChooseArea(): void;
    /** The extent the page shows, each time it is drawn. */
    onPage?(bbox: EmpriseBbox): void;
}

/** The panel, as its flow drives it. */
export interface PrintPanel {
    readonly element: HTMLElement;
    /** Shows another area of the map, at the scale it implies. */
    setArea(area: EmpriseResult): void;
    /** Releases the off-screen map and the listeners. Idempotent. */
    destroy(): void;
}

/** Everything the handlers of the panel read and mutate. */
interface PanelState extends ExportState {
    emprise: EmpriseResult;
    session: OffscreenSession | null;
    /** Debounces the format change, which re-renders the map off-screen. */
    debounceTimer: ReturnType<typeof setTimeout> | null;
    /**
     * Debounces everything that only RECOMPOSES — the four band toggles, the title and the
     * description — as opposed to the format change, which re-renders the map off-screen.
     *
     * ⚠️ A timer of its OWN, and that is not a detail: sharing `debounceTimer` would let a
     * checkbox click CANCEL a pending format change, so the preview would keep showing A4
     * while the selector reads A3.
     */
    composeTimer: ReturnType<typeof setTimeout> | null;
    /**
     * The map's legend, read once: the page keeps the one it was opened on. `null` until a page
     * asks for it, and again when it did not come, so that the next page tries once more.
     */
    legend: Promise<PreparedLegend> | null;
    onPage: PanelHooks["onPage"];
}

// ---------------------------------------------------------------------------
// Composition
// ---------------------------------------------------------------------------

/** The map's legend, when the page asks for it. */
async function _legend(state: PanelState): Promise<PreparedLegend | null> {
    if (!state.dom.legend.input.checked) return null;
    state.legend ??= prepareLegend();
    try {
        return await state.legend;
    } catch (err) {
        state.legend = null;
        throw err;
    }
}

/** Says that the page is being drawn, or that it no longer is. */
function _sayDrawing(state: PanelState, isDrawing: boolean): void {
    const key = "print.spinner.rendering";
    state.dom.drawing.textContent = isDrawing ? (getGeoLeaf()?.I18n?.getLabel?.(key) ?? key) : "";
}

/**
 * Holds the map drawn for the current format, or `null` while it is being drawn.
 *
 * The export buttons follow it: without a map there is no page to export, and a click then did
 * nothing and said nothing. They wait for the map and not for the preview: a page this browser
 * cannot read back has no preview, and is still exported by the render server.
 */
function _holdMap(state: PanelState, canvas: HTMLCanvasElement | null): void {
    state.mapCanvas = canvas;
    for (const { btn } of state.dom.exportButtons) btn.disabled = !canvas;
    _sayDrawing(state, !canvas);
}

/** What to compose for the current form state; `null` while nothing is captured. */
async function _composeArgs(state: PanelState): Promise<ComposeArgs | null> {
    if (!state.mapCanvas) return null;
    const legend = await _legend(state);
    // Read after the wait: a format chosen meanwhile has taken the map away.
    const { dom, config, emprise, mapCanvas } = state;
    if (!mapCanvas) return null;
    const maxCanvasPx = canvasCeiling(config);
    return buildComposeArgs({
        format: state.format,
        orientation: state.orientation,
        lockedScale: emprise.scaleDenominator,
        center: emprise.center,
        dpi: config.dpi,
        ...(maxCanvasPx && { maxCanvasPx }),
        capture: mapCanvas,
        title: dom.titleInput.value,
        subtitle: themeSubtitle(),
        description: dom.descArea.value,
        legend,
        includeScale: dom.scale.input.checked,
        includeNorthArrow: dom.north.input.checked,
        includeAnnotations: dom.annot?.input.checked ?? false,
    });
}

/** How the off-screen map is drawn for the current format; `null` when it is not registered. */
function _viewport(state: PanelState): MapViewport | null {
    const { config, emprise } = state;
    return mapViewport(
        state.format,
        state.orientation,
        emprise.scaleDenominator,
        emprise.center,
        config.dpi,
        canvasCeiling(config)
    );
}

/**
 * Signals that `previewImg.src` now carries an image.
 *
 * ⚠️ THIS EXISTS BECAUSE `geoleaf:print:render:end` DOES NOT MEAN THIS, and the gap is
 * where the whole cost lives. That one fires from `OffscreenSession.resize()`'s `finally`
 * — when the off-screen MapLibre goes idle — while `_copyCanvas`, `createComposedCanvas`
 * and `toDataURL` are still ahead: about 17 Mpx of SYNCHRONOUS work in A3@300dpi.
 * Anything that waits on `render:end` therefore resumes squarely INSIDE the heaviest
 * block, on a main thread that returns no event ack.
 *
 * Measured on the public repo's nightly cron (run 34327527370): an `uncheck()` that
 * followed a `render:end` wait blocked at `performing click action` for the full 30 s
 * `actionTimeout`, three attempts in a row.
 *
 * `render:start` / `render:end` keep their own meaning — the off-screen map — and keep
 * driving the spinner.
 */
function _emitPreviewReady(): void {
    document.dispatchEvent(new CustomEvent("geoleaf:print:preview:ready"));
}

/** Recomposes the page from the cached capture and refreshes the preview image. */
async function _recompose(state: PanelState): Promise<void> {
    const args = await _composeArgs(state);
    if (!state.mapCanvas || !args) return;
    const composed = await createComposedCanvas(
        state.mapCanvas,
        args.zones,
        args.targetPx,
        args.composeOpts
    );
    const picture = composed.toDataURL("image/jpeg", 0.7);
    // Its pixels are in the picture now: a page of 17 Mpx is not kept until the next collection.
    composed.width = 0;
    // What a canvas past the device's limit gives: an empty address, and no error.
    if (!picture.startsWith("data:image")) throw new Error("[GeoLeaf.Print] empty page.");
    showPreview(state.dom, picture);
    showFailure(state, null);
    // The page is the image's whole content: say which page, at which scale.
    state.dom.previewImg.alt = (getGeoLeaf()?.I18n?.getLabel?.("print.modal.previewAlt") ?? "")
        .replace("{format}", state.format)
        .replace("{scale}", formatScaleDenominator(state.emprise.scaleDenominator));
    state.onPage?.(args.bbox);
    _emitPreviewReady();
}

/**
 * Runs a drawing step of the preview and SAYS its failure, in the panel and in the console.
 *
 * ⚠️ These steps used to be dropped promises, then failures only the console knew of. `toDataURL`
 * throws a `SecurityError` on a canvas tainted by a non-CORS tile source, a device short of memory
 * takes the drawing context back: the spinner still hid — `render:end` fires from a `finally` —
 * and the user was left with an EMPTY preview and not one word. A failure that says nothing is
 * indistinguishable from one that never happened.
 */
async function _saying(state: PanelState, step: () => Promise<void>): Promise<void> {
    try {
        await step();
    } catch (err) {
        // Closed meanwhile: no one is waiting for this page any more.
        if (!state.session) return;
        _sayDrawing(state, false);
        console.error("[GeoLeaf.Print] The page could not be drawn:", err);
        const isTainted = err instanceof DOMException && err.name === "SecurityError";
        // With a render server, a page that cannot be read back here is still exported there.
        if (isTainted && state.config.serverEndpoint) return;
        showFailure(state, isTainted ? "print.error.tainted" : "print.error.render");
    }
}

/**
 * Re-renders the map off-screen for the current format and area, then recomposes.
 * Only those two need this — band toggles are pure composition, because
 * the capture is sized as a superset of the composed map zone (see `mapViewport`).
 */
async function _rerender(state: PanelState): Promise<void> {
    const { format, emprise, session } = state;
    const view = _viewport(state);
    if (!session || !view) return;
    await session.resize(view);
    // Another format or area was chosen while this one was drawn: its own render follows.
    if (state.format !== format || state.emprise !== emprise) return;
    _holdMap(state, session.getCanvas());
    await _recompose(state);
}

// ---------------------------------------------------------------------------
// Wiring
// ---------------------------------------------------------------------------

/**
 * Draws the map again, a moment after the last change. The map held is the previous page's:
 * composed for this one, it would be drawn at another scale. Nothing is composed nor exported
 * until the new one is there.
 */
function _scheduleRerender(state: PanelState): void {
    _holdMap(state, null);
    if (state.debounceTimer) clearTimeout(state.debounceTimer);
    state.debounceTimer = setTimeout(
        () => void _saying(state, () => _rerender(state)),
        DEBOUNCE_MS
    );
}

/** Binds every semantic listener on the (already built) panel. */
function _wireInteractions(
    state: PanelState,
    nativeMap: MaplibreGL.Map | null,
    hooks: PanelHooks
): void {
    const { dom } = state;

    dom.areaBtn.onclick = () => hooks.onChooseArea();

    // ⚠️ DEBOUNCED — the four band toggles, the title and the description — like the
    // format selector below, and for a reason the format one already had:
    // `createComposedCanvas` is synchronous until `drawNorthArrow` (`createElement`,
    // `fillRect`, `drawImage` — ~17 Mpx in A3@300dpi). Called straight from the handler it
    // ran INSIDE the event dispatch, so the browser returned no ack until it was done.
    // Posting a timer instead returns immediately.
    //
    // And it is worth far more than an event ack: `input` fires PER KEYSTROKE, so typing a
    // thirty-character title used to cost thirty full-page compositions. Three boxes ticked
    // in a row cost three. They now cost one each way.
    const _scheduleRecompose = () => {
        if (state.composeTimer) clearTimeout(state.composeTimer);
        state.composeTimer = setTimeout(
            () => void _saying(state, () => _recompose(state)),
            DEBOUNCE_MS
        );
    };

    dom.titleInput.addEventListener("input", _scheduleRecompose);
    dom.descArea.addEventListener("input", _scheduleRecompose);

    for (const chk of [dom.legend, dom.scale, dom.north, dom.annot]) {
        chk?.input.addEventListener("change", _scheduleRecompose);
    }

    dom.formatSelect.addEventListener("change", () => {
        state.format = dom.formatSelect.value;
        _scheduleRerender(state);
    });

    for (const { format, btn } of dom.exportButtons) {
        btn.onclick = async () => {
            let blob: Blob | null = null;
            try {
                // The format changed while the page was laid out: its map is gone.
                const args = await _composeArgs(state);
                if (!args) return;
                state.failure = null;
                showFailure(state, null);
                blob = await runExport(state, args, format, nativeMap);
            } catch (err) {
                console.error("[GeoLeaf.Print] The page could not be composed:", err);
            }
            // 🛑 An export that produced nothing says why, and the panel stays: the user can
            // change format or retry.
            if (!blob) {
                showFailure(state, state.failure ?? "print.error.render");
                return;
            }
            await downloadExport(state, blob, format);
            hooks.onEnd(blob);
        };
    }
}

/** Creates the off-screen session, waits for tiles, then paints the first preview. */
async function _bootSession(
    state: PanelState,
    nativeMap: MaplibreGL.Map | null,
    onUnknownFormat: () => void
): Promise<void> {
    const view = _viewport(state);
    if (!view) {
        onUnknownFormat();
        return;
    }

    state.session = new OffscreenSession(nativeMap, view);
    const { format, emprise } = state;
    await state.session.waitReady();
    // Another page was asked for meanwhile: its own render follows.
    if (state.format !== format || state.emprise !== emprise) return;
    _holdMap(state, state.session.getCanvas());
    await _recompose(state);
}

// ---------------------------------------------------------------------------
// Main export
// ---------------------------------------------------------------------------

/**
 * Builds the print panel over an area of the map, and starts drawing its page.
 *
 * @param area - The area, its locked scale and the page orientation.
 * @param opts - The flow's options: default format, pre-filled title, bands ticked.
 * @param hooks - What the flow does of an export, and of the wish for another area.
 * @returns The panel: its element is to be shown by the caller, and destroyed with it.
 * @example
 * const panel = createPrintPanel(area, { defaultFormat: "A4" }, { onEnd, onChooseArea });
 */
export function createPrintPanel(
    area: EmpriseResult,
    opts: PrintFlowOptions,
    hooks: PanelHooks
): PrintPanel {
    const config = getPrintConfig();
    const gl = getGeoLeaf();
    const nativeMap = _getNativeMap();
    const getLabel = gl?.I18n?.getLabel ?? ((k: string) => k);
    const format = opts.defaultFormat ?? config.defaultFormat;

    const dom = buildPanelDom({
        getLabel,
        config,
        opts,
        lockedScale: area.scaleDenominator,
        currentFormat: format,
        hasLegend: !!gl?.Legend?.getAllLayers,
        hasMeasure: !!gl?.plugins?.isLoaded?.("measure"),
    });

    const state: PanelState = {
        dom,
        config,
        emprise: area,
        orientation: area.orientation,
        format,
        mapCanvas: null,
        session: null,
        debounceTimer: null,
        composeTimer: null,
        legend: null,
        failure: null,
        onPage: hooks.onPage,
    };

    const showSpinner = (): void => void (dom.spinner.style.display = "flex");
    const hideSpinner = (): void => void (dom.spinner.style.display = "none");
    // Registered before the session is created — it emits geoleaf:print:render:start.
    document.addEventListener("geoleaf:print:render:start", showSpinner);
    document.addEventListener("geoleaf:print:render:end", hideSpinner);

    _wireInteractions(state, nativeMap, hooks);
    _holdMap(state, null);
    void _saying(state, () => _bootSession(state, nativeMap, () => hooks.onEnd(null)));

    return {
        element: dom.element,
        setArea(next) {
            state.emprise = next;
            state.orientation = next.orientation;
            dom.scaleText.data = scaleLabel(next.scaleDenominator);
            _scheduleRerender(state);
        },
        destroy() {
            if (state.debounceTimer) clearTimeout(state.debounceTimer);
            if (state.composeTimer) clearTimeout(state.composeTimer);
            state.session?.destroy();
            state.session = null;
            document.removeEventListener("geoleaf:print:render:start", showSpinner);
            document.removeEventListener("geoleaf:print:render:end", hideSpinner);
            dom.element.remove();
        },
    };
}
