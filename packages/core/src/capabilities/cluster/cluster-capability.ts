/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Capability declaration for the in-core `cluster` capability.
 *
 * Registered in `boot.ts` so that `GeoLeaf.Introspection.getAllCapabilities()` and
 * `getCapabilitySchema('cluster')` work at runtime. Revived S3 — point clustering
 * consolidated in-core (native MapLibre `cluster:true`; no external supercluster
 * dependency).
 *
 * Config gate: `modules.cluster.enabled`. `enableWhenAbsent: true` — opt-out
 * (active unless a profile sets it to `false`), preserving the pre-migration
 * default-on behaviour.
 *
 * Cluster is a *policy* capability: the GeoJSON loader queries its pure resolver
 * (`getClusteringStrategy`) on demand, so it needs no `ICoreModule` lifecycle —
 * there are no event listeners to wire. The gate
 * is enforced by the config reader (`getClusterConfig().enabled`).
 */

import type { ICapabilityDeclaration } from "../../contracts/capability.contract.js";
import { clusterConfigDefaults } from "./constants.js";

/**
 * The advertised defaults ARE the applied ones: this is the very object
 * `getClusterConfig()` merges the profile block over (B.24 — the schema used to
 * advertise five defaults no accessor materialised).
 */
const DEFAULTS = clusterConfigDefaults();

/** In-core capability declaration for point clustering. */
export const CLUSTER_CAPABILITY: ICapabilityDeclaration = {
    id: "cluster",
    label: "Cluster",
    description:
        "Point clustering for POI and GeoJSON point layers (native MapLibre cluster:true).",
    gate: { configPath: "modules.cluster.enabled", enableWhenAbsent: true },
    configSchema: {
        enabled: {
            type: "boolean",
            default: DEFAULTS.enabled,
            description: "Enable point clustering globally (opt-out).",
        },
        clustering: {
            type: "boolean",
            default: DEFAULTS.clustering,
            description:
                "Default clustering on/off for GeoJSON point layers when absent from " +
                "modules.cluster. A per-layer clustering:{enabled:true} override still " +
                "clusters regardless of this default (the runtime default was always false; " +
                "this schema/type doc once said true and was wrong).",
        },
        clusterRadius: {
            type: "number",
            default: DEFAULTS.clusterRadius,
            description:
                "Cluster radius (px) for GeoJSON point layers when a layer sets none. A " +
                "per-layer clusterRadius overrides it.",
        },
        disableClusteringAtZoom: {
            type: "number",
            default: DEFAULTS.disableClusteringAtZoom,
            description:
                "Zoom at/above which GeoJSON point clustering stops (clusterMaxZoom, clamped " +
                "to sourceMaxZoom-1). A per-layer disableClusteringAtZoom overrides it.",
        },
        clusterStrategy: {
            type: "string",
            default: DEFAULTS.clusterStrategy,
            enum: ["unified", "by-layer", "by-source", "json-only"],
            description:
                "Which GeoJSON point layers are clustered when the layer says nothing: " +
                "`unified` all of them, `by-layer` none (only a layer setting clustering), " +
                "`by-source` and `json-only` as clusterStrategies says. Each clustered layer " +
                "has its own clustered source; no cluster is shared between layers.",
        },
        clusterStrategies: {
            type: "object",
            default: DEFAULTS.clusterStrategies,
            description:
                "Per-strategy options, keyed by clusterStrategy name — only two entries are " +
                "read (strategy.ts): `by-source.sources.geojson` (false ⇒ GeoJSON point layers " +
                "are not clustered under the `by-source` strategy; any other value ⇒ they are) " +
                "and `json-only.geojsonClustering` (must be exactly true for `json-only` to " +
                "cluster). Ignored under `unified` / `by-layer`. Both read sites fall back to " +
                "an empty object, so absent ≡ {}.",
        },
        style: {
            type: "object",
            default: DEFAULTS.style,
            description:
                "How clusters are drawn. A per-layer clustering.style overrides it key by key.",
            properties: {
                steps: {
                    type: "array",
                    default: DEFAULTS.style.steps,
                    description:
                        "Look by number of points, in increasing `from`, the first at 0. " +
                        "Replaced as a whole.",
                    items: {
                        type: "object",
                        properties: {
                            from: {
                                type: "number",
                                minimum: 0,
                                description: "Number of points from which the step applies.",
                            },
                            fillColor: { type: "string", description: "Colour of the disc (hex)." },
                            radius: {
                                type: "number",
                                minimum: 2,
                                maximum: 80,
                                description: "Radius of the disc in pixels, outline excluded.",
                            },
                            color: {
                                type: "string",
                                description: "Outline colour of this step (hex).",
                            },
                        },
                    },
                },
                fillOpacity: {
                    type: "number",
                    default: DEFAULTS.style.fillOpacity,
                    minimum: 0,
                    maximum: 1,
                    description: "Opacity of the disc.",
                },
                blur: {
                    type: "number",
                    default: DEFAULTS.style.blur,
                    minimum: 0,
                    maximum: 1,
                    description: "Blur of the disc and its outline.",
                },
                color: {
                    type: "string",
                    default: DEFAULTS.style.color,
                    description: "Outline colour (hex), for the steps that declare none.",
                },
                weight: {
                    type: "number",
                    default: DEFAULTS.style.weight,
                    minimum: 0,
                    maximum: 30,
                    description: "Outline width in pixels.",
                },
                opacity: {
                    type: "number",
                    default: DEFAULTS.style.opacity,
                    minimum: 0,
                    maximum: 1,
                    description: "Outline opacity.",
                },
                label: {
                    type: "object",
                    description: "The number drawn on the cluster.",
                    properties: {
                        color: {
                            type: "string",
                            default: DEFAULTS.style.label.color,
                            description: "Colour of the number (hex).",
                        },
                        font: {
                            type: "object",
                            properties: {
                                sizePt: {
                                    type: "number",
                                    default: DEFAULTS.style.label.font.sizePt,
                                    minimum: 1,
                                    maximum: 72,
                                    description: "Size of the number in points (9 pt = 12 px).",
                                },
                            },
                        },
                        buffer: {
                            type: "object",
                            properties: {
                                enabled: {
                                    type: "boolean",
                                    default: DEFAULTS.style.label.buffer.enabled,
                                    description: "Draw a halo around the number.",
                                },
                                color: {
                                    type: "string",
                                    default: DEFAULTS.style.label.buffer.color,
                                    description: "Colour of the halo (hex).",
                                },
                                sizePx: {
                                    type: "number",
                                    default: DEFAULTS.style.label.buffer.sizePx,
                                    minimum: 0,
                                    maximum: 10,
                                    description: "Width of the halo in pixels.",
                                },
                            },
                        },
                    },
                },
            },
        },
    },
    // No loader: cluster is inline (universal, config-driven thin). Gated via config.
};
