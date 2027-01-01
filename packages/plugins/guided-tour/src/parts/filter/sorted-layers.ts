/*!
 * @geoleaf-plugins/guided-tour — The layers that have criteria
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/** The filter panel shows the criteria of the layers on the map: a step about them needs one. */
import { coreConfigGet, isUnknownRecord } from "@geoleaf/host-runtime";
import { host } from "../../tour/host-view.js";
import type { LayerTest } from "../../tour/scene.js";

/** These two have their own steps, and apply to every layer. */
const OTHER_KINDS: readonly unknown[] = ["text", "proximity"];

/** The layers a criterion of the profile names. */
function layersOf(field: unknown): readonly unknown[] {
    if (!isUnknownRecord(field) || OTHER_KINDS.includes(field["kind"])) return [];
    return Array.isArray(field["layers"]) ? field["layers"] : [];
}

/** A layer with a criterion, or sorted in categories: the panel offers those on its own. */
export const isSorted: LayerTest = ({ id }) => {
    const fields = coreConfigGet<unknown>("modules.filter.fields", []);
    const categories = host().Taxonomy?.getBindings() ?? [];
    return (
        categories.some(({ layers }) => layers.includes(id)) ||
        (Array.isArray(fields) && fields.some((field) => layersOf(field).includes(id)))
    );
};
