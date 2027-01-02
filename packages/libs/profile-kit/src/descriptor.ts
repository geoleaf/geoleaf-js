/*!
 * @geoleaf/profile-kit — the settings descriptor
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The descriptor lists every parameter a profile file can hold — its type, the field that edits
 * it, its default, its help — and is generated at build time from the sources that state them.
 * It is fetched on demand, the first time a file's form opens, so a studio opened only to manage
 * layers never pays for it.
 *
 * A file of the draft is matched to its list here: `profile.json` and the core files by name,
 * the layer and style files by their place in the tree, a module file by its module id.
 */

import type { DefaultLookup } from "./materialize.js";
import type { JsonValue } from "./json.js";
import { formatPointer } from "./json-pointer.js";
import { CORE_DIR, LAYERS_DIR, PLUGINS_DIR, PROFILE_FILE } from "./paths.js";

/** One parameter of a file, as the generator wrote it. */
export interface Param {
    /** Dotted key from the file's root; `[]` stands for each element of a collection. */
    readonly key: string;
    readonly type: string;
    /** The field that edits it: a field-renderer component id, `collection` or `json`. */
    readonly widget: string;
    readonly default?: JsonValue;
    readonly enum?: readonly JsonValue[];
    /** For a list of values: those it admits. */
    readonly choices?: readonly JsonValue[];
    readonly min?: number;
    readonly max?: number;
    /** For a collection: an ordered `list`, or a `map` keyed by id. */
    readonly collection?: "list" | "map";
    /**
     * The values of its object's discriminant under which the schema accepts the key
     * (`{ kind: ["wms"] }`); absent when it holds under every value.
     */
    readonly when?: Readonly<Record<string, readonly JsonValue[]>>;
    readonly help: string;
    /** The inventory status: `used`, `partial`, `legacy`, `dead`… */
    readonly status: string;
    /** Applied by the running map; otherwise read when the profile loads. */
    readonly live?: true;
    readonly advanced?: true;
}

/** The generated descriptor. */
export interface Descriptor {
    readonly format: number;
    readonly files: Readonly<Record<string, readonly Param[]>>;
    readonly modules: Readonly<
        Record<string, { readonly origin: string; readonly params: readonly Param[] }>
    >;
    readonly outside: readonly string[];
}

/** What a file of the draft is, for its form. */
export interface FileEntry {
    /** Every parameter of the file. */
    readonly params: readonly Param[];
    /** For a module file: whether a plugin or an in-core capability reads it. */
    readonly origin?: string;
}

let pending: Promise<Descriptor> | null = null;

/**
 * Fetches the descriptor, once.
 *
 * @returns The descriptor; later calls share the first fetch.
 */
export function loadDescriptor(): Promise<Descriptor> {
    // The JSON's inferred type is a union of literal shapes whose missing keys are `never`, which
    // `exactOptionalPropertyTypes` will not read as `Param`. The file is written by the generator
    // and held equal to it byte for byte by its gate: its shape is the generator's, not a guess.
    pending ??= import("./generated/descriptor.json").then(
        (module) => module.default as unknown as Descriptor
    );
    return pending;
}

/**
 * A module of the descriptor, by the name of its file. An own key only: the name comes from a file
 * of the profile, and `constructor` or `toString` names a member every object inherits.
 *
 * @param descriptor - The descriptor.
 * @param id - The name of the file, without its extension.
 * @returns The module, or `undefined` when the descriptor has none of that name.
 */
export function moduleOf(
    descriptor: Descriptor,
    id: string
): Descriptor["modules"][string] | undefined {
    return Object.hasOwn(descriptor.modules, id) ? descriptor.modules[id] : undefined;
}

/**
 * The parameters of a file of the draft.
 *
 * @param descriptor - The descriptor.
 * @param path - The file, by profile-relative path.
 * @returns Its entry, or `null` for a file the descriptor does not describe.
 * @example
 * entryFor(descriptor, "config/core/ui.json")?.params[0]?.key; // "ui.theme", say
 * entryFor(descriptor, "config/plugins/measure.json")?.origin; // "plugin"
 */
export function entryFor(descriptor: Descriptor, path: string): FileEntry | null {
    const parts = path.split("/");
    if (path === PROFILE_FILE) return listed(descriptor, PROFILE_FILE);
    if (parts.length === 3 && `${parts[0]}/${parts[1]}` === CORE_DIR) {
        return listed(descriptor, path);
    }
    if (parts.length === 3 && `${parts[0]}/${parts[1]}` === PLUGINS_DIR) {
        const module = moduleOf(descriptor, (parts[2] ?? "").replace(/\.json$/, ""));
        return module ? { params: module.params, origin: module.origin } : null;
    }
    if (parts[0] === LAYERS_DIR && parts.length === 3) {
        return listed(descriptor, "layers/<id>/<id>_config.json");
    }
    if (parts[0] === LAYERS_DIR && parts.length === 4 && parts[2] === "styles") {
        return listed(descriptor, "layers/<id>/styles/<style>.json");
    }
    return null;
}

/**
 * The pointer of a key that names one value — not an element of a collection.
 *
 * @param key - A dotted descriptor key, without `[]`.
 * @returns The JSON pointer.
 * @example
 * pointerOf("ui.theme"); // "/ui/theme"
 */
export function pointerOf(key: string): string {
    return formatPointer(key.split("."));
}

/**
 * Whether a key's `when` condition holds for a file's content: the value of each discriminant it
 * names — read at the nearest object on the key's path that carries it — is one it accepts. A key
 * without a condition always holds; a discriminant absent from the file holds nothing.
 *
 * @param param - The key.
 * @param params - The file's parameters, where the discriminant is found.
 * @param read - Reads a value of the file by pointer.
 * @returns `true` when the form should offer the key.
 * @example
 * // data.raster.layers is accepted under `kind: "wms"` only
 * whenHolds(layersParam, params, () => "wms"); // true
 */
export function whenHolds(
    param: Param,
    params: readonly Param[],
    read: (pointer: string) => JsonValue | undefined
): boolean {
    if (!param.when) return true;
    const path = param.key.split(".");
    return Object.entries(param.when).every(([name, values]) => {
        for (let i = path.length - 1; i > 0; i--) {
            const key = [...path.slice(0, i), name].join(".");
            if (params.some((p) => p.key === key))
                return values.includes(read(pointerOf(key)) ?? null);
        }
        return false;
    });
}

/**
 * The defaults the code applies to a file, by pointer — what `materialize` weighs a value
 * against. A key inside a collection has no default of its own here: the collection is written
 * whole.
 *
 * @param params - The file's parameters.
 * @returns The lookup.
 */
export function defaultsOf(params: readonly Param[]): DefaultLookup {
    const byPointer = new Map<string, JsonValue>();
    for (const p of params) {
        if (p.default !== undefined && !p.key.includes("[]")) {
            byPointer.set(pointerOf(p.key), p.default);
        }
    }
    return (pointer) => {
        const value = byPointer.get(pointer);
        return value === undefined ? undefined : { value };
    };
}

function listed(descriptor: Descriptor, name: string): FileEntry | null {
    const params = Object.hasOwn(descriptor.files, name) ? descriptor.files[name] : undefined;
    return params ? { params } : null;
}
