/*!
 * GeoLeaf — Locating a configuration key inside a JSON Schema, for the studio's descriptor.
 * © 2026 Mattieu Pottier — MIT
 *
 * The configuration inventory names a key as a dotted path where `[]` means "each element":
 * `basemaps[].label`, `styleRules[].legend.description`. This module walks a profile schema
 * along such a path and returns what the schema states at the end of it — type, enumeration,
 * bounds — or `null` when the schema does not reach the key (a code-only key, or a position
 * behind an open `additionalProperties`).
 *
 * Only the constructs the profile schemas use are followed: local `$ref`, `properties`,
 * `items`, `additionalProperties` and `patternProperties` (an element of a keyed collection).
 * `oneOf` / `anyOf` make the node polymorphic; the walk does not choose a branch.
 *
 * Usage : const { locate, splitKey } = require("./lib/studio-descriptor-schema.cjs");
 */

"use strict";

/**
 * @typedef {Record<string, any>} SchemaNode
 * @typedef {{ types: string[], enum?: unknown[], min?: number, max?: number,
 *   items?: string[], collection?: "list" | "map" }} Located
 */

/**
 * Splits an inventory key into path segments; `[]` becomes its own `*` segment.
 *
 * @param {string} key - e.g. `basemaps[].label`.
 * @returns {string[]} e.g. `["basemaps", "*", "label"]`.
 */
function splitKey(key) {
    const out = [];
    for (const part of key.split(".")) {
        const m = /^(.*?)((?:\[\])*)$/.exec(part);
        if (m && m[1]) out.push(m[1]);
        for (let i = 0; m && i < m[2].length / 2; i++) out.push("*");
    }
    return out;
}

/**
 * Follows a local `$ref` (`#/definitions/x`, `#/$defs/x`), once per hop.
 *
 * @param {SchemaNode} root
 * @param {SchemaNode | undefined} node
 * @returns {SchemaNode | undefined}
 */
function deref(root, node) {
    let n = node;
    for (let hops = 0; n && typeof n.$ref === "string" && hops < 8; hops++) {
        const ref = n.$ref;
        if (!ref.startsWith("#/")) return undefined;
        n = ref
            .slice(2)
            .split("/")
            .reduce((acc, seg) => (acc && typeof acc === "object" ? acc[seg] : undefined), root);
    }
    return n;
}

/**
 * The schema of ONE element of a collection node: array `items`, or the value of a keyed
 * object (`additionalProperties` / the single `patternProperties` entry).
 *
 * @param {SchemaNode} root
 * @param {SchemaNode} node
 * @returns {{ child: SchemaNode | undefined, collection: "list" | "map" } | null}
 */
function elementOf(root, node) {
    if (node.items && typeof node.items === "object") {
        return { child: deref(root, node.items), collection: "list" };
    }
    // `^_comment`-style patterns admit an annotation, not an element of the collection.
    const pattern = Object.entries(node.patternProperties || {})
        .filter(([re]) => !re.startsWith("^_"))
        .map(([, v]) => v);
    if (pattern.length === 1 && typeof pattern[0] === "object") {
        return { child: deref(root, pattern[0]), collection: "map" };
    }
    if (node.additionalProperties && typeof node.additionalProperties === "object") {
        return { child: deref(root, node.additionalProperties), collection: "map" };
    }
    return null;
}

/**
 * The one branch of a `oneOf` / `anyOf` a path can go INTO — the object or array branch of a
 * "string or object" key. Several such branches is a real choice: the walk stops there.
 *
 * @param {SchemaNode} root
 * @param {SchemaNode | undefined} node
 * @returns {SchemaNode | undefined}
 */
function structuredBranch(root, node) {
    const branches = node && (node.oneOf || node.anyOf);
    if (!Array.isArray(branches)) return node;
    const deep = branches
        .map((b) => deref(root, b))
        .filter(
            (b) => b && (b.properties || b.items || b.patternProperties || b.additionalProperties)
        );
    return deep.length === 1 ? deep[0] : undefined;
}

/**
 * Walks `segments` from `start`, or returns `undefined` where the schema stops describing.
 *
 * @param {SchemaNode} root
 * @param {SchemaNode | undefined} start
 * @param {string[]} segments
 * @returns {{ node: SchemaNode, parentCollection?: "list" | "map" } | undefined}
 */
function walk(root, start, segments) {
    let node = deref(root, start);
    /** @type {"list" | "map" | undefined} */
    let parentCollection;
    for (const seg of segments) {
        node = structuredBranch(root, node);
        if (!node) return undefined;
        if (seg === "*") {
            const el = elementOf(root, node);
            if (!el) return undefined;
            node = el.child;
            parentCollection = el.collection;
            continue;
        }
        const next = node.properties && node.properties[seg];
        node = deref(root, next);
        parentCollection = undefined;
    }
    return node ? { node, parentCollection } : undefined;
}

/**
 * The JSON types a node admits, `polymorphic` included as a type of its own.
 *
 * @param {SchemaNode} root
 * @param {SchemaNode} node
 * @returns {string[]}
 */
function typesOf(root, node) {
    const branches = node.oneOf || node.anyOf;
    if (Array.isArray(branches)) {
        const all = new Set(branches.flatMap((b) => typesOf(root, deref(root, b) || {})));
        return all.size === 1 ? [...all] : ["polymorphic"];
    }
    if (Array.isArray(node.type)) return node.type.filter((t) => t !== "null");
    if (typeof node.type === "string") return [node.type];
    if (node.properties) return ["object"];
    if (Array.isArray(node.enum)) return [...new Set(node.enum.map((v) => typeof v))];
    return [];
}

/**
 * What a schema states about a key, or `null` when the schema does not reach it. A key that
 * does not start at the schema root is retried under a keyed root (`mapping.json` holds one
 * entry per source, and the inventory names the keys of an entry).
 *
 * @param {SchemaNode} root - The whole schema document.
 * @param {string[]} segments - From `splitKey`.
 * @returns {Located | null}
 */
function locate(root, segments) {
    const hit = walk(root, root, segments) ?? walk(root, root, ["*", ...segments]);
    if (!hit) return null;
    const { node } = hit;
    /** @type {Located} */
    const out = { types: typesOf(root, node) };
    if (Array.isArray(node.enum)) out.enum = node.enum;
    if (typeof node.minimum === "number") out.min = node.minimum;
    if (typeof node.maximum === "number") out.max = node.maximum;
    if (out.types.includes("array") && node.items) {
        out.items = typesOf(root, deref(root, node.items) || {});
    }
    // A collection is a list or keyed map of OBJECTS: each element is edited through its own
    // keys. A list of scalars (`center`, `bounds`) is one value, not a collection.
    const el =
        out.types.includes("object") || out.types.includes("array") ? elementOf(root, node) : null;
    const ofObjects = el?.child && typesOf(root, el.child).includes("object");
    if (el && ofObjects && (el.collection === "list" || !node.properties))
        out.collection = el.collection;
    return out;
}

module.exports = { splitKey, locate };
