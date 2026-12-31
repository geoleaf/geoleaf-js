/*!
 * @geoleaf/mcp — the fields of a feature's card
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * What a click on a feature shows: the core draws only the fields a layer declares in its
 * `attributes` block — a title, then facts, on the tooltip, the popup and the side panel. A layer
 * that declares none answers a click with nothing, which a user reads as a broken map.
 *
 * Shared by `set_fields`, which writes the facts, and `set_circuits`, which adds buttons: each
 * keeps what the other wrote. A field names a property by the path `properties.<name>`; a name is
 * checked here before it becomes one, and one holding a dot, a control character or a prototype
 * key is refused — the path would name another property, or none.
 */

import { z } from "zod";

import {
    type JsonObject,
    type JsonValue,
    type ProfileDraft,
    isJsonObject,
    layerAssets,
    layerIds,
    readSummary,
    sourceKindOf,
} from "@geoleaf/profile-kit";

import { boundedText, hasMarkup, safeText } from "../net/sniff.js";
import { refuse, type Outcome, type ToolJson } from "../tool.js";
import { layerConfig } from "./open-profile.js";
import { isFilledAtRunTime, moduleConfig } from "./run-time-layer.js";

/** Names that would reach an object's prototype once used as a key. */
const PROTOTYPE_KEYS = new Set(["__proto__", "constructor", "prototype"]);

/**
 * A name of the data — a property, a table column — that a tool writes as a key: any text but
 * the three keys that reach an object's prototype. A column may hold a dot; it may not be one of
 * them.
 */
export const dataNameSchema = z
    .string()
    .min(1)
    .max(128)
    .refine((name) => !PROTOTYPE_KEYS.has(name), "a prototype key is not a name of the data");

/**
 * A feature property, as a tool receives it: no dot (the path would name a nested property), no
 * control nor invisible character, no prototype key, no name every object inherits (`toString`).
 */
export const fieldNameSchema = z
    .string()
    .min(1)
    .max(128)
    .regex(
        // eslint-disable-next-line no-control-regex -- the point of the check
        /^[^.\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]+$/,
        "a property name holds no dot and no control or invisible character"
    )
    .refine((name) => !PROTOTYPE_KEYS.has(name), "a prototype key is not a property name")
    // A feature without the property would read the one every object inherits: `toString`.
    .refine((name) => !(name in Object.prototype), "an inherited name is not a property name");

/**
 * Characters a shown text never needs and that change what a reader sees or a file holds: control
 * characters and line breaks, the bidirectional embeddings, overrides and isolates, and the tag
 * characters that spell invisible ASCII. Joiners and direction marks stay: scripts need them.
 */
const UNSHOWN =
    // eslint-disable-next-line no-control-regex -- the point of the check
    /[\u0000-\u001f\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069]|\uDB40[\uDC00-\uDC7F]/;

/**
 * A text the map shows as the client wrote it — a label, a title, a legend, a unit, a licence, a
 * credit: one line of plain text. Every tool takes such a text through this schema, so that none
 * writes to disk what another refuses.
 *
 * @param max - The most characters it may hold.
 * @returns The schema: 1 to `max` characters, no control or line break character, no
 *   bidirectional override, no invisible tag character, and no markup — a credit is shown as
 *   HTML by the map, where a tag would be a link or more.
 */
export const shownTextSchema = (max: number) =>
    z
        .string()
        .min(1)
        .max(max)
        .refine((text) => !UNSHOWN.test(text), "one line of plain text: no control character")
        .refine((text) => !hasMarkup(text), "plain text: no markup");

/**
 * A credit: the text a licence asks to show with the map. The map writes it into its attribution
 * as HTML, so it holds no angle bracket at all — one schema for every tool that takes a credit.
 *
 * @param max - The most characters it may hold.
 * @returns The schema of {@link shownTextSchema}, without `<` nor `>`.
 */
export const creditTextSchema = (max: number) =>
    shownTextSchema(max).refine((text) => !/[<>]/.test(text), "plain text: no angle bracket");

/** The path a field names a property by. */
export const pathOf = (property: string): string => `properties.${property}`;

/** The action a field is the button of, or `null` for any other field. */
export function actionOf(field: JsonObject): string | null {
    const options = field["options"];
    const id = isJsonObject(options) ? options["actionId"] : undefined;
    return field["widget"] === "action" && typeof id === "string" ? id : null;
}

/** The fields of an `attributes` block, objects only. */
export function heldFields(block: JsonValue | undefined): JsonObject[] {
    const fields = isJsonObject(block) ? block["fields"] : undefined;
    return Array.isArray(fields) ? fields.filter(isJsonObject) : [];
}

/** Where a title shows. */
const TITLE_SURFACES = ["tooltip", "popup", "sidepanel"] as const;

function titleField(title: string): JsonObject {
    return {
        field: pathOf(title),
        label: title,
        primitive: "string",
        widget: "text",
        display: {
            surfaces: [...TITLE_SURFACES],
            presentation: { emphasis: "title" },
        },
    };
}

/** A title field shown wherever a title shows. */
const titled = (field: JsonObject): JsonObject => onSurfaces(field, [...TITLE_SURFACES]);

/** Whether a field is written as the card's title. */
function isTitle(field: JsonObject): boolean {
    const display = field["display"];
    const presentation = isJsonObject(display) ? display["presentation"] : undefined;
    return isJsonObject(presentation) && presentation["emphasis"] === "title";
}

/** A title field turned back into an ordinary one, the rest of it kept. */
function untitled(field: JsonObject): JsonObject {
    const display = field["display"] as JsonObject;
    const { emphasis: _title, ...presentation } = display["presentation"] as JsonObject;
    return { ...field, display: { ...display, presentation } };
}

/**
 * The fields with one title, the property that names a feature: a name read from another property
 * until now becomes an ordinary field. The label already given to the property is kept.
 *
 * @param fields - The fields held.
 * @param title - The property that names a feature.
 * @returns The fields, the title first when it was not there.
 */
export function withTitle(fields: readonly JsonObject[], title: string): JsonObject[] {
    const named = (f: JsonObject): boolean => f["field"] === pathOf(title) && actionOf(f) === null;
    const held = fields.find(named);
    const isWritten = held !== undefined && isTitle(held);
    // A title the user may edit stays editable.
    const edit = held?.["edit"];
    const own = {
        ...titleField(title),
        label: held?.["label"] ?? title,
        ...(edit !== undefined ? { edit } : {}),
    };
    const others = fields.map((f) => {
        if (named(f)) return isWritten ? f : own;
        return isTitle(f) ? untitled(f) : f;
    });
    return held === undefined ? [own, ...others] : others;
}

/** What is known of a layer's embedded data; `null` when it is linked, hence not read here. */
export function embeddedSummary(
    draft: ProfileDraft,
    layer: string
): ReturnType<typeof readSummary> {
    if (sourceKindOf(layerConfig(draft, layer)) !== "file") return null;
    const read = layerAssets(draft, layer).map((asset) => readSummary(asset.summary));
    return read.find((summary) => summary !== null) ?? null;
}

/**
 * The properties of a layer's features, by name, with the type the data holds — those of its
 * embedded data, those a join adds at load time, the value of the date shown when it has a column per
 * date, and those the spatial-join plugin computes on it (as the profile kit's style check reads). `null` when they cannot all be known: a
 * linked source, empty data, or more attributes than the summary keeps.
 *
 * @param draft - The draft.
 * @param layer - The layer.
 * @returns Each name and its type (`"computed"` for a join's), or `null`.
 */
export function knownFields(draft: ProfileDraft, layer: string): Map<string, string> | null {
    const summary = embeddedSummary(draft, layer);
    if (summary === null || summary.count === 0 || summary.fieldsOmitted > 0) return null;
    const known = new Map<string, string>(summary.fields.map((f) => [f.name, f.type]));
    const join = layerConfig(draft, layer)["join"];
    const joined = isJsonObject(join) && isJsonObject(join["fields"]) ? join["fields"] : {};
    for (const name of Object.keys(joined)) known.set(name, "computed");
    const time = layerConfig(draft, layer)["time"];
    const dated = isJsonObject(time) ? time["as"] : undefined;
    if (typeof dated === "string") known.set(dated, "computed");
    const spatial = moduleConfig(draft, "spatial-join");
    const joins = spatial !== null && spatial["enabled"] !== false ? spatial["joins"] : [];
    for (const entry of Array.isArray(joins) ? joins : []) {
        if (!isJsonObject(entry) || entry["contours"] !== layer) continue;
        const aggregates = Array.isArray(entry["aggregates"]) ? entry["aggregates"] : [];
        for (const spec of aggregates) {
            const as = isJsonObject(spec) ? spec["as"] : undefined;
            if (typeof as === "string" && as !== "") known.set(as, "computed");
        }
    }
    return known;
}

/** What a click on a feature opens: the popup, or the side panel at once. */
type CardOpening = "popup" | "sidepanel";

/** The surfaces a field shows on. */
function surfacesOf(field: JsonObject): JsonValue[] {
    const display = field["display"];
    const surfaces = isJsonObject(display) ? display["surfaces"] : undefined;
    return Array.isArray(surfaces) ? surfaces : [];
}

/**
 * What a click opens with these fields: the map opens the side panel itself when no field, title
 * included, shows in the popup.
 *
 * @param fields - The fields of a card.
 * @returns `"sidepanel"` when fields show there and none in the popup, `"popup"` otherwise.
 */
export function openingOf(fields: readonly JsonObject[]): CardOpening {
    const shown = fields.flatMap(surfacesOf);
    return shown.includes("sidepanel") && !shown.includes("popup") ? "sidepanel" : "popup";
}

/**
 * The fields with none left in the popup, so that a click opens the side panel at once. One that
 * showed in the popup alone goes to the panel.
 *
 * @param fields - The fields of a card.
 * @returns The fields, the others unchanged.
 */
export function withoutPopup(fields: readonly JsonObject[]): JsonObject[] {
    return fields.map((field) => {
        const held = surfacesOf(field);
        if (!held.includes("popup")) return field;
        const surfaces = held.filter((s) => s !== "popup" && s !== "sidepanel");
        return onSurfaces(field, [...surfaces, "sidepanel"]);
    });
}

function onSurfaces(field: JsonObject, surfaces: JsonValue[]): JsonObject {
    const display = field["display"];
    return { ...field, display: { ...(isJsonObject(display) ? display : {}), surfaces } };
}

/** What a fact shows its value as, and the type of the value it reads. */
export const FACT_WIDGETS = {
    text: "string",
    longtext: "string",
    number: "number",
    metric: "number",
    date: "string",
    link: "string",
    image: "string",
    badge: "string",
    tags: "string[]",
    list: "string[]",
    gallery: "object[]",
} as const;

/** A widget a fact may use. */
type FactWidget = keyof typeof FACT_WIDGETS;

/** One fact of a card, as a tool asks for it. */
export interface Fact {
    readonly name: string;
    readonly label: string;
    readonly widget: FactWidget;
    readonly unit?: string;
    readonly surfaces?: readonly ("tooltip" | "popup" | "sidepanel")[];
    readonly showLabel?: boolean;
    readonly emptyText?: string;
}

/** A card, as a tool asks for it. */
export interface Card {
    /** The property that names a feature. */
    readonly title: string;
    /** The facts, the title left out. */
    readonly facts: readonly Fact[];
    /** What a click opens, when asked for. */
    readonly opens?: CardOpening;
}

/** How many facts a popup shows: with more, its buttons are under the fold, and nothing says so. */
export const POPUP_FACTS = 4;

/**
 * The field of one fact. Without surfaces given, the first {@link POPUP_FACTS} are in the popup
 * and the side panel, the others, any long text and any gallery in the side panel only: the
 * viewer opens from there. Its label is shown beside the value unless it is a long text: « 450 m »
 * alone says nothing.
 *
 * @param fact - The fact.
 * @param rank - Its rank among the facts.
 * @returns The field.
 */
function factField(fact: Fact, rank: number): JsonObject {
    const isLong = fact.widget === "longtext";
    // A unit is a suffix, which only a metric shows.
    const widget = fact.unit !== undefined ? "metric" : fact.widget;
    const surfaces =
        fact.surfaces !== undefined
            ? [...new Set(fact.surfaces)]
            : isLong || widget === "gallery" || rank >= POPUP_FACTS
              ? ["sidepanel"]
              : ["popup", "sidepanel"];
    return {
        field: pathOf(fact.name),
        label: fact.label,
        primitive: FACT_WIDGETS[widget],
        widget,
        ...(fact.unit !== undefined ? { options: { suffix: ` ${fact.unit}` } } : {}),
        display: {
            surfaces,
            presentation: { label: fact.showLabel ?? !isLong },
            ...(fact.emptyText !== undefined ? { emptyText: fact.emptyText } : {}),
        },
    };
}

/**
 * The attribute block of a layer with its title and its facts: the facts replace those held, in
 * the order given; a button (an `action` field) and a field the user may edit are kept. An editable
 * field a fact cannot name (`properties.a.b`) is kept as it is, after the facts. A fact that
 * names an editable field changes its label and where it shows, never its widget: the form the user
 * edits it with depends on it.
 *
 * What a click opens is kept unless it is asked for, or a fact is asked for in the popup.
 *
 * @param before - The layer's `attributes` block, if any.
 * @param card - The card asked for.
 * @returns The new block and what a click opens, or the editable fields it would drop — never dropped silently.
 */
export function factAttributes(
    before: JsonValue | undefined,
    { title, facts, opens }: Card
): { readonly block: JsonObject; readonly opens: CardOpening } | { readonly dropped: string[] } {
    const held = heldFields(before);
    const named = new Set(facts.map((f) => pathOf(f.name)));
    const editable = held.filter((f) => actionOf(f) === null && isJsonObject(f["edit"]));
    // Only the fields a client can name again: `properties.a.b` cannot be, and refusing it would
    // refuse every call on the layer. Those are kept as they are, after the facts.
    const nameable = editable.filter((f) => /^properties\.[^.]+$/.test(String(f["field"])));
    const unnameable = editable.filter((f) => !nameable.includes(f));
    const dropped = nameable
        .map((f) => String(f["field"]))
        .filter((path) => path !== pathOf(title) && !named.has(path));
    if (dropped.length > 0) return { dropped };
    const editableAt = new Map(editable.map((f) => [String(f["field"]), f]));
    const written = facts
        .filter((f) => f.name !== title)
        .map((fact, rank) => {
            const field = factField(fact, rank);
            const kept = editableAt.get(String(field["field"]));
            return kept === undefined
                ? field
                : { ...kept, label: field["label"] ?? fact.label, display: field["display"] ?? {} };
        });
    const heldTitle = held.filter((f) => f["field"] === pathOf(title) && actionOf(f) === null);
    const buttons = held.filter((f) => actionOf(f) !== null);
    const wasOpening = openingOf(held);
    const isInPopup = facts.some((f) => f.surfaces?.includes("popup"));
    const opening = opens ?? (isInPopup ? "popup" : wasOpening);
    // A popup that comes back shows its title again: the held one had left it with the rest.
    const heading = withTitle(opening === wasOpening ? heldTitle : heldTitle.map(titled), title);
    const all = [...heading, ...written, ...unnameable, ...buttons];
    const fields = opening === "sidepanel" ? withoutPopup(all) : all;
    const block = isJsonObject(before) ? before : {};
    return { block: { ...block, titleField: pathOf(title), fields }, opens: opening };
}

/** Whether a field shows on a surface: a button is not a fact, a field on none shows nowhere. */
function shows(field: JsonObject): boolean {
    return actionOf(field) === null && surfacesOf(field).length > 0;
}

/**
 * The layers whose card says nothing: a click on a feature shows nothing (`no-fields`), or the
 * card and the list of features give it no name (`no-title`). Left out: an image layer, a layer
 * that lets clicks through (`interactiveShape` or `interactive` false), and the empty layer a
 * computed route is drawn in. A layer identifier read from the profile is its own field, never in
 * the sentence.
 *
 * @param draft - The draft.
 * @returns One finding per such layer, in the order of the layers.
 */
export function cardFindings(draft: ProfileDraft): ToolJson[] {
    return layerIds(draft).flatMap((id): ToolJson[] => {
        if (isFilledAtRunTime(draft, id)) return [];
        const config = layerConfig(draft, id);
        if (sourceKindOf(config) === "raster") return [];
        if (config["interactiveShape"] === false || config["interactive"] === false) return [];
        const attributes = config["attributes"];
        const title = isJsonObject(attributes) ? attributes["titleField"] : undefined;
        if (!heldFields(attributes).some(shows)) {
            return [
                {
                    code: "no-fields",
                    layer: safeText(id),
                    note: "a click on its features shows nothing: call set_fields with the property that names a feature and the facts to show",
                },
            ];
        }
        if (typeof title === "string" && title !== "") return [];
        return [
            {
                code: "no-title",
                layer: safeText(id),
                note: "its features have no name on their card nor in the list of features: call set_fields with a title",
            },
        ];
    });
}

/** The names of the data handed back, each cut: third-party text, under a data key. */
const MAX_NAMES_SHOWN = 100;
const MAX_NAME_SHOWN = 64;

/**
 * The names a layer's data holds, as they are handed back: cleaned, cut, and at most a hundred.
 *
 * @param known - The names, from {@link knownFields}.
 * @returns The list, under a data key of the answer — never in a sentence.
 */
export function dataFieldNames(known: ReadonlyMap<string, string>): string[] {
    return [...known.keys()]
        .slice(0, MAX_NAMES_SHOWN)
        .map((name) => boundedText(name, MAX_NAME_SHOWN));
}

/**
 * Refuses names no feature of the layer holds, when its data can tell.
 *
 * @param draft - The draft.
 * @param layer - The layer identifier.
 * @param names - The client's names.
 * @returns `no-property`, with the unknown names and those the data holds; `null` when every name
 *   is known, or when the data cannot tell (linked, empty, or too many names to list).
 */
export function unknownNames(
    draft: ProfileDraft,
    layer: string,
    names: readonly string[]
): Outcome | null {
    const known = knownFields(draft, layer);
    if (known === null) return null;
    const unknown = names.filter((n) => !known.has(n));
    if (unknown.length === 0) return null;
    return refuse(
        "no-property",
        "no feature has some of the properties named (see details.unknown); details.dataFields are the names the data holds, quoted from it",
        { unknown, dataFields: dataFieldNames(known) }
    );
}
