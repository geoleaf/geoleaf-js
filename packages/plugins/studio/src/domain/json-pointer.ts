/*!
 * @geoleaf-plugins/studio — JSON pointers into a profile file
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The address of one key inside a profile file, written as a JSON pointer (RFC 6901):
 * `/ui/theme`, `/basemaps/street/label`. A pointer is what the draft stores for each key the
 * user set, so it is read back from the browser store like any untrusted input: a pointer that
 * names `__proto__`, `constructor` or `prototype` is refused here, before any write follows it.
 *
 * Reads and writes never modify their argument: a write copies the objects along its path and
 * shares the rest, as the draft does with its files.
 */

import { type JsonObject, type JsonValue, isJsonObject, isUnsafeKey } from "./json.js";

/**
 * Splits a pointer into its keys.
 *
 * @param pointer - `""` (the whole file) or a string starting with `/`.
 * @returns The unescaped keys, or `null` for a malformed pointer or one naming an unsafe key.
 * @example
 * parsePointer("/a~1b/c"); // ["a/b", "c"]
 * parsePointer("/__proto__/x"); // null
 */
export function parsePointer(pointer: string): string[] | null {
    if (pointer === "") return [];
    if (!pointer.startsWith("/")) return null;
    const keys = pointer
        .slice(1)
        .split("/")
        .map((k) => k.replace(/~1/g, "/").replace(/~0/g, "~"));
    return keys.some(isUnsafeKey) ? null : keys;
}

/**
 * Tells whether a value is a pointer to one key — not the whole file — naming no unsafe key.
 * The draft stores such pointers and reads them back from the browser store, so each one is
 * checked here before any write follows it.
 *
 * @param value - Any JSON value.
 * @returns `true` for a well-formed, non-empty, safe pointer.
 * @example
 * isKeyPointer("/ui/theme"); // true
 * isKeyPointer(""); // false — the whole file is not a key
 * isKeyPointer("/__proto__"); // false
 */
export function isKeyPointer(value: JsonValue | undefined): value is string {
    return typeof value === "string" && Boolean(parsePointer(value)?.length);
}

/**
 * Writes keys as a pointer.
 *
 * @param keys - The keys, unescaped.
 * @returns The pointer.
 * @example
 * formatPointer(["a/b", "c"]); // "/a~1b/c"
 */
export function formatPointer(keys: readonly string[]): string {
    return keys.map((k) => `/${k.replace(/~/g, "~0").replace(/\//g, "~1")}`).join("");
}

/**
 * Reads the value at a path.
 *
 * @param root - A JSON value.
 * @param keys - From {@link parsePointer}.
 * @returns The value, or `undefined` when the path does not exist.
 */
export function getAt(root: JsonValue, keys: readonly string[]): JsonValue | undefined {
    let node: JsonValue | undefined = root;
    for (const key of keys) {
        if (Array.isArray(node)) node = isIndex(key, node.length) ? node[Number(key)] : undefined;
        else if (isJsonObject(node) && Object.hasOwn(node, key)) node = node[key];
        else return undefined;
    }
    return node;
}

/**
 * Returns a copy of `root` with `value` written at the path; missing objects on the way are
 * created. An array on the way is followed by index, and only an existing index is written.
 *
 * @param root - The file content.
 * @param keys - A non-empty path from {@link parsePointer}.
 * @param value - The value to write.
 * @returns The new content, or `root` itself when the path cannot be written (a scalar or a
 *   missing array index on the way).
 */
export function setAt(root: JsonObject, keys: readonly string[], value: JsonValue): JsonObject {
    const out = writeAt(root, keys, 0, value);
    return isJsonObject(out) ? out : root;
}

/**
 * Returns a copy of `root` without the value at the path. Every object or array the removal
 * leaves empty on the way is removed too — a profile keeps no empty container the user did not
 * write — but a container that was already empty elsewhere is left as it was.
 *
 * @param root - The file content.
 * @param keys - A non-empty path from {@link parsePointer}.
 * @returns The new content, or `root` itself when nothing is at the path.
 */
export function removeAt(root: JsonObject, keys: readonly string[]): JsonObject {
    if (keys.length === 0 || getAt(root, keys) === undefined) return root;
    const out = dropAt(root, keys, 0);
    return isJsonObject(out) ? out : {};
}

function writeAt(
    node: JsonValue | undefined,
    keys: readonly string[],
    depth: number,
    value: JsonValue
): JsonValue | undefined {
    if (depth === keys.length) return value;
    const key = keys[depth] as string;
    if (Array.isArray(node)) {
        if (!isIndex(key, node.length)) return undefined;
        const index = Number(key);
        const child = writeAt(node[index], keys, depth + 1, value);
        if (child === undefined) return undefined;
        return node.map((item, i) => (i === index ? child : item));
    }
    if (node !== undefined && !isJsonObject(node)) return undefined;
    const base: JsonObject = node ?? {};
    const child = writeAt(Object.hasOwn(base, key) ? base[key] : undefined, keys, depth + 1, value);
    return child === undefined ? undefined : withKey(base, key, child);
}

/** @returns The container without the path, `undefined` when it became empty. */
function dropAt(node: JsonValue, keys: readonly string[], depth: number): JsonValue | undefined {
    const key = keys[depth] as string;
    const last = depth === keys.length - 1;
    if (Array.isArray(node)) {
        const index = Number(key);
        const child = last ? undefined : dropAt(node[index] as JsonValue, keys, depth + 1);
        const copy =
            child === undefined
                ? node.filter((_, i) => i !== index)
                : node.map((item, i) => (i === index ? child : item));
        return copy.length ? copy : undefined;
    }
    const obj = node as JsonObject;
    const child = last ? undefined : dropAt(obj[key] as JsonValue, keys, depth + 1);
    const copy = child === undefined ? withoutKey(obj, key) : withKey(obj, key, child);
    return Object.keys(copy).length ? copy : undefined;
}

/** A copy with one key set — DEFINED, so no key can reach a prototype setter. */
function withKey(obj: JsonObject, key: string, value: JsonValue): JsonObject {
    const copy: JsonObject = { ...obj };
    Object.defineProperty(copy, key, {
        value,
        enumerable: true,
        writable: true,
        configurable: true,
    });
    return copy;
}

function withoutKey(obj: JsonObject, key: string): JsonObject {
    const copy: JsonObject = { ...obj };
    delete copy[key];
    return copy;
}

function isIndex(key: string, length: number): boolean {
    return /^(0|[1-9]\d*)$/.test(key) && Number(key) < length;
}
