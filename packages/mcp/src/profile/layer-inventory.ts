/*!
 * @geoleaf/mcp — what the layers of a profile hold
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The layers of a profile, their properties and their cards, for a conversation that did not write
 * them. The tools that change a layer ask for its identifier, and `set_fields` replaces a whole card:
 * without this list a model guesses the first, and loses what the second showed.
 */

import {
    type JsonObject,
    type JsonValue,
    type ProfileDraft,
    isJsonObject,
    layerIds,
    sourceKindOf,
} from "@geoleaf/profile-kit";

import { boundedText, safeText } from "../net/sniff.js";
import type { ToolJson } from "../tool.js";
import { dataFieldNames, heldFields, knownFields } from "./attribute-fields.js";
import { layerConfig } from "./open-profile.js";

/** Layers described by one answer; the others are counted. */
const MAX_LAYERS = 30;

/** Fields of one card described; a card written by `set_fields` holds fewer. */
const MAX_CARD_FIELDS = 40;

/** The longest text quoted from the profile, a label or a property name. */
const MAX_TEXT = 120;

const PROPERTY_PATH = "properties.";

/** A text of the profile, cleaned and bounded, under its key; nothing when there is none. */
function textAt(key: string, value: JsonValue | undefined): Record<string, string> {
    return typeof value === "string" && value.trim() !== ""
        ? { [key]: boundedText(value.trim(), MAX_TEXT) }
        : {};
}

/** The property a field reads, without the path the card writes it under. */
function propertyOf(value: JsonValue | undefined): JsonValue | undefined {
    return typeof value === "string" && value.startsWith(PROPERTY_PATH)
        ? value.slice(PROPERTY_PATH.length)
        : value;
}

/** One fact of a card, with the keys `set_fields` takes. */
function factJson(field: JsonObject): ToolJson {
    const display = isJsonObject(field["display"]) ? field["display"] : {};
    const presentation = isJsonObject(display["presentation"]) ? display["presentation"] : {};
    const options = isJsonObject(field["options"]) ? field["options"] : {};
    const surfaces = Array.isArray(display["surfaces"]) ? display["surfaces"] : [];
    return {
        ...textAt("name", propertyOf(field["field"])),
        ...textAt("label", field["label"]),
        ...textAt("widget", field["widget"]),
        ...textAt("unit", options["suffix"]),
        surfaces: surfaces.filter((s) => typeof s === "string").map(safeText),
        ...(typeof presentation["label"] === "boolean" ? { showLabel: presentation["label"] } : {}),
        ...textAt("emptyText", display["emptyText"]),
    };
}

/** One layer: its name, its kind of source, its properties when known, and its card. */
function layerJson(draft: ProfileDraft, id: string): ToolJson {
    const config = layerConfig(draft, id);
    const attributes = config["attributes"];
    const title = isJsonObject(attributes) ? attributes["titleField"] : undefined;
    const known = knownFields(draft, id);
    // The title is a field of the card too: `set_fields` takes it apart.
    const facts = heldFields(attributes).filter(
        (field) => title === undefined || propertyOf(field["field"]) !== propertyOf(title)
    );
    return {
        layer: safeText(id),
        ...textAt("label", config["label"]),
        source: sourceKindOf(config),
        ...(known === null ? {} : { dataFields: dataFieldNames(known) }),
        ...textAt("title", propertyOf(title)),
        fields: facts.slice(0, MAX_CARD_FIELDS).map(factJson),
        ...(facts.length > MAX_CARD_FIELDS
            ? { fieldsOmitted: facts.length - MAX_CARD_FIELDS }
            : {}),
    };
}

/**
 * Describes the layers of a profile.
 *
 * @param draft - The opened profile.
 * @returns `layers`, in the order of the profile, and `layersOmitted` past thirty. `dataFields` is
 *   left out when the properties cannot all be known, as with linked data.
 */
export function layersJson(draft: ProfileDraft): Record<string, ToolJson> {
    const ids = layerIds(draft);
    return {
        layers: ids.slice(0, MAX_LAYERS).map((id) => layerJson(draft, id)),
        ...(ids.length > MAX_LAYERS ? { layersOmitted: ids.length - MAX_LAYERS } : {}),
    };
}

/** The identifiers of a profile's layers, bounded, for a refusal that names a layer it lacks. */
export function layerNames(draft: ProfileDraft): string[] {
    return layerIds(draft).slice(0, MAX_LAYERS).map(safeText);
}
