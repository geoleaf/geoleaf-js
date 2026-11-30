/*!
 * GeoLeaf Storage - Cache Control, selection line of the simple mode
 * Says that the saved layer list is short, and makes it whole in one gesture.
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

import { Log, tLabel as t } from "@geoleaf/host-runtime";
import { createElement } from "../utils/dom-helpers.js";
import { LayerSelectorCore } from "./layer-selector/core.js";
// Mounts `saveSelection`, `updateSelectAllCheckbox` and `updateWarning` on the selector.
import "./layer-selector/selection-cache.js";

import type { CacheControlState } from "./cache-control-types.js";

/** The layer boxes of this window's own table; none while it fills, or when it failed. */
function _boxes(self: CacheControlState): HTMLInputElement[] {
    const table = self._layersContent;
    // A filling in progress, or one that failed, leaves rows that are not the profile's. And the
    // selector is a singleton: another window may have taken it.
    if (!table || LayerSelectorCore._fill || LayerSelectorCore._layersContent !== table) return [];
    return [...table.querySelectorAll<HTMLInputElement>("input[data-layer-id]:not(:disabled)")];
}

/**
 * Builds the line « layers to prepare: 12 of 43 » and its « prepare them all » button, both hidden
 * while the list is whole.
 *
 * 🛑 **THE FIELD WINDOW HAS NO TABLE.** It is built, and hidden: the list saved there applies, and
 * a short one — kept by offline-ui 1.8.0 when a zone was chosen early, or wanted in the full
 * window — left the same layers out of every preparation, without a word and without a way back.
 *
 * ⚠️ The gesture ticks the LAYERS, never the basemaps: a basemap may weigh far more than all of
 * them, and ticking one would be another choice than the one the button names.
 *
 * @param self - The `CacheControl` instance being built.
 * @param parentEl - The simple block, which the line closes.
 * @returns The refresh: reads the boxes again and shows or hides the line.
 */
export function buildSelectionLine(self: CacheControlState, parentEl: HTMLElement): () => void {
    const root = createElement("div", "gl-cache-simple__selection", parentEl);
    root.hidden = true;
    const text = createElement("span", "gl-cache-simple__selection-text", root);
    text.setAttribute("role", "status");
    const button = createElement("button", "gl-cache-simple__selection-all", root);
    button.type = "button";
    button.textContent = t("storage.simple.prepareAll");

    const show = (boxes: HTMLInputElement[]): number => {
        const ticked = boxes.filter((box) => box.checked).length;
        // `tLabel`'s second argument is a fallback, not a value: the figures are replaced here.
        text.textContent = t("storage.simple.selection")
            .replace("{0}", String(ticked))
            .replace("{1}", String(boxes.length));
        return boxes.length - ticked;
    };

    button.addEventListener("click", () => {
        const boxes = _boxes(self);
        for (const box of boxes) box.checked = true;
        show(boxes);
        // The line stays, to say what the gesture did; the focus goes where it leads.
        button.hidden = true;
        self._downloadBtn?.focus();
        LayerSelectorCore.saveSelection()
            .then(() => {
                LayerSelectorCore.updateSelectAllCheckbox();
                return LayerSelectorCore.updateWarning();
            })
            .catch((error: unknown) => {
                if (Log) Log.warn("[CacheControl] sélection entière non enregistrée :", error);
            });
    });

    return () => {
        const boxes = _boxes(self);
        const missing = show(boxes);
        root.hidden = missing === 0;
        button.hidden = missing === 0;
    };
}
