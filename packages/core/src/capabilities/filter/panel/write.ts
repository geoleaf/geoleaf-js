/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Filter panel — control writer (S13).
 *
 * The inverse of `panel/state.ts::readActiveFilter`: reflects a serialised filter
 * state onto the mounted panel controls (text inputs, taxonomy tree checkboxes, tag
 * badges, range slider, boolean checkbox). Replaces the former permalink
 * **ghost-injection** (hidden fake inputs) with a direct write on the real controls.
 * Iterates over `config.fields` (trusted ids) rather than the serialised ids
 * (URL-sourced) so no untrusted value ever reaches a CSS selector; a taxonomy
 * `subValues` is compared with the attributes read off the checkboxes, never
 * interpolated into a selector.
 *
 * For a taxonomy, a state carrying `subValues` is restored exactly. A flat one — no
 * sub-category checked, an earlier version, a permalink — cannot tell apart two
 * checkboxes carrying the same id (a sub-category listed under two categories, or a
 * sub-category and a category sharing an id) and checks all of them, as it always did.
 *
 * It also writes the panel's status line, which says when an application kept no feature
 * (`writePanelMatchStatus`).
 */

import { getActiveLang, getLabel } from "../../../utils/i18n/i18n.js";
import { normalizeSubValues } from "../serialize.js";
import { FilterPanelProximity } from "./proximity/proximity.js";
import { forgetPending } from "../pending-state.js";
import type {
    FilterConfig,
    SerializedFilterField,
    SerializedFilterState,
    TaxonomySubValue,
} from "../types.js";

/**
 * Writes `state` onto the panel controls. The panel is assumed freshly rendered
 * (permalink restore) — fields absent from `state` are left cleared.
 */
export function writePanelControls(
    panel: HTMLElement | null,
    state: SerializedFilterState,
    config: FilterConfig
): void {
    if (!panel) return;
    const byId = new Map((state.fields ?? []).map((f) => [f.id, f]));
    for (const descriptor of config.fields ?? []) {
        const group = panel.querySelector<HTMLElement>(
            `[data-gl-filter-id="${CSS.escape(descriptor.id)}"]`
        );
        if (!group) continue;
        const sf = byId.get(descriptor.id);
        switch (descriptor.kind) {
            case "text":
                _writeText(group, sf);
                break;
            case "taxonomy":
                _writeTaxonomy(group, sf);
                break;
            case "tag":
                _writeTag(group, sf);
                break;
            case "range":
                _writeRange(group, sf);
                break;
            case "boolean":
                _writeBoolean(group, sf);
                break;
            // `proximity` is on the map: `writeProximity`.
            default:
                break;
        }
    }
}

/**
 * Places the area a state carries, or takes away the one it does not. Apart from the controls:
 * it is on the map, whether the panel is mounted or not.
 */
export function writeProximity(state: SerializedFilterState, config: FilterConfig): void {
    if (!config.fields?.some(({ kind }) => kind === "proximity")) return;
    const area = (state.fields ?? []).find(({ kind }) => kind === "proximity")?.proximity;
    if (area) FilterPanelProximity.placeProximity(area.center, area.radiusKm);
    else FilterPanelProximity.resetProximity();
}

/** Shows « Clear all » while there is something to clear. */
export function writePanelClear(panel: HTMLElement | null, isActive: boolean): void {
    const button = panel?.querySelector<HTMLElement>("[data-gl-action='filter-clear']");
    if (button) button.hidden = !isActive;
}

function _writeText(group: HTMLElement, sf: SerializedFilterField | undefined): void {
    const input = group.querySelector<HTMLInputElement>("input[type='text']");
    if (input) input.value = sf?.text ?? "";
}

function _writeTaxonomy(group: HTMLElement, sf: SerializedFilterField | undefined): void {
    const values = new Set(sf?.values ?? []);
    // Without a usable `subValues`, `values` decides alone, as it always did. With it, a
    // sub-category also needs its (category, sub-category) pair listed, and a category is
    // read from `values` minus `subValues` (counted with multiplicity), so a sub-category id
    // equal to a category id does not check that category. Categories that have
    // sub-categories are re-derived by the tri-state either way.
    const subValues = normalizeSubValues(sf?.subValues);
    const pairs = subValues.length ? _pairsByCategory(subValues) : null;
    const categories = pairs ? _categoryIds(sf?.values ?? [], subValues) : values;
    group
        .querySelectorAll<HTMLInputElement>("input.gl-filter-tree__checkbox--category")
        .forEach((el) => {
            el.checked = categories.has(el.value);
        });
    group
        .querySelectorAll<HTMLInputElement>("input.gl-filter-tree__checkbox--subcategory")
        .forEach((el) => {
            const sub = el.getAttribute("data-gl-filter-subcategory-id");
            const category = el.getAttribute("data-gl-filter-category-id") ?? "";
            el.checked =
                sub != null &&
                values.has(sub) &&
                (pairs === null || pairs.get(category)?.has(sub) === true);
        });
    _recomputeTristate(group);
}

/** Category id → the sub-category ids `subValues` lists under it. */
function _pairsByCategory(subValues: TaxonomySubValue[]): Map<string, Set<string>> {
    const pairs = new Map<string, Set<string>>();
    for (const { value, category } of subValues) {
        const subs = pairs.get(category) ?? new Set<string>();
        subs.add(value);
        pairs.set(category, subs);
    }
    return pairs;
}

/** The checked category ids of a taxonomy state: `values` minus one occurrence per `subValues` entry. */
function _categoryIds(values: readonly string[], subValues: TaxonomySubValue[]): Set<string> {
    const left = new Map<string, number>();
    for (const v of values) left.set(v, (left.get(v) ?? 0) + 1);
    for (const { value } of subValues) {
        const n = left.get(value) ?? 0;
        if (n > 1) left.set(value, n - 1);
        else left.delete(value);
    }
    return new Set(left.keys());
}

/** Restores the parent category tri-state (checked / indeterminate) after a write. */
function _recomputeTristate(group: HTMLElement): void {
    group.querySelectorAll(".gl-filter-tree__item--category").forEach((item) => {
        const parent = item.querySelector<HTMLInputElement>(".gl-filter-tree__checkbox--category");
        const subs = Array.from(
            item.querySelectorAll<HTMLInputElement>(".gl-filter-tree__checkbox--subcategory")
        );
        if (!parent || subs.length === 0) return;
        const checked = subs.filter((s) => s.checked).length;
        parent.checked = checked === subs.length;
        parent.indeterminate = checked > 0 && checked < subs.length;
    });
}

function _writeTag(group: HTMLElement, sf: SerializedFilterField | undefined): void {
    const values = new Set(sf?.values ?? []);
    group.querySelectorAll<HTMLElement>(".gl-filter-panel__tag-badge").forEach((badge) => {
        const v = badge.getAttribute("data-tag-value");
        const selected = v != null && values.has(v);
        badge.classList.toggle("gl-is-selected", selected);
        // The state a screen reader reads must move with the painted one.
        badge.setAttribute("aria-pressed", String(selected));
    });
}

/** Whether a slider sets the UPPER bound of a two-bound range (`bounds: "both"`). */
function _isUpperBound(input: HTMLInputElement): boolean {
    return input.dataset["glRangeBound"] === "max";
}

/** The value at which a slider constrains nothing: its end of the domain. */
function _openValue(input: HTMLInputElement): string {
    return _isUpperBound(input) ? input.max || "100" : input.min || "0";
}

/** Sets a slider and the value shown beside it — the two must never disagree. */
function _setSlider(input: HTMLInputElement, value: string): void {
    input.value = value;
    const shown = input.parentElement?.querySelector(".gl-filter-panel__range-value");
    if (shown) shown.textContent = input.value;
}

function _writeRange(group: HTMLElement, sf: SerializedFilterField | undefined): void {
    group.querySelectorAll<HTMLInputElement>("input[type='range']").forEach((input) => {
        const bound = _isUpperBound(input) ? sf?.range?.max : sf?.range?.min;
        _setSlider(input, typeof bound === "number" ? String(bound) : _openValue(input));
    });
}

function _writeBoolean(group: HTMLElement, sf: SerializedFilterField | undefined): void {
    const input = group.querySelector<HTMLInputElement>("input[type='checkbox']");
    if (input) input.checked = sf?.bool === true;
}

/** What one application of the filter kept, counted over the layers it judged. */
export interface FilterMatchStats {
    /**
     * Features the filter judged — every shown layer holding features in memory that at least
     * one active field applies to.
     */
    total: number;
    /** Features the predicate kept. */
    visible: number;
}

/**
 * Says in the panel what the last application of the filter kept.
 *
 * Writes `ui.filter_panel.match_count` — « N of M features match » — when features were judged
 * and some were kept, `ui.filter_panel.no_match` when none was, and empties it otherwise —
 * including when nothing was judged
 * (`total === 0`: no layer loaded, or only vector-tile layers, which the filter does not reach),
 * since the filter is then not what leaves the map empty. Missing stats empty it too: the kernel
 * seam is absent, or no filter is active — the callers pass `null` then, so a reset panel stays
 * as silent as a panel just opened.
 *
 * Only the text changes: the status line is a live region rendered once with the panel, and a
 * region inserted or unhidden at the moment its text arrives is not reliably announced.
 *
 * @param panel - The mounted filter panel, or `null` (nothing is written).
 * @param stats - The counts of the application that just ran, or `null` / `undefined` when
 *   none are known.
 */
export function writePanelMatchStatus(
    panel: HTMLElement | null,
    stats: FilterMatchStats | null | undefined
): void {
    const status = panel?.querySelector<HTMLElement>(".gl-filter-panel__status");
    if (!status) return;
    if (stats == null || !(stats.total > 0)) {
        status.textContent = "";
        return;
    }
    if (stats.visible === 0) {
        status.textContent = getLabel("ui.filter_panel.no_match");
        return;
    }
    // Decided 02/12/2026: the panel says how many remain, not only when none does — a filter
    // that acted (≈ 10 800 → ≈ 2 500 rendered) said nothing at all. Digits of the active language.
    const lang = getActiveLang();
    const total = stats.total.toLocaleString(lang);
    status.textContent =
        stats.visible === 1
            ? getLabel("ui.filter_panel.match_count_one", total)
            : getLabel("ui.filter_panel.match_count", stats.visible.toLocaleString(lang), total);
}

/** Clears every control of the panel back to its unconstrained state (reset). */
function resetPanelControls(panel: HTMLElement | null): void {
    if (!panel) return;
    panel
        .querySelectorAll<HTMLInputElement>("input[type='checkbox'], input[type='radio']")
        .forEach((el) => {
            el.checked = false;
            el.indeterminate = false;
        });
    panel.querySelectorAll<HTMLInputElement>("input[type='text']").forEach((el) => {
        el.value = "";
    });
    // Each slider back to ITS end of the domain — the upper bound of a two-bound range opens
    // at the maximum — and the value shown beside it with it: it used to keep the old one.
    panel.querySelectorAll<HTMLInputElement>("input[type='range']").forEach((el) => {
        _setSlider(el, _openValue(el));
    });
    panel.querySelectorAll(".gl-filter-panel__tag-badge.gl-is-selected").forEach((el) => {
        el.classList.remove("gl-is-selected");
        el.setAttribute("aria-pressed", "false");
    });
}

/**
 * Resets the whole filter, not only the panel: its controls, the area placed on the map, and what
 * a link asked for that no control shows yet. The one reset path of the façade's `reset()` and of
 * « Clear all », so the two cannot drift apart.
 *
 * @param panel - The mounted filter panel, or `null` — the rest is reset either way.
 */
export function resetFilterControls(panel: HTMLElement | null): void {
    resetPanelControls(panel);
    forgetPending();
    FilterPanelProximity.resetProximity();
}
