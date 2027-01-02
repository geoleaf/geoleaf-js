/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Filter panel — state reader (S5, F2).
 *
 * Reads the mapping-driven panel DOM into the engine's `ActiveField[]` input, one
 * entry per constrained field (empty controls are omitted). Scoped per field group
 * (`[data-gl-filter-id]`) so several fields of the same kind coexist. Reuses the
 * existing DOM hooks (tree checkboxes, tag badges, proximity data-attributes).
 */

import type { FilterConfig, FilterFieldDescriptor, TaxonomySubValue } from "../types.js";
import type { ActiveField } from "../engine/types.js";
import { kmToMetres } from "../units.js";

/** The ids of the fields the panel shows. */
export function shownFieldIds(panelEl: HTMLElement | null): ReadonlySet<string> {
    const groups = panelEl?.querySelectorAll<HTMLElement>("[data-gl-filter-id]") ?? [];
    return new Set(Array.from(groups, (group) => group.dataset["glFilterId"] ?? ""));
}

/** Reads the panel DOM into the engine's active-field list. */
export function readActiveFilter(panelEl: HTMLElement | null, config: FilterConfig): ActiveField[] {
    const active: ActiveField[] = [];
    for (const field of config.fields ?? []) {
        if (field.kind === "proximity") {
            // The area is carried by an element of its own, so that a host page can place one
            // without the panel.
            const af = _readProximity(field);
            if (af) active.push(af);
            continue;
        }
        if (!panelEl) continue;
        const group = panelEl.querySelector<HTMLElement>(
            `[data-gl-filter-id="${CSS.escape(field.id)}"]`
        );
        if (!group) continue;
        const af = _readField(group, field);
        if (af) active.push(af);
    }
    return active;
}

function _readField(group: HTMLElement, field: FilterFieldDescriptor): ActiveField | null {
    switch (field.kind) {
        case "text":
            return _readText(group, field);
        case "taxonomy":
            return _readTaxonomy(group, field);
        case "tag":
            return _readTag(group, field);
        case "range":
            return _readRange(group, field);
        case "boolean":
            return _readBoolean(group, field);
        // `proximity` is read from its own element in readActiveFilter.
        default:
            return null;
    }
}

function _readText(group: HTMLElement, field: FilterFieldDescriptor): ActiveField | null {
    const input = group.querySelector<HTMLInputElement>("input[type='text']");
    const text = input?.value.trim() ?? "";
    return text ? { descriptor: field, text: text.toLowerCase() } : null;
}

/**
 * `values` = the checked categories, then the checked sub-categories, flat. A sub-category
 * id is unique only within its category, so each checked sub-category also yields a
 * `subValues` entry naming the category it is listed under.
 */
function _readTaxonomy(group: HTMLElement, field: FilterFieldDescriptor): ActiveField | null {
    const values: string[] = [];
    const subValues: TaxonomySubValue[] = [];
    group
        .querySelectorAll<HTMLInputElement>("input.gl-filter-tree__checkbox--category:checked")
        .forEach((el) => {
            if (el.value) values.push(el.value);
        });
    group
        .querySelectorAll<HTMLInputElement>("input.gl-filter-tree__checkbox--subcategory:checked")
        .forEach((el) => {
            const sub = el.getAttribute("data-gl-filter-subcategory-id");
            if (!sub) return;
            // Pushed with its `values` twin under the same guard, never deduplicated: the
            // checked categories are exactly `values` minus these entries.
            values.push(sub);
            const category = el.getAttribute("data-gl-filter-category-id") ?? "";
            subValues.push({ value: sub, category });
        });
    if (!values.length) return null;
    const af: ActiveField = { descriptor: field, values };
    if (subValues.length) af.subValues = subValues;
    return af;
}

function _readTag(group: HTMLElement, field: FilterFieldDescriptor): ActiveField | null {
    const values: string[] = [];
    group.querySelectorAll(".gl-filter-panel__tag-badge.gl-is-selected").forEach((badge) => {
        const v = badge.getAttribute("data-tag-value");
        if (v) values.push(v);
    });
    return values.length ? { descriptor: field, values } : null;
}

/** A slider's value, or `null` when it holds none that reads as a number. */
function _sliderValue(input: HTMLInputElement | null): number | null {
    if (!input || input.value === "") return null;
    const value = Number(input.value);
    return Number.isNaN(value) ? null : value;
}

/**
 * Reads a `range` control: the lower bound from its one slider, and the upper bound from the
 * second when the descriptor declared `bounds: "both"` (`data-gl-range-bound="max"`).
 *
 * A slider left at the END of its domain constrains nothing — the lower one at the minimum,
 * the upper one at the maximum — so only a bound the user moved is in the result.
 */
function _readRange(group: HTMLElement, field: FilterFieldDescriptor): ActiveField | null {
    const upper = group.querySelector<HTMLInputElement>(
        "input[type='range'][data-gl-range-bound='max']"
    );
    const lower = group.querySelector<HTMLInputElement>(
        "input[type='range']:not([data-gl-range-bound='max'])"
    );
    const range: { min?: number; max?: number } = {};

    const low = _sliderValue(lower);
    const floor = lower && lower.min !== "" ? Number(lower.min) : 0;
    if (low !== null && low > floor) range.min = low;

    const high = _sliderValue(upper);
    const ceiling = upper && upper.max !== "" ? Number(upper.max) : 100;
    if (high !== null && high < ceiling) range.max = high;

    if (range.min === undefined && range.max === undefined) return null;
    return { descriptor: field, range };
}

function _readBoolean(group: HTMLElement, field: FilterFieldDescriptor): ActiveField | null {
    const input = group.querySelector<HTMLInputElement>("input[type='checkbox']");
    return input?.checked ? { descriptor: field, bool: true } : null;
}

function _readProximity(field: FilterFieldDescriptor): ActiveField | null {
    const src = _activeToolbar();
    if (!src) return null;
    const lat = parseFloat(src.getAttribute("data-proximity-lat") ?? "");
    const lng = parseFloat(src.getAttribute("data-proximity-lng") ?? "");
    const radiusKm = parseFloat(src.getAttribute("data-proximity-radius") ?? "");
    if (Number.isNaN(lat) || Number.isNaN(lng) || Number.isNaN(radiusKm)) return null;
    // The wrapper carries the radius in km (slider/config unit), but the engine
    // predicate compares against `haversine` **metres** (as the drawn circle uses
    // `km * 1000` metres) — convert here so features inside the circle actually pass.
    return {
        descriptor: field,
        proximity: { center: { lat, lng }, radius: kmToMetres(radiusKm) },
    };
}

/** The element that carries the area, when one is placed. */
function _activeToolbar(): HTMLElement | null {
    if (typeof document === "undefined") return null;
    const toolbar = document.getElementById("gl-proximity-toolbar-wrapper");
    return toolbar?.getAttribute("data-proximity-active") === "true" ? toolbar : null;
}
