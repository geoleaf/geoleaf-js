/*!
 * @geoleaf-plugins/guided-tour — What the cards of a layer carry
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/** Some steps are about one thing a card may have: they need a layer whose cards have it. */
import { isUnknownRecord } from "@geoleaf/host-runtime";
import type { LayerTest } from "../tour/scene.js";

type Field = Readonly<Record<string, unknown>>;

/**
 * Says whether the cards of a layer have such a field.
 *
 * @param isWanted - Reads one field, as a profile declares it.
 * @returns The test.
 */
function hasField(isWanted: (field: Field) => boolean): LayerTest {
    return ({ attributes }) => {
        const fields = isUnknownRecord(attributes) ? attributes["fields"] : undefined;
        return Array.isArray(fields) && fields.some((one) => isUnknownRecord(one) && isWanted(one));
    };
}

/** Whether a field is drawn on a surface: the small card, or the panel of the details. */
const isOn = (surface: string, { display }: Field): boolean => {
    const surfaces = isUnknownRecord(display) ? display["surfaces"] : undefined;
    return Array.isArray(surfaces) && surfaces.includes(surface);
};

/**
 * Says whether the cards of a layer carry the button of an action.
 *
 * @param actionId - The action, as a profile declares it.
 * @returns The test.
 */
export const hasAction = (actionId: string): LayerTest =>
    hasField(({ options }) => isUnknownRecord(options) && options["actionId"] === actionId);

/** Cards that offer to follow their line. */
export const isCircuit = hasAction("routing.circuit");
/** Cards with a button. */
export const hasButtons = hasField(
    (field) =>
        isOn("popup", field) && isUnknownRecord(field["options"]) && "actionId" in field["options"]
);
/** Cards with more to read in the panel of the details: the small card links to it only then. */
export const hasDetails = hasField((field) => isOn("sidepanel", field) && !isOn("popup", field));
/** Cards with photos. */
export const hasPhotos = hasField(({ widget }) => widget === "gallery");
