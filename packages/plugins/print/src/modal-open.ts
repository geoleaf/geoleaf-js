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

import type * as MaplibreGL from "maplibre-gl";
import { createModalShell, getGeoLeaf } from "@geoleaf/host-runtime";
import { OffscreenSession } from "./offscreen-render.js";
import { createComposedCanvas } from "./layout-composer.js";
import { getPrintConfig } from "./config.js";
import { _getNativeMap, _liveTransformRequest } from "./internal.js";
import { MODAL_ID, buildModalDom, showPreview } from "./modal-dom.js";
import { buildComposeArgs, mapViewport, type ComposeInputs } from "./modal-compose.js";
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
}

// ---------------------------------------------------------------------------
// Composition
// ---------------------------------------------------------------------------

/** Snapshots the form state into the inputs the geometry layer expects. */
/** A phone — the device whose canvas has a ceiling (same test as `offscreen-render.ts`). */
function _isMobile(): boolean {
    return typeof navigator !== "undefined" && /Mobi|Android/i.test(navigator.userAgent);
}

function _composeInputs(state: ModalState): ComposeInputs {
    const { dom, config, emprise } = state;
    return {
        format: state.format,
        orientation: state.orientation,
        lockedScale: emprise.scaleDenominator,
        center: emprise.center,
        dpi: config.dpi,
        ...(_isMobile() && { maxCanvasPx: config.maxCanvasPxMobile }),
        title: dom.titleInput.value,
        description: dom.descArea.value,
        includeLegend: dom.legend.input.checked,
        includeScale: dom.scale.input.checked,
        includeNorthArrow: dom.north.input.checked,
        includeAnnotations: dom.annot?.input.checked ?? false,
    };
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
    if (!state.mapCanvas) return;
    const args = buildComposeArgs(_composeInputs(state));
    if (!args) return;
    const composed = await createComposedCanvas(
        state.mapCanvas,
        args.zones,
        args.targetPx,
        args.composeOpts
    );
    showPreview(state.dom, composed.toDataURL("image/jpeg", 0.7));
    // The page is the image's whole content: say which page, at which scale.
    state.dom.previewImg.alt = (getGeoLeaf()?.I18n?.getLabel?.("print.modal.previewAlt") ?? "")
        .replace("{format}", state.format)
        .replace("{scale}", formatScaleDenominator(state.emprise.scaleDenominator));
    _emitPreviewReady();
}

/**
 * Runs `_recompose` and REPORTS a failure instead of dropping it.
 *
 * ⚠️ Both call sites used to be `void _recompose(state)` / `void _bootSession(...)`, so a
 * rejection was swallowed whole. `toDataURL` throws a `SecurityError` on a canvas tainted
 * by a non-CORS tile source, and `drawNorthArrow` rejects on an image error: in both cases
 * the spinner still hid — `render:end` fires from a `finally` — and the user was left with
 * an EMPTY preview and not one word anywhere. A failure that says nothing is
 * indistinguishable from one that never happened.
 */
async function _safeRecompose(state: ModalState): Promise<void> {
    try {
        await _recompose(state);
    } catch (err) {
        console.error(
            "[GeoLeaf.Print] Preview composition failed — the preview stays empty. " +
                "A SecurityError here means the off-screen canvas is tainted by a " +
                "non-CORS tile source:",
            err
        );
    }
}

/**
 * Re-renders the map off-screen at the current format, then recomposes.
 * Only a format change needs this — band toggles are pure composition, because
 * the capture is sized as a superset of the composed map zone (see `mapViewport`).
 */
async function _rerender(state: ModalState): Promise<void> {
    if (!state.session) return;
    const view = mapViewport(
        state.format,
        state.orientation,
        state.emprise.scaleDenominator,
        state.emprise.center,
        state.config.dpi
    );
    if (!view) return;
    await state.session.resize(view.widthPx, view.heightPx, view.center, view.zoom);
    state.mapCanvas = state.session.getCanvas();
    await _recompose(state);
}

/** `_rerender` with the same reporting as `_safeRecompose` — see there for the why. */
async function _safeRerender(state: ModalState): Promise<void> {
    try {
        await _rerender(state);
    } catch (err) {
        console.error(
            "[GeoLeaf.Print] Format re-render failed — the preview keeps the previous page:",
            err
        );
    }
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
        state.composeTimer = setTimeout(() => void _safeRecompose(state), DEBOUNCE_MS);
    };

    dom.titleInput.addEventListener("input", _scheduleRecompose);
    dom.descArea.addEventListener("input", _scheduleRecompose);

    for (const chk of [dom.legend, dom.scale, dom.north, dom.annot]) {
        chk?.input.addEventListener("change", _scheduleRecompose);
    }

    dom.formatSelect.addEventListener("change", () => {
        state.format = dom.formatSelect.value;
        if (state.debounceTimer) clearTimeout(state.debounceTimer);
        state.debounceTimer = setTimeout(() => void _safeRerender(state), DEBOUNCE_MS);
    });

    for (const { format, btn } of dom.exportButtons) {
        btn.onclick = async () => {
            // Nothing captured yet — the click is a no-op, the modal stays open.
            if (!state.mapCanvas) return;
            const args = buildComposeArgs(_composeInputs(state));
            if (!args) return;
            state.failure = null;
            showFailure(state, null);
            const blob = await runExport(state, args, format, nativeMap);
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
    const view = mapViewport(
        state.format,
        state.orientation,
        state.emprise.scaleDenominator,
        state.emprise.center,
        state.config.dpi
    );
    if (!view) {
        onUnknownFormat();
        return;
    }

    const style = nativeMap?.getStyle?.() ?? {};
    const transformRequest = _liveTransformRequest(nativeMap);

    state.session = new OffscreenSession(
        style,
        transformRequest,
        view.widthPx,
        view.heightPx,
        view.center,
        view.zoom,
        state.config.dpi
    );
    await state.session.waitReady();
    state.mapCanvas = state.session.getCanvas();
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

        void _bootSession(state, nativeMap, () => close(null)).catch((err) => {
            console.error(
                "[GeoLeaf.Print] Off-screen session failed — the preview stays empty:",
                err
            );
        });
    });
}
