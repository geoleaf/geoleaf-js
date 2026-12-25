/*!
 * @geoleaf-plugins/print — Print flow orchestrator
 *
 * Chains: emprise selector → preview modal → export.
 * The loop allows the user to "Redéfinir l'emprise" without leaving the flow.
 *
 * The extent is drawn with a pointer, or — when the core's map-access capability is there —
 * chosen from the keyboard: the current view first, or two designated corners.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

import {
    getGeoLeaf,
    getMapAccess,
    MAP_ACCESS_CAPABILITY,
    warnCapabilityMissing,
} from "@geoleaf/host-runtime";
import { createEmpriseSelector, type EmpriseResult } from "./emprise-selector.js";
import { empriseFromBounds } from "./emprise-result.js";
import { closeOpenModal, openModal } from "./modal-open.js";
import { preloadOverlays } from "./layout-composer.js";
import { preloadPdfWriter } from "./exporters/pdf-exporter.js";
import { _getNativeMap } from "./internal.js";
import type { PrintFlowOptions } from "./types.js";

/** One cancel function per flow still open — what {@link closePrintFlows} runs. */
const _openFlows = new Set<() => void>();

/**
 * Opens the interactive print flow: emprise selection → preview modal → export.
 * Resolves with the exported Blob, or `null` if the user cancels at any step — or if the
 * application is unmounted while the flow is open.
 *
 * @param opts - Optional flow configuration (format, DPI, title…).
 */
export function openPrintFlow(opts: PrintFlowOptions = {}): Promise<Blob | null> {
    return new Promise<Blob | null>((resolve) => {
        const nativeMap = _getNativeMap();
        if (!nativeMap) {
            console.warn("[GeoLeaf.Print] openPrintFlow: map not initialised");
            return resolve(null);
        }
        const container: HTMLElement | undefined = nativeMap.getContainer?.();
        if (!container) {
            console.warn("[GeoLeaf.Print] openPrintFlow: map container not found");
            return resolve(null);
        }

        // Ahead of the composition, which says a failure if it still lacks it.
        preloadOverlays();
        preloadPdfWriter();

        // Where the focus goes back once the flow ends: the control that opened it.
        const opener =
            document.activeElement instanceof HTMLElement ? document.activeElement : null;
        let done = false;
        /**
         * Ends the flow, once: the selector's overlay leaves the map container — it was only
         * hidden, so every flow left one behind — and the promise resolves.
         */
        const finish = (result: Blob | null): void => {
            if (done) return;
            done = true;
            _openFlows.delete(cancel);
            selector.destroy();
            // The focus was on the selector, gone with it. One the user has moved stays.
            if (document.activeElement === document.body) opener?.focus();
            resolve(result);
        };
        /** Ends the flow from outside, whatever step it is at. */
        const cancel = (): void => {
            closeOpenModal();
            finish(null);
        };

        /** Opens the preview modal; loops back to the selector if the user asks to redefine. */
        const preview = (result: EmpriseResult): void => {
            openModal(result, opts, opener)
                .then((modalResult) => {
                    if (done) return;
                    if (modalResult === "redefine") selector.activate();
                    else finish(modalResult);
                })
                .catch(() => finish(null));
        };

        /**
         * Hands the choice to the keyboard. A cancelled choice returns to the selector, from
         * which Escape still leaves the flow.
         */
        const mapAccess = getMapAccess();
        if (!mapAccess) warnCapabilityMissing("print", MAP_ACCESS_CAPABILITY);
        const chooseFromKeyboard = mapAccess
            ? (): void => {
                  selector.deactivate();
                  const prompt = getGeoLeaf()?.I18n?.getLabel?.("print.emprise.prompt");
                  void mapAccess
                      .pickExtent(prompt ? { prompt } : {})
                      .then((bounds) => {
                          if (done) return;
                          if (bounds) preview(empriseFromBounds(nativeMap, bounds));
                          else selector.activate();
                      })
                      .catch(() => finish(null));
              }
            : undefined;

        // Selector is created once and re-activated for "Redéfinir l'emprise" loops.
        const selector = createEmpriseSelector(
            container,
            (result: EmpriseResult) => {
                selector.deactivate();
                preview(result);
            },
            () => finish(null),
            chooseFromKeyboard
        );
        _openFlows.add(cancel);
        selector.activate();
    });
}

/**
 * Closes every print flow still open — the area selector, or the preview modal — and resolves
 * each with `null`, as a cancel does.
 *
 * Called when the application is torn down (`GeoLeaf.mount()`'s `unmount()`, through the module
 * the entry registers). The selector is an overlay in the map container with listeners on
 * `document`; the modal is a child of `<body>`: an application unmounted with a flow open left
 * both in the page, the selector still catching every click over the place the map had been.
 */
export function closePrintFlows(): void {
    for (const cancel of [..._openFlows]) cancel();
}
