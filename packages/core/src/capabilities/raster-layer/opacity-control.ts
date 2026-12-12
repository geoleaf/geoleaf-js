/*!
 * @geoleaf/core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * The opacity slider of a raster layer's row in the layer manager.
 *
 * The manager emits `geoleaf:layer-item:controls` for each row it renders; the slider is added
 * under the row of a LOADED raster layer only — a vector layer keeps its row as it was. A raster
 * layer loaded after its row was drawn gets its slider at load (`addOpacitySlider`).
 *
 * A native range input: the keyboard moves it (arrows, Page Up/Down, Home/End) with nothing added,
 * its name says which layer, and `aria-valuetext` reads the value as a percentage.
 */
import { GeoJSONShared } from "../../kernel/geojson/index.js";
import type { LayerItemControlsDetail } from "../../kernel/layer-manager/item-controls-seam.js";
import { domCreate } from "../../utils/general/dom-helpers.js";
import { getLabel } from "../../utils/i18n/i18n.js";

/** What the slider needs of the capability: read and set a layer's opacity. */
interface OpacityPort {
    getOpacity(layerId: string): number | null;
    setOpacity(layerId: string, opacity: number): boolean;
}

const _SLIDER_CLASS = "gl-layer-manager__opacity";

function _percent(opacity: number): number {
    return Math.round(opacity * 100);
}

function _row(layerId: string): HTMLElement | null {
    if (typeof document === "undefined") return null;
    for (const el of document.querySelectorAll<HTMLElement>(".gl-layer-manager__item")) {
        if (el.getAttribute("data-layer-id") === layerId) return el;
    }
    return null;
}

/**
 * Adds the opacity slider under a raster layer's row, once.
 *
 * @param port - The capability's opacity reader and setter.
 * @param layerId - Layer id.
 * @param itemEl - The layer's row; found in the document when omitted.
 * @returns The slider, or `null` for a layer that is not a loaded raster layer, a row not drawn,
 *   or a row that already has one.
 */
export function addOpacitySlider(
    port: OpacityPort,
    layerId: string,
    itemEl?: HTMLElement | null
): HTMLInputElement | null {
    const opacity = port.getOpacity(layerId);
    const row = itemEl ?? _row(layerId);
    if (opacity === null || !row || row.querySelector(`.${_SLIDER_CLASS}`)) return null;

    const label = GeoJSONShared.state.layers.get(layerId)?.label ?? layerId;
    const wrap = domCreate("div", _SLIDER_CLASS, row);
    const input = domCreate("input", "gl-layer-manager__opacity-range", wrap) as HTMLInputElement;
    input.type = "range";
    input.min = "0";
    input.max = "100";
    input.step = "5";
    input.value = String(_percent(opacity));
    input.setAttribute("aria-label", getLabel("aria.layer.opacity_named", label));
    const value = domCreate("span", "gl-layer-manager__opacity-value", wrap);
    value.setAttribute("aria-hidden", "true");

    const show = (percent: number): void => {
        input.setAttribute("aria-valuetext", `${percent} %`);
        value.textContent = `${percent} %`;
    };
    show(_percent(opacity));
    input.addEventListener("input", () => {
        const percent = Number(input.value);
        if (port.setOpacity(layerId, percent / 100)) show(percent);
    });
    return input;
}

/**
 * The listener of the layer manager's row seam: a slider under each raster layer's row.
 *
 * @param port - The capability's opacity reader and setter.
 * @returns The listener to subscribe to `geoleaf:layer-item:controls`.
 */
export function opacityControlsListener(port: OpacityPort): (e: Event) => void {
    return (e: Event): void => {
        const detail = (e as CustomEvent<LayerItemControlsDetail>).detail;
        if (!detail?.layerId || !detail.controlsContainer) return;
        const row = detail.controlsContainer.closest<HTMLElement>(".gl-layer-manager__item");
        addOpacitySlider(port, detail.layerId, row);
    };
}
