/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Route capability — applies endpoint markers to a bound layer.
 *
 * Reads the layer's line features (via the generic `GeoLeaf.Layers` seam),
 * derives start / end points — or reads the layer's own roled points, which is what carries
 * an intermediate stop — and renders them as ONE dedicated point sub-layer
 * (`addGeoJSONLayer`). Idempotent: existing endpoint layers are removed first.
 * No-op when the layer has no binding or carries no line geometry.
 */

import type {
    ResolvedEndpointConfig,
    RouteConfig,
    RouteEndpointStyle,
    RouteMapAdapter,
} from "./types.js";
import { resolveLayerBinding, resolveEndpointConfig } from "./resolver.js";
import { deriveEndpoints, collectRoledPoints } from "./endpoint-deriver.js";
import { getLabel } from "../../utils/i18n/i18n.js";
import { setLayerDecorations } from "../../kernel/shared/index.js";
import { Layers } from "../../api/geoleaf.layers.js";

/** GeoJSON geometry types the capability decorates. */
const LINE_TYPES = new Set(["LineString", "MultiLineString"]);

/**
 * GeoLeaf layer id of the derived endpoint sub-layer.
 *
 * Start and end markers share ONE layer — and therefore one MapLibre source. They
 * used to be two (`gl-route-<id>-start` / `-end`), which meant two sources and two
 * sub-layers per itinerary where one of each suffices.
 * The merge is possible because `deriveEndpoints()` already tags every derived
 * feature with `properties.role`, so the two visual styles are expressible as
 * data-driven `styleRules` on a single layer rather than as two layers.
 */
export function endpointsLayerId(layerId: string): string {
    // No `gl-` here: the adapter prefixes every engine sub-layer id with it. Built
    // `gl-route-…` until 3.20.6, the style read `gl-gl-route-<id>-endpoints-circle`.
    return `route-${layerId}-endpoints`;
}

/** The name the legend gives each marker. */
const ROLE_LABELS = [
    ["start", "legend.route.start"],
    ["via", "legend.route.via"],
    ["end", "legend.route.end"],
] as const;

/** Tells the legend the markers drawn over the layer, each role once. */
function sayMarkers(
    layerId: string,
    endpoints: readonly GeoJSON.Feature[],
    cfg: Pick<ResolvedEndpointConfig, "startStyle" | "endStyle" | "viaStyle">
): void {
    const drawn = new Set<unknown>(endpoints.map((f): unknown => f.properties?.["role"]));
    const styles = { start: cfg.startStyle, via: cfg.viaStyle, end: cfg.endStyle };
    setLayerDecorations(
        layerId,
        ROLE_LABELS.filter(([role]) => drawn.has(role)).map(([role, label]) => ({
            label: getLabel(label),
            symbol: { type: "circle", ...toLayerStyle(styles[role]) },
        }))
    );
}

/** Maps an endpoint style to the adapter's circle-layer style bag. */
function toLayerStyle(style: RouteEndpointStyle): Record<string, unknown> {
    return {
        fillColor: style.fillColor,
        color: style.color,
        weight: style.weight,
        radius: style.radius,
        fillOpacity: style.fillOpacity,
    };
}

/**
 * Builds the data-driven style for the merged endpoint layer.
 *
 * The start style is the layer's base style and the end style is expressed as a
 * `role == "end"` rule on top of it, so a single circle sub-layer renders both.
 * `styleRulesToPaint()` composes a full paint per rule — radius included — which is
 * what allows start and end to differ in size, not only in colour.
 */
function toEndpointStyleOptions(cfg: {
    startStyle: RouteEndpointStyle;
    endStyle: RouteEndpointStyle;
    viaStyle: RouteEndpointStyle;
}): Record<string, unknown> {
    return {
        ...toLayerStyle(cfg.startStyle),
        styleRules: [
            {
                when: { field: "role", operator: "==", value: "end" },
                style: toLayerStyle(cfg.endStyle),
            },
            // The third role is ADDITIVE: one more rule on the same sub-layer, not one more
            // sub-layer. RT-08 survives — and it is the invariant that keeps one MapLibre source
            // per itinerary rather than one per role.
            {
                when: { field: "role", operator: "==", value: "via" },
                style: toLayerStyle(cfg.viaStyle),
            },
        ],
    };
}

/** Layers whose markers were drawn from what a filter kept of them. */
const _filtered = new Set<string>();

/**
 * Whether a filter pass changes the markers of a layer: it filters the layer, or lifts the
 * filter its markers were drawn under.
 */
export function followsFilter(layerId: string): boolean {
    return _filtered.has(layerId) || Layers.getVisibleSubset(layerId) !== null;
}

/**
 * Puts other markers in the sub-layer already on the map.
 *
 * @returns `false` when there is none, or no way to: it is then to be created.
 */
function redrawInPlace(
    adapter: RouteMapAdapter,
    layerId: string,
    endpoints: readonly GeoJSON.Feature[]
): boolean {
    const id = endpointsLayerId(layerId);
    if (!adapter.updateLayerData || !adapter.getLayerRegistry?.()?.get?.(id)) return false;
    adapter.updateLayerData(id, { type: "FeatureCollection", features: endpoints });
    return true;
}

/** Removes the derived endpoint sub-layer of a layer (idempotent). */
export function clearEndpoints(adapter: RouteMapAdapter, layerId: string): void {
    _filtered.delete(layerId);
    adapter.removeLayer?.(endpointsLayerId(layerId));
}

/**
 * (Re)derives and renders the start / end endpoint markers of a bound line
 * layer. No-op when the layer is not bound or has no line geometry.
 *
 * @param adapter - The active MapLibre adapter (`Core.getMap()`).
 * @param config - The `modules.route` config.
 * @param layerId - GeoLeaf layer id.
 * @param geometryTypes - GeoJSON geometry types present on the layer.
 * @param isFilterPass - Only what the filter keeps changed: the sub-layer stays, its markers are
 *   replaced. Removed and added again, they blinked at each pass.
 */
export function applyToLayer(
    adapter: RouteMapAdapter,
    config: RouteConfig,
    layerId: string,
    geometryTypes: readonly string[],
    isFilterPass = false
): void {
    const binding = resolveLayerBinding(config, layerId);
    if (!binding) return;
    if (!geometryTypes.some((t) => LINE_TYPES.has(t))) return;

    const cfg = resolveEndpointConfig(binding);
    const features = Layers.getFeatures(layerId);

    // What the map shows of the layer: a filtered-out line keeps no marker at its ends.
    const subset = Layers.getVisibleSubset(layerId);
    const shown = subset ?? features;

    // 🛑 TWO SOURCES FOR THE MARKERS, AND NEVER BOTH AT ONCE.
    //
    // A layer that already carries roled `Point` features has them used verbatim — that is what a
    // routing plugin publishes, and the only way an intermediate stop can exist, since nothing in
    // a `LineString` says which vertices are stops.
    //
    // A layer carrying only lines has its start / end derived, exactly as since V1.
    //
    // Doing both would render two superposed markers at each end: indistinguishable by eye,
    // doubled on click, and impossible to explain from the data.
    // Which of the two is asked of the whole layer, not of what the filter keeps of it.
    const endpoints =
        collectRoledPoints(features).length > 0
            ? collectRoledPoints(shown).filter((f) => {
                  const role = (f.properties as { role?: string } | null)?.role;
                  if (role === "start") return cfg.showStart;
                  if (role === "end") return cfg.showEnd;
                  return cfg.showVia;
              })
            : [
                  ...(cfg.showStart ? deriveEndpoints(shown, "start").features : []),
                  ...(cfg.showEnd ? deriveEndpoints(shown, "end").features : []),
              ];
    sayMarkers(layerId, endpoints, cfg);
    const isRedrawn = isFilterPass && redrawInPlace(adapter, layerId, endpoints);
    // Idempotent refresh: drop any previously derived endpoints first.
    if (!isRedrawn) clearEndpoints(adapter, layerId);
    if (subset) _filtered.add(layerId);
    else _filtered.delete(layerId);
    if (isRedrawn) return;
    if (endpoints.length === 0) return;

    // Rank and visibility of the DECORATED layer. With no `zIndex` the adapter ranked the
    // sub-layer 0 — under every GeoLeaf layer, so the layer's own points covered the coloured
    // markers; the same rank puts it right above its layer (equal ranks stack in insertion
    // order). And created visible over a hidden layer, it showed markers without a line.
    const zIndex = adapter.getLayerRegistry?.()?.get?.(layerId)?.zIndex;
    adapter.addGeoJSONLayer(
        endpointsLayerId(layerId),
        { type: "FeatureCollection", features: endpoints },
        {
            ...toEndpointStyleOptions(cfg),
            ...(typeof zIndex === "number" && { zIndex }),
            visible: Layers.isVisible(layerId),
        }
    );
}

/**
 * Shows or hides the endpoint sub-layer of `layerId` with its layer — wired on
 * `geoleaf:layer:toggle`, which fires for every source (user, theme, zoom, system).
 *
 * @param adapter - The map adapter.
 * @param layerId - The decorated layer whose visibility changed.
 * @param visible - Its new visibility.
 */
export function followVisibility(
    adapter: RouteMapAdapter,
    layerId: string,
    visible: boolean
): void {
    const id = endpointsLayerId(layerId);
    if (!adapter.getLayerRegistry?.()?.get?.(id)) return;
    if (visible) adapter.showLayer?.(id);
    else adapter.hideLayer?.(id);
}
