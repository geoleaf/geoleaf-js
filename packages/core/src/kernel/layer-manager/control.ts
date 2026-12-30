/*!
 * @geoleaf/core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Module Control for LayerManager
 * Adapter-agnostic custom control for the layer manager panel.
 *
 * DEPENDENCIES:
 * - GeoLeaf.Log (optional)
 * - GeoLeaf._LayerManagerRenderer (for renderSections)
 *
 * EXPOSE:
 * - GeoLeaf._LayerManagerControl
 */

import { Log } from "../../utils/log/index.js";
import { LMRenderer } from "./renderer.js";
import type { LMSection, LMControlOptions, LMControlInstance } from "./layer-manager-helpers.js";
import { domCreate } from "../../utils/general/dom-helpers.js";
import { blockMapPropagation } from "../../utils/controls/propagation-blocker.js";

function _buildLMBody(
    instance: LMControlInstance,
    opts: LMControlOptions,
    mainWrapper: HTMLElement
): void {
    const bodyWrapper = domCreate("div", "gl-layer-manager__body-wrapper", mainWrapper);
    instance._bodyEl = domCreate("div", "gl-layer-manager__body", bodyWrapper);
    if (LMRenderer) LMRenderer.renderSections(instance._bodyEl, opts.sections ?? []);
    else Log.error("[LayerManager] _LayerManagerRenderer unavailable");
}

/**
 * Creates an adapter-agnostic layer manager control instance.
 *
 * `addTo(map)` puts it in the page, where the interface takes it to show it in a pane.
 */
function createLayerManagerControl(options: LMControlOptions): LMControlInstance | null {
    const instance: LMControlInstance = {
        _map: null,
        _container: null,
        _bodyEl: null,
        _glOptions: options,
        _controlHandle: null,
        _cleanups: [],

        addTo(map: unknown): LMControlInstance {
            this._map = map;
            this._container = domCreate("div", "gl-layer-manager");
            blockMapPropagation(this._container, this._cleanups);
            this._buildStructure();
            this._controlHandle = (
                map as { addControl: (c: HTMLElement, pos: string) => { remove(): void } }
            ).addControl(this._container, "bottomright");
            return this;
        },

        remove(): void {
            for (const fn of this._cleanups) fn();
            this._cleanups = [];
            this._controlHandle?.remove();
            this._controlHandle = null;
            this._map = null;
            this._container = null;
        },

        _buildStructure(): void {
            const opts = this._glOptions;
            const mainWrapper = domCreate(
                "div",
                "gl-layer-manager__main-wrapper",
                this._container!
            );
            _buildLMBody(this, opts, mainWrapper);
        },

        _renderSections(sections: LMSection[]): void {
            if (LMRenderer) LMRenderer.renderSections(this._bodyEl, sections);
            else Log.error("[LayerManager] _LayerManagerRenderer unavailable");
        },

        updateSections(sections: LMSection[]): void {
            this._glOptions.sections = Array.isArray(sections) ? sections : [];
            this._renderSections(this._glOptions.sections);
        },

        refresh(): void {
            if (LMRenderer && typeof LMRenderer.syncToggles === "function")
                LMRenderer.syncToggles();
            else if (this._glOptions?.sections) this._renderSections(this._glOptions.sections);
        },
    };

    return instance;
}

const LMControl = {
    create: createLayerManagerControl,
};
export { LMControl };
