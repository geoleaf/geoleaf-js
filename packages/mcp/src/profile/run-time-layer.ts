/*!
 * @geoleaf/mcp — the layer the routing plugin draws a computed route in
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The routing plugin publishes a computed route into a layer of the profile, and draws nothing
 * when that layer is missing. The layer is declared empty and filled while the map runs: it has
 * no source, so nobody to credit, and being empty is not a fault. The tools that judge layers ask
 * here before they call one uncredited or empty.
 */

import {
    type JsonObject,
    type ProfileDraft,
    isJsonObject,
    materialize,
    moduleFilePath,
    sourceKindOf,
} from "@geoleaf/profile-kit";

import { layerConfig } from "./open-profile.js";

/** The layer the routing plugin writes to when the profile names none. */
const DEFAULT_ROUTE_LAYER = "routing-route";

/**
 * A module's settings as they stand in the draft.
 *
 * @param draft - The draft.
 * @param id - The module identifier.
 * @returns Its settings, or `null` when the profile does not configure the module.
 */
export function moduleConfig(draft: ProfileDraft, id: string): JsonObject | null {
    const file = draft.files.get(moduleFilePath(id));
    return file === undefined ? null : materialize(file, () => undefined);
}

/**
 * The layer the routing plugin writes a computed route into.
 *
 * @param routing - The settings of the routing module.
 * @returns The identifier the profile names, or the plugin's own default.
 */
export function routeLayerId(routing: JsonObject): string {
    const named = routing["layerId"];
    return typeof named === "string" && named !== "" ? named : DEFAULT_ROUTE_LAYER;
}

/**
 * Whether a layer is the one the routing plugin fills, declared without a feature.
 *
 * @param draft - The draft.
 * @param layer - The layer identifier.
 * @returns `true` for that layer only; `false` as soon as it holds data of its own.
 */
export function isFilledAtRunTime(draft: ProfileDraft, layer: string): boolean {
    const routing = moduleConfig(draft, "routing");
    if (routing === null || routeLayerId(routing) !== layer) return false;
    const config = layerConfig(draft, layer);
    const inline = config["inlineData"];
    return (
        sourceKindOf(config) === "inline" &&
        isJsonObject(inline) &&
        Array.isArray(inline["features"]) &&
        inline["features"].length === 0
    );
}
