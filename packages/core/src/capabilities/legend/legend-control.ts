/*!
 * @geoleaf/core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Module Legend Control
 * Adapter-agnostic control for displaying a cartographic legend.
 *
 * DEPENDENCIES:
 * - GeoLeaf.Log (optional)
 * - LegendRenderer (static import from ./legend-renderer.js)
 *
 * Imported by `legend.ts`; nothing of it is on the `GeoLeaf` namespace.
 */

import { Log } from "../../utils/log/index.js";
import { getLabel } from "../../utils/i18n/i18n.js";
import { DOMSecurity } from "../../kernel/security/index.js";
import {
    ensureProfileSpriteInjectedSync,
    isProfileSpriteReady,
} from "../../utils/loaders/profile-sprite-loader.js";
import { LegendRenderer } from "./legend-renderer.js";
import type { LegendSection, LegendFooter } from "./legend-renderer.js";
import type { RenderGenHolder } from "./types.js";
import { domCreate } from "../../utils/general/dom-helpers.js";
import { blockMapPropagation } from "../../utils/controls/propagation-blocker.js";

let _alreadyLogged = false;
let _spriteDetected = false;

/**
 * Ensures the SVG icon sprite is loaded with robust verification.
 * Fast-path: if sprite was already detected, invoke callback synchronously.
 */
async function ensureSpriteLoaded(callback?: (loaded: boolean) => void): Promise<void> {
    if (!_alreadyLogged) {
        Log.debug("[Legend] Loading SVG sprite for icons...");
        _alreadyLogged = true;
    }

    await ensureProfileSpriteInjectedSync();

    if (isProfileSpriteReady()) {
        if (!_spriteDetected) {
            Log.info("[Legend] SVG sprite detected and ready for use");
            _spriteDetected = true;
        }
        if (typeof callback === "function") callback(true);
        return;
    }

    // No sprite found after injection attempt — proceed without sprite icons
    Log.debug("[Legend] No SVG sprite found — profile uses non-sprite icons");
    if (typeof callback === "function") callback(false);
}

interface LegendControlOptions {
    sections?: LegendSection[];
    footer?: LegendFooter;
}

interface LegendAccordionEntry {
    layerId: string;
    label: string;
    collapsed?: boolean;
    order?: number;
    visible?: boolean;
    sections?: LegendSection[];
}

interface LegendControlInstance {
    _map: unknown;
    _container: HTMLElement | null;
    _bodyEl: HTMLElement | null;
    _glOptions: LegendControlOptions;
    _controlHandle: { remove(): void } | null;
    _cleanups: (() => void)[];
    addTo(map: unknown): LegendControlInstance;
    remove(): void;
    getContainer(): HTMLElement | null;
    _buildStructure(): void;
    _renderContent(): void;
    updateMultiLayerContent(legendsArray: LegendAccordionEntry[]): void;
    show(): void;
    hide(): void;
    /** Whether the control is mounted and not hidden by `hide()`. */
    isShown(): boolean;
}

function _renderLegendContent(bodyEl: HTMLElement, opts: LegendControlOptions): void {
    DOMSecurity.clearElementFast(bodyEl);
    if (!LegendRenderer) {
        Log.error("[Legend] LegendRenderer not available");
        return;
    }
    ensureSpriteLoaded().catch((e: unknown) => Log.error("[Legend] Sprite preload failed:", e));
    if (Array.isArray(opts.sections))
        opts.sections.forEach((section) => LegendRenderer.renderSection(bodyEl, section));
    if (opts.footer) LegendRenderer.renderFooter(bodyEl, opts.footer);
}

function _updateMultiLayerLegendContent(
    instance: LegendControlInstance,
    legendsArray: LegendAccordionEntry[]
): void {
    const body = instance._bodyEl;
    if (!body) return;
    const gh = instance as LegendControlInstance & RenderGenHolder;
    gh._renderGen = (gh._renderGen ?? 0) + 1;
    const gen = gh._renderGen;
    _clearSpriteRetry(gh);
    DOMSecurity.clearElementFast(body);
    if (!LegendRenderer || typeof LegendRenderer.renderAccordion !== "function") {
        Log.error("[Legend] Renderer.renderAccordion not available");
        return;
    }
    ensureSpriteLoaded(function (spriteLoaded) {
        if (gh._renderGen !== gen) return;
        Log.debug("[Legend] Sprite loaded:", spriteLoaded, "- Rendering accordions");
        if (Array.isArray(legendsArray))
            legendsArray.forEach((accordionData) =>
                LegendRenderer.renderAccordion(body, accordionData)
            );
        // An empty pane says why it is empty.
        if (!legendsArray?.length)
            domCreate("p", "gl-map-legend__empty", body).textContent = getLabel("legend.empty");
        if (!spriteLoaded) {
            // One retry in flight, for THIS render only: a newer render or the control's removal
            // clears it — it used to replay the content it was scheduled with over a newer one,
            // and to render into a removed control. It no longer waits on the logger either.
            gh._spriteRetryTimer = setTimeout(function () {
                gh._spriteRetryTimer = null;
                if (gh._renderGen !== gen || !instance._container) return;
                if (!isProfileSpriteReady()) return;
                Log.info("[Legend] Sprite loaded late - Re-rendering accordions");
                instance.updateMultiLayerContent(legendsArray);
            }, 1000);
        }
    }).catch((e: unknown) => Log.error("[Legend] Sprite preload failed:", e));
}

/** Cancels the pending late-sprite retry of a control, if any. */
function _clearSpriteRetry(holder: RenderGenHolder): void {
    if (holder._spriteRetryTimer) clearTimeout(holder._spriteRetryTimer);
    holder._spriteRetryTimer = null;
}

function _doLegendBuildStructure(self: LegendControlInstance, container: HTMLElement): void {
    const wrapper = domCreate("div", "gl-map-legend__wrapper", container);
    self._bodyEl = domCreate("div", "gl-map-legend__body", wrapper);
    self._renderContent();
}

/**
 * Creates an adapter-agnostic legend control instance.
 *
 * `addTo(map)` puts it in the page, where the interface takes it to show it in a pane.
 */
function createLegendControl(options: LegendControlOptions): LegendControlInstance | null {
    const instance: LegendControlInstance = {
        _map: null,
        _container: null,
        _bodyEl: null,
        _glOptions: options,
        _controlHandle: null,
        _cleanups: [],

        addTo(map: unknown): LegendControlInstance {
            this._map = map;
            this._container = domCreate("div", "gl-map-legend");
            blockMapPropagation(this._container, this._cleanups);
            this._buildStructure();
            this._controlHandle = (
                map as { addControl: (c: HTMLElement, pos: string) => { remove(): void } }
            ).addControl(this._container, "bottomleft");
            return this;
        },

        remove(): void {
            for (const fn of this._cleanups) fn();
            this._cleanups = [];
            _clearSpriteRetry(this as LegendControlInstance & RenderGenHolder);
            this._controlHandle?.remove();
            this._controlHandle = null;
            this._map = null;
            this._container = null;
        },

        getContainer(): HTMLElement | null {
            return this._container;
        },

        _buildStructure(): void {
            if (this._container) _doLegendBuildStructure(this, this._container);
        },

        _renderContent(): void {
            if (this._bodyEl) _renderLegendContent(this._bodyEl, this._glOptions);
        },

        updateMultiLayerContent(legendsArray: LegendAccordionEntry[]): void {
            _updateMultiLayerLegendContent(this, legendsArray);
        },

        show(): void {
            if (this._container) this._container.style.removeProperty("display");
        },

        hide(): void {
            if (this._container) this._container.style.setProperty("display", "none");
        },

        isShown(): boolean {
            return this._container !== null && this._container.style.display !== "none";
        },
    };

    return instance;
}

const LegendControl = {
    create: createLegendControl,
};
export { LegendControl };
