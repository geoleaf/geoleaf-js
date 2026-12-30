/*!
 * @geoleaf/core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Barrel of `kernel/basemaps` for the capabilities (rule R.8: a capability imports a kernel
 * sub-directory through its barrel, never deep).
 *
 * Deliberately narrow: it carries what a capability needs from the basemap resolvers — the
 * raster LAYER source resolution — and one READ of the registry, `getBaseLayers` (a copy): the
 * labels ask whether a basemap is registered before waiting for one to read their font from.
 * Nothing of the basemap strategies nor of what changes the active basemap, which no capability
 * should drive. Widening it is a decision, taken export by export.
 */
export { resolveRasterLayerSpec } from "./raster-source.js";
export { getBaseLayers } from "./registry.js";
export { atFirstDate } from "./dated-address.js";
