/*!
 * @geoleaf/mcp — the fields of a circuit's card
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The card of a circuit — a line the user follows — shows its name, a few facts, and up to three
 * buttons. A button is a field like another: its widget is `action`, and the plugin that answers
 * is found by the action's identifier, so a misspelled one draws a button that does nothing. They
 * are written here from a closed list, never from a name the client gives.
 *
 * Fields already on the layer are kept, in their order.
 */

import { type JsonObject, type JsonValue, isJsonObject } from "@geoleaf/profile-kit";

/** What a circuit's card can offer. */
export type CircuitAction = "go" | "profile" | "follow";

/** One fact of the card. */
interface CircuitDetail {
    readonly field: string;
    readonly label: string;
    readonly kind: "text" | "number" | "long_text";
    readonly unit?: string;
}

interface Button {
    readonly actionId: string;
    readonly plugin: string;
    readonly label: string;
    readonly labelKey: string;
    readonly surfaces: readonly string[];
}

/** The buttons, in the order the card shows them. Following starts from the side panel only. */
const BUTTONS: Readonly<Record<CircuitAction, Button>> = {
    go: {
        actionId: "routing.destination",
        plugin: "routing",
        label: "Go",
        labelKey: "routing.action.destination",
        surfaces: ["popup", "sidepanel"],
    },
    profile: {
        actionId: "elevation-profile.open",
        plugin: "elevation-profile",
        label: "Profile",
        labelKey: "elevation-profile.action.open",
        surfaces: ["popup", "sidepanel"],
    },
    follow: {
        actionId: "routing.circuit",
        plugin: "routing",
        label: "Start",
        labelKey: "routing.action.circuit",
        surfaces: ["sidepanel"],
    },
};

const ORDER: readonly CircuitAction[] = ["go", "profile", "follow"];

/** What the buttons of the actions asked for read, in English. */
export const buttonLabels = (actions: readonly CircuitAction[]): string[] =>
    ORDER.filter((action) => actions.includes(action)).map((action) => BUTTONS[action].label);

/** The path a field names a property by. */
const pathOf = (property: string): string => `properties.${property}`;

/** The action a field is the button of, or `null` for any other field. */
function actionOf(field: JsonObject): string | null {
    const options = field["options"];
    const id = isJsonObject(options) ? options["actionId"] : undefined;
    return field["widget"] === "action" && typeof id === "string" ? id : null;
}

function buttonField(action: CircuitAction, title: string): JsonObject {
    const { actionId, plugin, label, labelKey, surfaces } = BUTTONS[action];
    return {
        field: pathOf(title),
        label,
        primitive: "string",
        widget: "action",
        options: {
            actionId,
            labelKey,
            requiresPlugin: plugin,
            // Names the stop of "Go", and tells apart two circuits sharing a path, for the buttons
            // that look for the line again: public data seldom has identifiers.
            payloadFields: [title],
        },
        display: { surfaces: [...surfaces] },
    };
}

/** How many facts a popup shows: with more, its buttons are under the fold, and nothing says so. */
const POPUP_DETAILS = 4;

function detailField(detail: CircuitDetail, rank: number): JsonObject {
    const { field, label, kind, unit } = detail;
    const number = kind === "number";
    return {
        field: pathOf(field),
        label,
        primitive: number ? "number" : "string",
        widget: number ? "metric" : kind === "long_text" ? "longtext" : "text",
        ...(number && unit !== undefined ? { options: { suffix: ` ${unit}` } } : {}),
        display: {
            // A long text would push the buttons out of the popup, like one fact too many.
            surfaces:
                kind === "long_text" || rank >= POPUP_DETAILS
                    ? ["sidepanel"]
                    : ["popup", "sidepanel"],
            // « 450 m » or « no » alone says nothing: of what?
            presentation: { label: kind !== "long_text" },
        },
    };
}

function titleField(title: string): JsonObject {
    return {
        field: pathOf(title),
        label: title,
        primitive: "string",
        widget: "text",
        display: {
            surfaces: ["tooltip", "popup", "sidepanel"],
            presentation: { emphasis: "title" },
        },
    };
}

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
 * The fields with one title, the property that names the circuit: a name read from another
 * property until now becomes an ordinary field. The label already given to the property is kept.
 */
function withTitle(fields: readonly JsonObject[], title: string): JsonObject[] {
    const named = (f: JsonObject): boolean => f["field"] === pathOf(title) && actionOf(f) === null;
    const held = fields.find(named);
    const written = held !== undefined && isTitle(held);
    const own = { ...titleField(title), label: held?.["label"] ?? title };
    const others = fields.map((f) => {
        if (named(f)) return written ? f : own;
        return isTitle(f) ? untitled(f) : f;
    });
    return held === undefined ? [own, ...others] : others;
}

/**
 * The attribute block of a circuit layer: what it had, with its name, its facts and its buttons.
 *
 * @param before - The layer's `attributes` block, if any.
 * @param title - The property that names a circuit.
 * @param details - The facts to show; one already on the layer is replaced in place.
 * @param actions - The buttons offered. Those of the closed list that are left out are removed.
 * @returns The new block.
 */
export function circuitAttributes(
    before: JsonValue | undefined,
    title: string,
    details: readonly CircuitDetail[],
    actions: readonly CircuitAction[]
): JsonObject {
    const block = isJsonObject(before) ? before : {};
    const held = Array.isArray(block["fields"]) ? block["fields"].filter(isJsonObject) : [];
    const known = new Set(Object.values(BUTTONS).map((b) => b.actionId));
    const fields = withTitle(
        held.filter((f) => !known.has(actionOf(f) ?? "")),
        title
    );
    const indexOf = (property: string): number =>
        fields.findIndex((f) => f["field"] === pathOf(property) && actionOf(f) === null);
    details.forEach((detail, rank) => {
        if (detail.field === title) return;
        const at = indexOf(detail.field);
        if (at < 0) fields.push(detailField(detail, rank));
        else fields.splice(at, 1, detailField(detail, rank));
    });
    for (const action of ORDER)
        if (actions.includes(action)) fields.push(buttonField(action, title));
    return { ...block, titleField: pathOf(title), fields };
}
