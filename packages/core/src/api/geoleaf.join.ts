/*!
 * GeoLeaf Core - Join (public facade)
 * Released under the MIT License
 * © 2026 Mattieu Pottier
 * https://geoleaf.dev
 */

/**
 *
 * Public `GeoLeaf.Join` facade — the attribute join of a table without geometry onto a layer's
 * features. In-core capability, mounted by its installer (`capabilities/join/install.ts`).
 *
 * The join itself is declared in a layer's `join` block; this facade reads its outcome.
 */
import { buildPublicApi } from "../capabilities/join/public-api.js";

/** The object mounted on `GeoLeaf.Join`. */
export const Join = buildPublicApi();
