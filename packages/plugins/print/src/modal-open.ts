/*!
 * @geoleaf-plugins/print — Preview modal
 *
 * Opens the print preview modal: locked scale, format selector, checkboxes,
 * title/description fields, live re-composition preview, and export buttons.
 * Resolves with the exported Blob, `null` on cancel/close, or `"redefine"` when
 * the user asks to redraw the extent so `flow.ts` can restart.
 *
 * Structure lives in `modal-dom.ts`, geometry in `modal-compose.ts`, the export in
 * `modal-export.ts`; the frame — overlay, dialog role and name, focus trap, return of the
 * focus — is the shared modal shell's. This file owns the state and the wiring between them.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

import { themeSubtitle } from "./default-title.js";
import type * as MaplibreGL from "maplibre-gl";
import { createModalShell, getGeoLeaf } from "@geoleaf/host-runtime";
import { OffscreenSession } from "./offscreen-render.js";
import { createComposedCanvas, prepareLegend } from "./layout-composer.js";
import type { PreparedLegend } from "./overlays/legend-inline.js";
import { getPrintConfig } from "./config.js";
import { _getNativeMap, canvasCeiling } from "./internal.js";
import { MODAL_ID, buildModalDom, showPreview } from "./modal-dom.js";
import { buildComposeArgs, type ComposeArgs } from "./modal-compose.js";
import { mapViewport, type MapViewport } from "./page-format.js";
import { downloadExport, runExport, showFailure, type ExportState } from "./modal-export.js";
import { formatScaleDenominator } from "./scale-format.js";
import type { EmpriseResult } from "./emprise-selector.js";
import type { PrintFlowOptions } from "./types.js";

// ---------------------------------------------------------------------------
// Constants and types
// ---------------------------------------------------------------------------

const DEBOUNCE_MS = 150;

/** Return type — internal only, not part of the public API. */
type ModalResult = Blob | null | "redefine";

/** Everything the modal's handlers read and mutate while it is open. */
interface ModalState extends ExportState {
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
     * The map's legend, read once: the map cannot change under an open modal. `null` until a page
     * asks for it, and again when it did not come, so that the next page tries once more.
     */
    legend: Promise<PreparedLegend> | null;
}

// ---------------------------------------------------------------------------
// Composition
// ---------------------------------------------------------------------------

/** The map's legend, when the page asks for it. */
async function _legend(state: ModalState): Promise<PreparedLegend | null> {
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
function _sayDrawing(state: ModalState, isDrawing: boolean): void {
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
function _holdMap(state: ModalState, canvas: HTMLCanvasElement | null): void {
    state.mapCanvas = canvas;
    for (const { btn } of state.dom.exportButtons) btn.disabled = !canvas;
    _sayDrawing(state, !canvas);
}

/** What to compose for the current form state; `null` while nothing is captured. */
async function _composeArgs(state: ModalState): Promise<ComposeArgs | null> {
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
function _viewport(state: ModalState): MapViewport | null {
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
async function _recompose(state: ModalState): Promise<void> {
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
    _emitPreviewReady();
}

/**
 * Runs a drawing step of the preview and SAYS its failure, in the window and in the console.
 *
 * ⚠️ These steps used to be dropped promises, then failures only the console knew of. `toDataURL`
 * throws a `SecurityError` on a canvas tainted by a non-CORS tile source, a device short of memory
 * takes the drawing context back: the spinner still hid — `render:end` fires from a `finally` —
 * and the user was left with an EMPTY preview and not one word. A failure that says nothing is
 * indistinguishable from one that never happened.
 */
async function _saying(state: ModalState, step: () => Promise<void>): Promise<void> {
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
 * Re-renders the map off-screen at the current format, then recomposes.
 * Only a format change needs this — band toggles are pure composition, because
 * the capture is sized as a superset of the composed map zone (see `mapViewport`).
 */
async function _rerender(state: ModalState): Promise<void> {
    const { format, session } = state;
    const view = _viewport(state);
    if (!session || !view) return;
    await session.resize(view);
    // Another format was chosen while this one was drawn: its own render follows.
    if (state.format !== format) return;
    _holdMap(state, session.getCanvas());
    await _recompose(state);
}

// ---------------------------------------------------------------------------
// Wiring
// ---------------------------------------------------------------------------

/** Binds every semantic listener on the (already built) modal tree. */
function _wireInteractions(
    state: ModalState,
    nativeMap: MaplibreGL.Map | null,
    close: (result: ModalResult) => void
): void {
    const { dom } = state;

    dom.closeBtn.onclick = () => close(null);
    dom.redefineBtn.onclick = () => close("redefine");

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
        // The map held is the previous format's: composed for this page, it would be drawn at
        // another scale. Nothing is composed nor exported until the new one is there.
        _holdMap(state, null);
        if (state.debounceTimer) clearTimeout(state.debounceTimer);
        state.debounceTimer = setTimeout(
            () => void _saying(state, () => _rerender(state)),
            DEBOUNCE_MS
        );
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
            // 🛑 An export that produced nothing used to CLOSE the window, the failure only in
            // the console: the user saw the modal vanish and no file arrive. It now says why,
            // and stays open — the user can change format or retry.
            if (!blob) {
                showFailure(state, state.failure ?? "print.error.render");
                return;
            }
            await downloadExport(state, blob, format);
            close(blob);
        };
    }
}

/** Creates the off-screen session, waits for tiles, then paints the first preview. */
async function _bootSession(
    state: ModalState,
    nativeMap: MaplibreGL.Map | null,
    onUnknownFormat: () => void
): Promise<void> {
    const view = _viewport(state);
    if (!view) {
        onUnknownFormat();
        return;
    }

    state.session = new OffscreenSession(nativeMap, view);
    await state.session.waitReady();
    _holdMap(state, state.session.getCanvas());
    await _recompose(state);
}

// ---------------------------------------------------------------------------
// Main export
// ---------------------------------------------------------------------------

/** Closes the modal now open, as its close button does; `null` while none is. */
let _closeOpen: (() => void) | null = null;

/**
 * Closes the print preview modal if one is open — its promise resolves `null`, as on cancel.
 *
 * What the teardown of the application calls: the modal is a child of `<body>`, with three
 * listeners on `document` and an off-screen render session behind it, and nothing else of an
 * unmounted application reaches it.
 */
export function closeOpenModal(): void {
    _closeOpen?.();
}

/**
 * Opens the print preview modal — a modal dialog in the shared shell — over the chosen extent.
 *
 * @param empriseResult - The extent, its locked scale and the page orientation.
 * @param opts - The flow's options: default format, pre-filled title, bands ticked.
 * @param returnFocusTo - Where the focus goes when the modal closes: the control that opened
 *   the print flow.
 * @returns The exported Blob, `null` on cancel or close, or `"redefine"` when the user asks
 *   to redraw the extent.
 * @example
 * const result = await openModal(emprise, { defaultFormat: "A4" }, printButton);
 * if (result === "redefine") selector.activate();
 */
export async function openModal(
    empriseResult: EmpriseResult,
    opts: PrintFlowOptions,
    returnFocusTo: HTMLElement | null = null
): Promise<ModalResult> {
    const config = getPrintConfig();
    const gl = getGeoLeaf();
    const nativeMap = _getNativeMap();
    const getLabel = gl?.I18n?.getLabel ?? ((k: string) => k);
    const format = opts.defaultFormat ?? config.defaultFormat;

    // A modal still open resolves `null`, as on cancel, before this one takes its place.
    _closeOpen?.();
    document.getElementById(MODAL_ID)?.remove();

    const dom = buildModalDom({
        getLabel,
        config,
        opts,
        lockedScale: empriseResult.scaleDenominator,
        currentFormat: format,
        hasLegend: !!gl?.Legend?.getAllLayers,
        hasMeasure: !!gl?.plugins?.isLoaded?.("measure"),
    });

    const state: ModalState = {
        dom,
        config,
        emprise: empriseResult,
        orientation: empriseResult.orientation,
        format,
        mapCanvas: null,
        session: null,
        debounceTimer: null,
        composeTimer: null,
        legend: null,
        failure: null,
    };

    return new Promise<ModalResult>((resolve) => {
        function _spinnerShow(): void {
            dom.spinner.style.display = "flex";
        }
        function _spinnerHide(): void {
            dom.spinner.style.display = "none";
        }

        let closed = false;
        function close(result: ModalResult): void {
            if (closed) return;
            closed = true;
            if (_closeOpen === closeThis) _closeOpen = null;
            if (state.debounceTimer) clearTimeout(state.debounceTimer);
            if (state.composeTimer) clearTimeout(state.composeTimer);
            state.session?.destroy();
            state.session = null;
            document.removeEventListener("geoleaf:print:render:start", _spinnerShow);
            document.removeEventListener("geoleaf:print:render:end", _spinnerHide);
            shell.close();
            document.body.classList.remove("gl-print-modal-open");
            resolve(result);
        }
        const closeThis = (): void => close(null);

        // Registered before the session is created — it emits geoleaf:print:render:start.
        document.addEventListener("geoleaf:print:render:start", _spinnerShow);
        document.addEventListener("geoleaf:print:render:end", _spinnerHide);

        // Role, name, focus trap (Escape included) and the return of the focus are the shell's.
        const shell = createModalShell({
            role: "dialog",
            panelClass: "gl-print-modal__content",
            ...(returnFocusTo && { returnFocusTo }),
            onDismiss: () => close(null),
            fill(panel) {
                panel.append(...dom.parts);
                return { title: dom.heading, initialFocus: dom.titleInput };
            },
        });
        shell.overlay.id = MODAL_ID;
        shell.overlay.classList.add("gl-print-modal");
        // A click on the dimmed area around the dialog — not one inside it — closes.
        shell.overlay.addEventListener("click", (e) => {
            if (e.target === shell.overlay) close(null);
        });
        document.body.classList.add("gl-print-modal-open");
        _closeOpen = closeThis;

        _wireInteractions(state, nativeMap, close);
        _holdMap(state, null);

        void _saying(state, () => _bootSession(state, nativeMap, () => close(null)));
    });
}
