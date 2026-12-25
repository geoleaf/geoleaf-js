/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Legend capability — shared runtime constants.
 */

/**
 * The taxonomy the legend falls back on, under `modules.taxonomy.taxonomies.*`.
 *
 * A layer the profile binds (`modules.taxonomy.layers.<id>.use`) is drawn from the taxonomy it
 * names. This name serves the layers bound to nothing, and the callers of
 * `GeoLeaf._LegendGenerator.generateLegendFromStyle(style, geometry, null)`: that entry point
 * carries no layer id, so it has no binding to resolve.
 */
export const LEGEND_TAXONOMY_REF = "poi-cat";
