/*!
 * @geoleaf-plugins/editor — Layer target dropdown
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

import type { EditorConfig } from "../types.js";
import { _el, _getLabel, _notify } from "../internal.js";
import { storageFacade } from "../persistence/storage-seam.js";
import { getEditableLayers } from "../config.js";

/** Numbers each menu's id. The prefix is this plugin's own: no other bundle writes it. */
let _seq = 0;

/**
 * Says that captures on this layer will not be sent, when the core refuses its write address.
 *
 * 🛑 Said when the layer is CHOSEN, not when the capture is sent: the core judges the address
 * at each pass and sets the capture aside, which the user learned at synchronisation — after
 * the work. The capture stays possible: it is held on the device, and leaves once the
 * profile's address is corrected and the entry requeued.
 *
 * @param layerId - The layer the form now targets, or `""` while none is chosen.
 */
function _warnIfWriteRefused(layerId: string): void {
    if (!layerId) return;
    const refusal = storageFacade()?.getWriteAddressRefusal?.(layerId) ?? null;
    if (refusal) _notify("warn", _getLabel("editor.modal.layer.writeRefused"));
}

interface LayerDropdown {
    /** .gl-form-field wrapper containing the label + select. */
    el: HTMLElement;
    getValue(): string | null;
    setValue(layerId: string): void;
    destroy(): void;
}

/**
 * Creates a layer-target `<select>` pre-filtered to editable layers.
 * Pass `geometryType` to further restrict by compatible geometry types.
 */
export function createLayerDropdown(cfg: EditorConfig, geometryType?: string): LayerDropdown {
    const layers = getEditableLayers(geometryType);

    const wrapper = _el("div", "gl-form-field gl-form-modal__layer");
    const label = _el("label", "gl-form-label");
    label.textContent = _getLabel("editor.modal.layer.dropdown");

    const select = _el("select", "gl-form-input");
    // Tied to its label, which a screen reader then says on the menu: it was a label of nothing.
    select.id = `gl-editor-layer-select-${++_seq}`;
    label.htmlFor = select.id;

    if (layers.length === 0) {
        const opt = _el("option");
        opt.textContent = _getLabel("editor.modal.layer.noLayer");
        opt.value = "";
        opt.disabled = true;
        select.appendChild(opt);
    } else {
        // With several compatible layers, show an unselectable placeholder first
        // so no form loads until the user picks a layer (value === '').
        if (layers.length > 1) {
            const placeholder = _el("option");
            placeholder.textContent = _getLabel("editor.modal.layer.placeholder");
            placeholder.value = "";
            placeholder.disabled = true;
            placeholder.selected = true;
            select.appendChild(placeholder);
        }

        layers.forEach((layer) => {
            const opt = _el("option");
            opt.value = layer.id;
            opt.textContent = layer.label ?? layer.id;
            select.appendChild(opt);
        });

        // Pre-selection priority: explicit defaultLayer, else the single layer.
        if (cfg.defaultLayer && layers.some((l) => l.id === cfg.defaultLayer)) {
            select.value = cfg.defaultLayer;
        } else if (layers.length === 1) {
            const [only] = layers;
            if (only) select.value = only.id;
        }
    }

    // The menu is bounded in width beside the form's title, so a long layer name is cut by the
    // select's own box: its title carries the chosen layer's full label — none while the prompt
    // shows. Kept in step on a pick and on `setValue()`, which fires no `change`.
    const syncTitle = (): void => {
        const chosen = select.value ? select.selectedOptions[0] : undefined;
        select.title = chosen?.textContent ?? "";
    };
    syncTitle();
    select.addEventListener("change", syncTitle);
    _warnIfWriteRefused(select.value);
    select.addEventListener("change", () => _warnIfWriteRefused(select.value));

    wrapper.appendChild(label);
    wrapper.appendChild(select);

    return {
        el: wrapper,
        getValue(): string | null {
            return select.value || null;
        },
        setValue(layerId: string): void {
            if (Array.from(select.options).some((o) => o.value === layerId)) {
                const changed = select.value !== layerId;
                select.value = layerId;
                syncTitle();
                // Not said twice for a layer already chosen — and said at creation for it.
                if (changed) _warnIfWriteRefused(layerId);
            }
        },
        destroy(): void {
            wrapper.remove();
        },
    };
}
