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
 * raster LAYER source resolution — and nothing of the basemap state or its strategies, which
 * no capability should drive. Widening it is a decision, taken export by export.
 */
export { resolveRasterLayerSpec } from "./raster-source.js";
