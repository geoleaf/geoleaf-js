/*!
 * @geoleaf/profile-kit — the values a key can be offered
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Which keys of a layer name an attribute, and how the map reads that name. Two forms coexist,
 * and a suggestion in the wrong one would name a field the map never finds:
 *
 * - the popup, the side panel and the table read a path from the feature's root, so their keys
 *   are written `properties.<name>`;
 * - the layer search, the labels, a graduated block and a style rule read the attribute itself —
 *   a rule strips one leading `properties.`, the others do not — so theirs take the bare name.
 *
 * The names come from the inspector: a suggestion, never a constraint — any text stays accepted,
 * since a layer whose data is remote has no inspected attribute at all.
 *
 * One key is offered something else: the action of a card's button, which a plugin answers by its
 * identifier. The schema leaves it free, as a host may listen for its own, so a misspelled one
 * draws a button that does nothing and no validation says so.
 */

import { layerAssets } from "./commands/source.js";
import type { ProfileDraft } from "./draft.js";
import { readSummary } from "./inspect.js";
import { LAYERS_DIR } from "./paths.js";

/** Keys read from the feature's root. */
const ROOTED = new Set([
    "attributes.titleField",
    "attributes.fields[].field",
    "table.columns[].field",
    "table.searchFields",
    "table.defaultSort.field",
]);

/** Keys read among the feature's attributes. */
const BARE = new Set([
    "searchable.fields",
    "label.field",
    "classes.field",
    "styleRules[].when.field",
]);

/** The key that names the action of a card's button. */
const ACTION_KEY = "attributes.fields[].options.actionId";

/** The actions GeoLeaf's own plugins answer from a card. */
const PLUGIN_ACTIONS: readonly string[] = [
    "elevation-profile.open",
    "routing.destination",
    "routing.circuit",
    "routing.gpx",
];

/**
 * The names to offer a key, in the form the map reads for it.
 *
 * @param key - The descriptor key, `[]` standing for each element of a collection.
 * @param names - The attribute names the inspector kept.
 * @returns The suggestions, or `null` for a key that names neither an attribute nor an action.
 * @example
 * fieldSuggestions("attributes.titleField", ["nom"]); // → ["properties.nom"]
 * fieldSuggestions("label.field", ["nom"]); // → ["nom"]
 */
export function fieldSuggestions(key: string, names: readonly string[]): string[] | null {
    if (ROOTED.has(key)) return names.map((name) => `properties.${name}`);
    if (BARE.has(key)) return [...names];
    if (key === ACTION_KEY) return [...PLUGIN_ACTIONS];
    return null;
}

/**
 * The attribute names the inspector kept for the layer a file belongs to.
 *
 * @param draft - The current draft.
 * @param path - A file of the draft.
 * @returns The names, empty for a file outside a layer or a layer with no inspected data.
 */
export function layerFieldNames(draft: ProfileDraft, path: string): string[] {
    const [top, layerId] = path.split("/");
    if (top !== LAYERS_DIR || !layerId) return [];
    for (const asset of layerAssets(draft, layerId)) {
        const summary = readSummary(asset.summary);
        if (summary) return summary.fields.map((field) => field.name);
    }
    return [];
}
