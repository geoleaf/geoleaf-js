/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * The taxonomy fields of the filter, taken from the taxonomies of the profile.
 *
 * A taxonomy already says which layers it serves and which columns it reads: the filter asks it
 * instead of having the profile write the same thing twice. A taxonomy no field names gets a
 * field of its own; a field that names one may leave out what the taxonomy knows.
 */

import { getGeoLeaf } from "../../utils/general/geoleaf-global.js";
import { getLabel } from "../../utils/i18n/i18n.js";
import type { TaxonomyBinding } from "../taxonomy/types.js";
import type { FilterConfig, FilterFieldDescriptor } from "./types.js";

/** The bindings of the profile; none without the capability, or when it is switched off. */
function _bindings(): TaxonomyBinding[] {
    return getGeoLeaf()?.Taxonomy?.getBindings?.() ?? [];
}

/** What the taxonomy knows of a field, under what the profile wrote. */
function _complete(
    field: FilterFieldDescriptor,
    bindings: readonly TaxonomyBinding[]
): FilterFieldDescriptor {
    const own = bindings.filter((b) => b.ref === field.taxonomyRef);
    const first = own.find((b) => field.field === undefined || b.categoryField === field.field);
    if (!first) return field;
    const alike = own.filter((b) => b.categoryField === first.categoryField);
    const label = field.label ?? first.label;
    return {
        ...field,
        ...(label !== undefined && { label }),
        field: field.field ?? first.categoryField,
        ...(field.subField === undefined &&
            field.field === undefined &&
            first.subCategoryField !== undefined && { subField: first.subCategoryField }),
        layers: field.layers ?? alike.flatMap((b) => b.layers),
    };
}

/** The field of a taxonomy the profile gave none. */
function _derive(binding: TaxonomyBinding, rank: number): FilterFieldDescriptor {
    return {
        id: rank === 0 ? `taxonomy-${binding.ref}` : `taxonomy-${binding.ref}-${rank + 1}`,
        kind: "taxonomy",
        taxonomyRef: binding.ref,
        label: binding.label ?? getLabel("ui.filter_panel.categories"),
        field: binding.categoryField,
        ...(binding.subCategoryField !== undefined && { subField: binding.subCategoryField }),
        layers: [...binding.layers],
    };
}

/**
 * The fields to offer: those the profile declares, then one for each taxonomy it leaves out.
 *
 * @param config - The `modules.filter` block, as written.
 * @returns The fields. `autoTaxonomies: false` keeps the declared ones only.
 */
export function resolveFilterFields(config: FilterConfig): FilterFieldDescriptor[] {
    const bindings = _bindings();
    const declared = (config.fields ?? []).map((field) =>
        field.kind === "taxonomy" ? _complete(field, bindings) : field
    );
    if (config.autoTaxonomies === false) return declared;
    const named = new Set(declared.map((field) => field.taxonomyRef));
    const ranks = new Map<string, number>();
    const derived = bindings
        .filter((binding) => !named.has(binding.ref))
        .map((binding) => {
            const rank = ranks.get(binding.ref) ?? 0;
            ranks.set(binding.ref, rank + 1);
            return _derive(binding, rank);
        });
    return [...declared, ...derived];
}
