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
 *   items?: string[], choices?: unknown[], collection?: "list" | "map" }} Located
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
    // Own properties beside an `anyOf` are the node's shape; the branches only constrain it.
    if (!Array.isArray(branches) || node.properties) return node;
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
    // A node that states its own type keeps it: branches beside it only constrain it.
    if (Array.isArray(branches) && node.type === undefined) {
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
        const item = deref(root, node.items) || {};
        out.items = typesOf(root, item);
        if (Array.isArray(item.enum)) out.choices = item.enum;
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

/**
 * Whether the schema REFUSES a key: the walk reaches a closed object (`additionalProperties:
 * false`, no pattern admitting the segment) that does not declare it. Distinct from `locate`
 * returning `null`, which also covers a key behind an open object — a key the schema leaves to
 * the code. A refused key is one a profile cannot carry and still validate.
 *
 * @param {SchemaNode} root - The whole schema document.
 * @param {string[]} segments - From `splitKey`.
 * @returns {boolean}
 * @example
 * refuses({ type: "object", additionalProperties: false, properties: {} }, ["x"]); // true
 */
function refuses(root, segments) {
    if (!closedAt(root, segments)) return false;
    // `locate` retries under a keyed root; the key is refused only if that path is closed too.
    const top = structuredBranch(root, deref(root, root));
    return !(top && elementOf(root, top)) || closedAt(root, ["*", ...segments]);
}

/**
 * @param {SchemaNode} root
 * @param {string[]} segments
 * @returns {boolean}
 */
function closedAt(root, segments) {
    let node = deref(root, root);
    for (const seg of segments) {
        node = structuredBranch(root, node);
        if (!node) return false;
        if (seg === "*") {
            const el = elementOf(root, node);
            if (!el) return false;
            node = el.child;
            continue;
        }
        if (node.properties && seg in node.properties) {
            node = deref(root, node.properties[seg]);
            continue;
        }
        const patterns = Object.keys(node.patternProperties || {});
        if (patterns.some((re) => new RegExp(re).test(seg))) return false;
        return node.additionalProperties === false;
    }
    return false;
}

/**
 * The keys of ONE element of a collection, as the schema declares them — for a collection the
 * inventory names without its elements' keys. Every property of the element, nested objects
 * walked into, a nested collection named with its `[]` and followed by its own keys. Annotation
 * keys (`_comment`) are left out, and a definition met again on the way is not re-entered, so a
 * recursive condition (`all` of conditions) stops at its first level.
 * @param {SchemaNode} root - The whole schema document.
 * @param {string[]} segments - The collection's key, from `splitKey`.
 * @returns {{ key: string, description: string }[]} Keys relative to the element, in schema
 *   order; empty when the schema does not describe the element.
 * @example
 * elementKeys({ properties: { cols: { type: "array", items: { type: "object",
 *   properties: { field: { type: "string" } } } } } }, ["cols"]); // → [{ key: "field", … }]
 */
function elementKeys(root, segments) {
    const hit = walk(root, root, segments) ?? walk(root, root, ["*", ...segments]);
    const collection = hit && structuredBranch(root, hit.node);
    const el = collection && elementOf(root, collection);
    if (!el?.child) return [];
    const seen = new Set([collection.items?.$ref].filter(Boolean));
    return keysOf(root, el.child, "", seen, 4);
}

/**
 * @param {SchemaNode} root
 * @param {SchemaNode | undefined} start
 * @param {string} prefix
 * @param {Set<string>} seen - The `$ref`s already entered.
 * @param {number} depth - How many more levels may be entered.
 * @returns {{ key: string, description: string }[]}
 */
function keysOf(root, start, prefix, seen, depth) {
    const node = structuredBranch(root, deref(root, start));
    if (!node?.properties || depth <= 0) return [];
    const out = [];
    for (const [name, raw] of Object.entries(node.properties)) {
        if (name.startsWith("_")) continue;
        const ref = raw && typeof raw.$ref === "string" ? raw.$ref : null;
        if (ref && seen.has(ref)) continue;
        const inner = new Set(seen);
        if (ref) inner.add(ref);
        const sub = deref(root, raw);
        const key = `${prefix}${name}`;
        const description = typeof sub?.description === "string" ? sub.description : "";
        const branch = structuredBranch(root, sub);
        const el = branch && elementOf(root, branch);
        if (el?.child && typesOf(root, el.child).includes("object")) {
            // A collection of a definition already entered (a condition's `all`) is left out
            // whole: named without its elements' keys, it would draw each element empty.
            const itemRef = branch.items?.$ref;
            if (itemRef && inner.has(itemRef)) continue;
            if (itemRef) inner.add(itemRef);
            out.push({ key, description });
            out.push(...keysOf(root, el.child, `${key}[].`, inner, depth - 1));
        } else if (branch?.properties) {
            out.push(...keysOf(root, branch, `${key}.`, inner, depth - 1));
        } else {
            out.push({ key, description });
        }
    }
    return out;
}

/**
 * The values of a discriminant under which a key is ACCEPTED, when its object restricts its keys
 * by that discriminant — a required enumerated property (`kind`) and one `if`/`then` branch per
 * value that sets the keys it refuses to `false`. The nearest such object on the key's path
 * decides. `null` when no branch refuses the key: it holds under every value, or its object has
 * no discriminant.
 *
 * @param {SchemaNode} root - The whole schema document.
 * @param {string[]} segments - From `splitKey`.
 * @returns {Record<string, unknown[]> | null} e.g. `{ kind: ["wms"] }`.
 * @example
 * whenOf({ properties: { kind: { enum: ["a", "b"] }, x: {} }, required: ["kind"],
 *   allOf: [{ if: { properties: { kind: { const: "b" } } },
 *             then: { properties: { x: false } } }] }, ["x"]); // → { kind: ["a"] }
 */
function whenOf(root, segments) {
    for (let i = segments.length - 1; i >= 0; i--) {
        if (segments[i] === "*") continue;
        const head = segments.slice(0, i);
        const hit =
            i === 0 ? { node: root } : (walk(root, root, head) ?? walk(root, root, ["*", ...head]));
        const parent = hit && structuredBranch(root, deref(root, hit.node));
        const found = parent ? discriminated(root, parent, segments[i]) : null;
        if (found) return found;
    }
    return null;
}

/**
 * @param {SchemaNode} root
 * @param {SchemaNode} node - An object node.
 * @param {string} child - One of its keys.
 * @returns {Record<string, unknown[]> | null}
 */
function discriminated(root, node, child) {
    const branches = (Array.isArray(node.allOf) ? node.allOf : [])
        .map((b) => deref(root, b))
        .filter((b) => b && b.if && b.if.properties && b.then);
    const required = Array.isArray(node.required) ? node.required : [];
    for (const name of required) {
        const values = deref(root, node.properties?.[name])?.enum;
        if (name === child || !Array.isArray(values)) continue;
        const refused = new Set();
        for (const b of branches) {
            const cond = Object.entries(b.if.properties);
            const at = cond.length === 1 && cond[0][0] === name ? cond[0][1] : undefined;
            if (at && "const" in at && b.then.properties?.[child] === false) refused.add(at.const);
        }
        if (refused.size) return { [name]: values.filter((v) => !refused.has(v)) };
    }
    return null;
}

module.exports = { splitKey, locate, refuses, elementKeys, whenOf };
