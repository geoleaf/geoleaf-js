/*!
 * @geoleaf-plugins/isochrone — The zones, listed
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The zones drawn, one row each, under the options of the tool. It follows the stack, whoever
 * changes it: a call to the public API shows in its rows.
 */
import { announce } from "@geoleaf/host-runtime";
import {
    clearLayers,
    listLayers,
    moveLayer,
    onStackChange,
    removeLayer,
    showLayer,
    styleLayer,
} from "./controller.js";
import { createLayerList } from "./ui/layer-list.js";
import { label } from "./ui/messages.js";

/** The rows, once asked for, and what takes them away. */
let shown: { readonly element: HTMLElement; dispose(): void } | null = null;

/** The list, built on the first call and kept: it holds the focus while its rows change. */
export function zonesElement(): HTMLElement {
    if (shown) return shown.element;
    const rows = createLayerList({
        setStyle: (id, style) => void styleLayer(id, style),
        setVisible: (id, isVisible) => void showLayer(id, isVisible),
        move: (id, toIndex) => void moveLayer(id, toIndex),
        remove: (id) => void removeLayer(id),
        clear: () => {
            clearLayers();
            announce(label("isochrone.status.cleared"));
        },
        leaveFocus: () => rows.element.focus(),
    });
    // Holds the focus once the last row is gone; never a stop of the Tab key.
    rows.element.tabIndex = -1;
    const update = (): void => rows.update(listLayers());
    const unsubscribe = onStackChange(update);
    update();
    shown = {
        element: rows.element,
        dispose: () => {
            unsubscribe();
            rows.destroy();
            rows.element.remove();
        },
    };
    return rows.element;
}

/** Takes the rows away: the application is unmounted. */
export function destroyZones(): void {
    shown?.dispose();
    shown = null;
}
