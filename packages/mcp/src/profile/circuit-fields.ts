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
 * Fields already on the layer are kept, in their order, and so is what a click opens.
 */

import { type JsonObject, type JsonValue, isJsonObject } from "@geoleaf/profile-kit";

import {
    POPUP_FACTS,
    actionOf,
    heldFields,
    openingOf,
    pathOf,
    withTitle,
    withoutPopup,
} from "./attribute-fields.js";

/** What a circuit's card can offer. */
export type CircuitAction = "profile" | "follow" | "export";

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

/** The buttons, in the order the card shows them. Only the profile is in the popup: three
 *  buttons would hide the facts. */
const BUTTONS: Readonly<Record<CircuitAction, Button>> = {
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
        label: "Follow the trail",
        labelKey: "routing.action.circuit",
        surfaces: ["sidepanel"],
    },
    export: {
        actionId: "routing.gpx",
        plugin: "routing",
        label: "GPX",
        labelKey: "routing.action.gpx",
        surfaces: ["sidepanel"],
    },
};

const ORDER: readonly CircuitAction[] = ["profile", "follow", "export"];

/** What the buttons of the actions asked for read, in English. */
export const buttonLabels = (actions: readonly CircuitAction[]): string[] =>
    ORDER.filter((action) => actions.includes(action)).map((action) => BUTTONS[action].label);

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
            // Tells apart two circuits sharing a path when the line is looked for again: public
            // data seldom has identifiers.
            payloadFields: [title],
        },
        display: { surfaces: [...surfaces] },
    };
}

function detailField(detail: CircuitDetail, rank: number): JsonObject {
    const { field, label, kind, unit } = detail;
    const isNumber = kind === "number";
    return {
        field: pathOf(field),
        label,
        primitive: isNumber ? "number" : "string",
        widget: isNumber ? "metric" : kind === "long_text" ? "longtext" : "text",
        ...(isNumber && unit !== undefined ? { options: { suffix: ` ${unit}` } } : {}),
        display: {
            // A long text would push the buttons out of the popup, like one fact too many.
            surfaces:
                kind === "long_text" || rank >= POPUP_FACTS
                    ? ["sidepanel"]
                    : ["popup", "sidepanel"],
            // « 450 m » or « no » alone says nothing: of what?
            presentation: { label: kind !== "long_text" },
        },
    };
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
    const held = heldFields(before);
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
    return {
        ...block,
        titleField: pathOf(title),
        fields: openingOf(held) === "sidepanel" ? withoutPopup(fields) : fields,
    };
}
