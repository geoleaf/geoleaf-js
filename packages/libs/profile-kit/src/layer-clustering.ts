/*!
 * @geoleaf/profile-kit — how a layer's points are clustered, and drawn
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * A cluster is set at two levels: the profile (`modules.cluster`) and the layer
 * (`clustering` in its configuration). The map resolves them key by key; an editor that shows or
 * checks a cluster has to resolve them the same way, over the same built-in style. Both are
 * copies of the core's — it publishes neither — and a parity test runs them on the same cases.
 *
 * Nothing here refuses a value: the schemas do, and the map leaves a wrong one out.
 */

import type { Finding } from "./checks.js";
import { type JsonObject, type JsonValue, isJsonObject, isUnsafeKey } from "./json.js";
import { layerConfigPath, moduleFilePath } from "./paths.js";

/** The style of a cluster nobody sets: the core's own. */
const DEFAULT_CLUSTER_STYLE: JsonObject = {
    steps: [
        { from: 0, fillColor: "#51bbd6", radius: 18 },
        { from: 100, fillColor: "#f1f075", radius: 24 },
        { from: 750, fillColor: "#f28cb1", radius: 32 },
    ],
    fillOpacity: 1,
    blur: 0,
    color: "#ffffff",
    weight: 2,
    opacity: 1,
    label: {
        color: "#333333",
        font: { sizePt: 9 },
        buffer: { enabled: false, color: "#ffffff", sizePx: 2 },
    },
};

/** The contrast the number needs on its disc, for text of this size (WCAG 1.4.3). */
const MIN_CONTRAST = 4.5;

function asObject(value: JsonValue | undefined): JsonObject {
    return isJsonObject(value) ? value : {};
}

/** A block over another, key by key; a list is replaced whole. */
function over(base: JsonObject, block: JsonObject): JsonObject {
    const merged = Object.entries(block)
        .filter(([key]) => !isUnsafeKey(key))
        .map(([key, value]): [string, JsonValue] => {
            const below = base[key];
            return [key, isJsonObject(value) && isJsonObject(below) ? over(below, value) : value];
        });
    return { ...base, ...Object.fromEntries(merged) };
}

/**
 * A declared cluster style over the one it overrides, as the map resolves it: key by key, the
 * steps as a whole, and a `color` declared without steps replacing the colours of those below.
 */
function mergeClusterStyle(declared: JsonValue | undefined, base: JsonObject): JsonObject {
    const block = asObject(declared);
    const out = over(base, block);
    const color = block["color"];
    if (color === undefined || block["steps"] !== undefined || !Array.isArray(out["steps"])) {
        return out;
    }
    return {
        ...out,
        steps: out["steps"].map((step) => (isJsonObject(step) ? { ...step, color } : step)),
    };
}

/** Whether the profile clusters a layer that says nothing of it. */
function clustersByDefault(module: JsonObject): boolean {
    if (module["clustering"] !== true) return false;
    const strategies = asObject(module["clusterStrategies"]);
    switch (module["clusterStrategy"]) {
        case "by-layer":
            return false;
        case "by-source":
            return asObject(asObject(strategies["by-source"])["sources"])["geojson"] !== false;
        case "json-only":
            return asObject(strategies["json-only"])["geojsonClustering"] === true;
        default:
            return true;
    }
}

/**
 * How the profile clusters a layer, both levels resolved, as a layer's `clustering` block — every
 * key is written, so a map whose own profile says otherwise still draws this one.
 *
 * @param config - The layer's configuration.
 * @param module - The profile's `modules.cluster` block; an empty object without one.
 * @returns The block.
 * @example
 * effectiveClustering({ clustering: { enabled: true } }, {})["enabled"]; // true
 */
export function effectiveClustering(config: JsonObject, module: JsonObject): JsonObject {
    const own = config["clustering"];
    const block = asObject(own);
    const asked = isJsonObject(own) ? own["enabled"] !== false : own;
    const wanted = typeof asked === "boolean" ? asked : clustersByDefault(module);
    return {
        enabled: module["enabled"] !== false && wanted,
        maxClusterRadius: block["maxClusterRadius"] ?? module["clusterRadius"] ?? 80,
        disableClusteringAtZoom:
            block["disableClusteringAtZoom"] ?? module["disableClusteringAtZoom"] ?? 14,
        style: mergeClusterStyle(
            block["style"],
            mergeClusterStyle(module["style"], DEFAULT_CLUSTER_STYLE)
        ),
    };
}

/** The relative luminance of a hex colour; `null` for anything else. */
function luminance(color: JsonValue | undefined): number | null {
    const hex = typeof color === "string" ? /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(color)?.[1] : null;
    if (!hex) return null;
    const full = hex.length === 3 ? hex.replace(/./g, "$&$&") : hex;
    const channel = (at: number): number => {
        const v = parseInt(full.slice(at, at + 2), 16) / 255;
        return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * channel(0) + 0.7152 * channel(2) + 0.0722 * channel(4);
}

/** The contrast ratio of two hex colours; `null` when either is not one. */
function contrast(a: JsonValue | undefined, b: JsonValue | undefined): number | null {
    const [la, lb] = [luminance(a), luminance(b)];
    if (la === null || lb === null) return null;
    return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** Whether a step list starts at 0 and rises: the map ignores any other, whole. */
function ordered(steps: readonly JsonValue[]): boolean {
    const from = steps.map((step) => asObject(step)["from"]);
    return (
        from.length > 0 &&
        from.every((v, i) => typeof v === "number" && (i ? v > Number(from[i - 1]) : v === 0))
    );
}

/** The findings of one declared style block. */
function checkBlock(
    path: string,
    at: string,
    declared: JsonObject,
    resolved: JsonObject
): Finding[] {
    const warn = (key: string, pointer: string, detail?: string): Finding => ({
        severity: "warning",
        key,
        path,
        pointer: `${at}${pointer}`,
        ...(detail === undefined ? {} : { detail }),
    });
    const own = declared["steps"];
    if (Array.isArray(own) && !ordered(own)) return [warn("studio.check.cluster-steps", "/steps")];
    const label = asObject(declared["label"])["color"];
    // A block that sets neither side of the contrast did not make it: the level below says it.
    if (own === undefined && label === undefined) return [];
    const ink = asObject(resolved["label"])["color"];
    const steps = Array.isArray(resolved["steps"]) ? resolved["steps"] : [];
    let worst: { ratio: number; fill: string } | null = null;
    for (const step of steps) {
        const fill = asObject(step)["fillColor"];
        const ratio = contrast(ink, fill);
        if (ratio !== null && (worst === null || ratio < worst.ratio)) {
            worst = { ratio, fill: String(fill) };
        }
    }
    if (!worst || worst.ratio >= MIN_CONTRAST) return [];
    // Cut, not rounded: 4.49 must not read as the 4.5 it misses.
    const said = (Math.floor(worst.ratio * 10) / 10).toFixed(1);
    const pointer = label === undefined ? "/steps" : "/label/color";
    return [
        warn("studio.check.cluster-contrast", pointer, `${String(ink)} / ${worst.fill}, ${said}:1`),
    ];
}

/**
 * Checks the cluster styles of a profile, module and layers: a step list the map would ignore,
 * and a number hard to read on one of its discs. Warnings only.
 *
 * @param layers - The layers of the profile.
 * @param files - The documents as they will be written, by path.
 * @returns The findings, each on the file whose block causes it.
 */
export function checkClusterStyles(
    layers: readonly string[],
    files: ReadonlyMap<string, JsonObject>
): Finding[] {
    const modulePath = moduleFilePath("cluster");
    const declared = asObject(files.get(modulePath)?.["style"]);
    const base = mergeClusterStyle(declared, DEFAULT_CLUSTER_STYLE);
    const out = checkBlock(modulePath, "/style", declared, base);
    for (const id of layers) {
        const path = layerConfigPath(id);
        const style = asObject(asObject(files.get(path)?.["clustering"])["style"]);
        out.push(...checkBlock(path, "/clustering/style", style, mergeClusterStyle(style, base)));
    }
    return out;
}
