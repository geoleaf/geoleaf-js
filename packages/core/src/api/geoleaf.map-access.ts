/*!
 * GeoLeaf Core - MapAccess (public facade)
 * Released under the MIT License
 * © 2026 Mattieu Pottier
 * https://geoleaf.dev
 */

/**
 * Public `GeoLeaf.MapAccess` facade — keyboard access to the map: the list of the entities
 * drawn in the view, the opening of an entity by its identifier, and the keyboard pointer.
 *
 * Opt-out: active unless `modules.map-access.enabled` is `false`.
 */
import { buildPublicApi } from "../capabilities/map-access/public-api.js";

/** The object mounted on `GeoLeaf.MapAccess`. */
export const MapAccess = buildPublicApi();
