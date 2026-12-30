/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * The fields worth showing now: those that can act on a layer of the current map.
 *
 * A profile declares its filters once for all its maps. Offered where none of their layers is
 * shown, they do nothing, and nothing says so. A field is therefore shown when a layer it filters
 * is on the map and carries what it reads; its choices are those the entities really bear.
 */

import { GeoJSONCore } from "../../kernel/geojson/index.js";
import { distinctFieldValues, getFieldValue, fieldAppliesToLayer } from "./engine/index.js";
import type { ActiveField, FeatureLike } from "./engine/types.js";
import type { FieldOptions, FieldView } from "./panel/render.js";
import { resolveFieldOptions } from "./taxonomy-options.js";
import type { FilterConfig, FilterFieldDescriptor } from "./types.js";

/** The part of a layer entry read here. */
interface LayerLike {
    id?: string;
    visible?: boolean;
    features?: FeatureLike[];
    _visibility?: { logicalState?: boolean };
}

/** The kernel, as it answers. */
interface LayerStore {
    getAllLayers?(): { id?: string }[];
    getLayerById?(layerId: string): LayerLike | null | undefined;
}

const layerStore = GeoJSONCore as LayerStore;

type Category = NonNullable<FieldOptions["categories"]>[string];

/**
 * Whether a layer is shown — its logical state, set by the user or the theme, not the zoom
 * window: the rule the kernel's shown counts follow. An unknown layer counts as shown.
 *
 * @param layerId - The layer.
 */
export function isLayerShown(layerId: string): boolean {
    const entry = layerStore.getLayerById?.(layerId);
    return entry?._visibility?.logicalState ?? entry?.visible !== false;
}

/** Whether the data store holds a layer. What the core draws over one is on the map alone. */
export function isLayerStored(layerId: string): boolean {
    return !layerStore.getLayerById || layerStore.getLayerById(layerId) != null;
}

/** The entities of every layer shown, by layer; `null` when the kernel cannot tell. */
function _shownFeatures(): Map<string, FeatureLike[]> | null {
    const store = layerStore;
    if (!store.getAllLayers || !store.getLayerById) return null;
    const shown = new Map<string, FeatureLike[]>();
    for (const { id } of store.getAllLayers()) {
        const features = id === undefined ? undefined : store.getLayerById(id)?.features;
        if (id !== undefined && features && isLayerShown(id)) shown.set(id, features);
    }
    return shown;
}

/** Whether one of these entities carries a value to test. */
function _carries(field: FilterFieldDescriptor, features: readonly FeatureLike[]): boolean {
    const names = field.kind === "text" ? (field.searchFields ?? []) : [field.field ?? ""];
    return features.some((feature) =>
        names.some((name) => {
            const value = getFieldValue(feature, name);
            return value !== null && value !== "";
        })
    );
}

/** What a field is judged on: the entities of the layers it filters, and what is chosen now. */
interface Reach {
    readonly features: FeatureLike[];
    /** The values chosen, in lower case. */
    readonly chosen: ReadonlySet<string>;
    /** Whether the user has set this field: it then stays, whatever the entities bear. */
    readonly isHeld: boolean;
}

/**
 * The categories the entities bear, with the sub-categories they bear, in the profile's order.
 * One that is chosen stays: panning a layer loaded by extent must not undo a choice.
 */
function _borneCategories(
    tree: Record<string, Category>,
    field: FilterFieldDescriptor,
    { features, chosen }: Reach
): Record<string, Category> {
    const read = (name: string | undefined): Set<string> =>
        new Set([
            ...distinctFieldValues(name ?? "", features).map((v) => v.toLowerCase()),
            ...chosen,
        ]);
    const values = read(field.field);
    const subValues = read(field.subField);
    return Object.fromEntries(
        Object.entries(tree).flatMap(([id, category]): [string, Category][] => {
            const subcategories = Object.fromEntries(
                Object.entries(category.subcategories ?? {}).filter(([subId]) =>
                    subValues.has(subId.toLowerCase())
                )
            );
            if (!values.has(id.toLowerCase()) && Object.keys(subcategories).length === 0) return [];
            return [[id, { ...category, subcategories }]];
        })
    );
}

/** How many different selections a tree offers: a single one would sort nothing. */
function _countChoices(tree: Record<string, Category>): number {
    return Object.values(tree).reduce(
        (sum, { subcategories }) => sum + Math.max(1, Object.keys(subcategories ?? {}).length),
        0
    );
}

/** The values of a tag field that the entities bear, or that are chosen. */
function _borneTags(field: FilterFieldDescriptor, { features, chosen }: Reach): string[] {
    const borne = distinctFieldValues(field.field ?? "", features, true);
    if (Array.isArray(field.options)) {
        return field.options.filter((v) => borne.includes(v) || chosen.has(v.toLowerCase()));
    }
    const known = new Set(borne.map((v) => v.toLowerCase()));
    return [...borne, ...[...chosen].filter((v) => !known.has(v))];
}

/** What a field can do on the entities it reaches: itself and its choices, or `null`. */
function _view(
    field: FilterFieldDescriptor,
    options: FieldOptions,
    reach: Reach
): FieldView | null {
    if (field.kind === "taxonomy") {
        const categories = _borneCategories(options.categories ?? {}, field, reach);
        const isUseful = reach.isHeld || _countChoices(categories) > 1;
        return isUseful ? { field, options: { categories } } : null;
    }
    if (field.kind === "tag") {
        const values = _borneTags(field, reach).map((value) => ({ value }));
        return values.length > 0 ? { field, options: { values } } : null;
    }
    return reach.isHeld || _carries(field, reach.features) ? { field, options } : null;
}

/**
 * The fields to show on the current map, each with its choices.
 *
 * @param config - The filter configuration, its fields resolved.
 * @param active - The choices to keep offering while a layer they filter is shown, even when no
 *   entity bears them for now. None on a change of map: only what is useful there stays.
 * @returns The fields, in order. All of them, with every choice the profile declares, when the
 *   kernel cannot say what is shown.
 */
export function resolveShownFields(
    config: FilterConfig,
    active: readonly ActiveField[] = []
): FieldView[] {
    const options = resolveFieldOptions(config);
    const shown = _shownFeatures();
    const held = new Map(
        active.map(({ descriptor, values }) => [
            descriptor.id,
            new Set((values ?? []).map((v) => v.toLowerCase())),
        ])
    );
    return (config.fields ?? []).flatMap((field) => {
        const own = options[field.id] ?? {};
        // An area is drawn on the map: it needs no value on the entities.
        if (!shown || field.kind === "proximity") return [{ field, options: own }];
        const layers = [...shown].filter(([layerId]) => fieldAppliesToLayer(field, layerId));
        if (layers.length === 0) return [];
        const chosen = held.get(field.id);
        const view = _view(field, own, {
            features: layers.flatMap(([, features]) => features),
            chosen: chosen ?? new Set(),
            isHeld: chosen !== undefined,
        });
        return view ? [view] : [];
    });
}
