/*!
 * @geoleaf/core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Basemap Selector module for LayerManager
 * Handles the basemap selector
 *
 * DEPENDENCIES:
 * - GeoLeaf.Log (optional)
 * - GeoLeaf.Baselayers (optional, for getActiveKey and setBaseLayer)
 * - the basemaps state's active-key subscription, which keeps the list on the basemap that is on
 *
 * EXPOSE:
 * - GeoLeaf._LayerManagerBasemapSelector
 */

import { Log } from "../../utils/log/index.js";
import { Baselayers } from "../../api/geoleaf.baselayers.js";
import { domCreate } from "../../utils/general/dom-helpers.js";
import { getLabel } from "../../utils/i18n/i18n.js";
import { registerLifecycleTeardown } from "../shared/lifecycle.js";
import { _onActiveKeyChange } from "../basemaps/basemaps-state.js";

interface BasemapSectionItem {
    id: string;
    label?: string;
}

/**
 * The basemap block of a layer-manager panel, as the selector renders it.
 *
 * `items` is optional: a section without entries renders nothing rather than an empty select.
 */
export interface BasemapSection {
    /** The basemaps offered, in display order. */
    items?: BasemapSectionItem[];
}

interface BasemapSelectorInstance {
    _externalHandler?: (e: CustomEvent<{ key?: string }>) => void;
    _unsubscribeActiveKey?: () => void;
    render(section: BasemapSection, sectionEl: HTMLElement): void;
    _attachChangeHandler(select: HTMLSelectElement): void;
    _attachExternalListener(select: HTMLSelectElement): void;
    destroy(): void;
}

const _LayerManagerBasemapSelector: BasemapSelectorInstance = {
    render(section: BasemapSection, sectionEl: HTMLElement) {
        if (!section || !sectionEl) return;

        const container = domCreate(
            "div",
            "gl-layer-manager__items gl-layer-manager__basemap-select",
            sectionEl
        );

        const select = domCreate("select", "gl-layer-manager__basemap-select__select", container);
        // The basemap <select> has no associated <label>: `aria-label` gives screen readers its
        // name (WCAG 4.1.2), and `title` shows the same name to everyone else (RGAA 11.1.3).
        const name = getLabel("aria.layer.basemap_select");
        select.setAttribute("aria-label", name);
        select.title = name;

        if (Array.isArray(section.items)) {
            section.items.forEach((item) => {
                if (!item?.id) return;
                const opt = document.createElement("option");
                opt.value = item.id;
                opt.textContent = item.label || item.id;
                select.appendChild(opt);
            });
        }

        try {
            const activeKey =
                Baselayers && typeof Baselayers.getActiveKey === "function"
                    ? Baselayers.getActiveKey()
                    : null;
            if (activeKey) {
                select.value = activeKey;
            }
        } catch {
            // ignore
        }

        this._attachChangeHandler(select);
        this._attachExternalListener(select);
    },

    _attachChangeHandler(select: HTMLSelectElement) {
        const handler = (ev: Event) => {
            ev.stopPropagation();
            try {
                const val = select.value;
                if (Baselayers && typeof Baselayers.setBaseLayer === "function") {
                    Baselayers.setBaseLayer(val, {});
                }
            } catch (err) {
                if (Log) Log.warn("Error during basemap change from legend:", err);
            }
        };

        select.addEventListener("change", handler);
    },

    _attachExternalListener(select: HTMLSelectElement) {
        // The public event alone missed the boot: the first activation is deferred until the
        // style has loaded and passes `silent`, so the list, rendered before, kept showing its
        // first option while another basemap was on. The state's own subscription fires on
        // every path, silent or not.
        this._unsubscribeActiveKey?.();
        this._unsubscribeActiveKey = _onActiveKeyChange((key) => {
            if (key && Array.from(select.options).some((o) => o.value === key)) select.value = key;
        });
        if (typeof document !== "undefined") {
            if (this._externalHandler) {
                document.removeEventListener(
                    "geoleaf:basemap:change",
                    this._externalHandler as EventListener
                );
            }
            this._externalHandler = (e: CustomEvent<{ key?: string }>) => {
                try {
                    if (e?.detail?.key) {
                        select.value = e.detail.key;
                    }
                } catch {
                    // ignore
                }
            };
            document.addEventListener(
                "geoleaf:basemap:change",
                this._externalHandler as EventListener
            );
        }
    },

    destroy() {
        if (this._unsubscribeActiveKey) {
            this._unsubscribeActiveKey();
            delete this._unsubscribeActiveKey;
        }
        if (this._externalHandler) {
            document.removeEventListener(
                "geoleaf:basemap:change",
                this._externalHandler as EventListener
            );
            // `delete`, not `= undefined`: "no handler" is the ABSENCE of the property, which is
            // what the `if (this._externalHandler)` guard above tests for.
            delete this._externalHandler;
        }
    },
};

const BasemapSelector = _LayerManagerBasemapSelector;

// Self-register the teardown so Core.destroy() detaches the document-level
// `geoleaf:basemap:change` listener `_attachExternalListener` installs. Mirrors
// `shared.ts` — without it, `destroy()` had no caller and every create/destroy
// cycle left one more listener on `document`.
registerLifecycleTeardown(() => BasemapSelector.destroy());

export { BasemapSelector };
