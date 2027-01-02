/*!
 * @geoleaf/profile-kit — validating a profile
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Validates the profile as it will be written: each file against its JSON Schema, each module
 * file against the parameters its plugin declares, then the checks no schema can make
 * (`checks.ts`). The schemas are compiled at build time into a module of their own, loaded
 * on the first validation — the application never compiles one.
 */

import {
    type Finding,
    checkAddresses,
    checkExtents,
    checkLayer,
    checkLayers,
    checkMenu,
    checkStartView,
    checkWeight,
} from "./checks.js";
import { checkClusterStyles } from "./layer-clustering.js";
import type { ProfileDraft } from "./draft.js";
import { layerIds } from "./draft.js";
import { type JsonObject, type JsonValue, isJsonObject } from "./json.js";
import { getAt, parsePointer } from "./json-pointer.js";
import { CORE_DIR, LAYERS_DIR, PLUGINS_DIR, PROFILE_FILE } from "./paths.js";
import { type Descriptor, type Param, moduleOf, pointerOf } from "./descriptor.js";
import { type SchemaError, schemaFindings } from "./schema-findings.js";

/** One error of a compiled validator, as AJV reports it. */
/** A compiled validator: `true` when valid, its errors on `.errors` otherwise. */
export interface CompiledValidator {
    (data: unknown): boolean;
    errors?: readonly SchemaError[] | null;
}

/** The compiled validators, by schema. */
export type Validators = Readonly<Record<string, CompiledValidator | undefined>>;

/** The validator of a file, by its place in the profile; `null` for a file no schema describes. */
function schemaFor(path: string): string | null {
    if (path === PROFILE_FILE) return "profile";
    const parts = path.split("/");
    if (parts.length === 3 && `${parts[0]}/${parts[1]}` === CORE_DIR) {
        return (parts[2] ?? "").replace(/\.json$/, "");
    }
    if (parts[0] !== LAYERS_DIR) return null;
    if (parts.length === 3) return "layerConfig";
    return parts.length === 4 && parts[2] === "styles" ? "style" : null;
}

function checkSchemas(files: ReadonlyMap<string, JsonObject>, validators: Validators): Finding[] {
    const out: Finding[] = [];
    for (const [path, json] of files) {
        const name = schemaFor(path);
        const validate = name ? validators[name] : undefined;
        if (!validate || validate(json)) continue;
        out.push(...schemaFindings(path, validate.errors ?? []));
    }
    return out;
}

/** Whether a value has the type a parameter declares. */
function hasType(param: Param, value: JsonValue): boolean {
    switch (param.type) {
        case "string":
            return typeof value === "string";
        case "number":
            return typeof value === "number";
        case "integer":
            return Number.isInteger(value);
        case "boolean":
            return typeof value === "boolean";
        case "array":
            return Array.isArray(value);
        case "object":
            return isJsonObject(value);
        default:
            return true;
    }
}

function checkParam(path: string, json: JsonObject, param: Param): Finding | null {
    if (param.key.includes("[]")) return null;
    const pointer = pointerOf(param.key);
    const value = getAt(json, parsePointer(pointer) ?? []);
    if (value === undefined || value === null) return null;
    const at = (key: string, detail?: string): Finding => ({
        severity: "error",
        key,
        path,
        pointer,
        ...(detail !== undefined ? { detail } : {}),
    });
    if (!hasType(param, value)) return at("studio.check.type", param.type);
    if (param.enum && !param.enum.some((v) => v === value)) return at("studio.check.enum");
    if (typeof value === "number" && param.min !== undefined && value < param.min) {
        return at("studio.check.range", String(param.min));
    }
    if (typeof value === "number" && param.max !== undefined && value > param.max) {
        return at("studio.check.range", String(param.max));
    }
    return null;
}

function checkModules(files: ReadonlyMap<string, JsonObject>, descriptor: Descriptor): Finding[] {
    const out: Finding[] = [];
    const prefix = `${PLUGINS_DIR}/`;
    for (const [path, json] of files) {
        if (!path.startsWith(prefix)) continue;
        const module = moduleOf(descriptor, path.slice(prefix.length, -".json".length));
        for (const param of module?.params ?? []) {
            const finding = checkParam(path, json, param);
            if (finding) out.push(finding);
        }
    }
    return out;
}

/** What a validation found, errors first. */
export interface Validation {
    readonly errors: readonly Finding[];
    readonly warnings: readonly Finding[];
}

/**
 * Validates a profile as it will be written.
 *
 * @param draft - The draft, for its layers and data files.
 * @param files - Its documents as they will be written, by path.
 * @param validators - The compiled schemas.
 * @param descriptor - The parameters of each module.
 * @returns The errors, which block writing the profile out, and the warnings.
 */
export function validate(
    draft: ProfileDraft,
    files: ReadonlyMap<string, JsonObject>,
    validators: Validators,
    descriptor: Descriptor
): Validation {
    const findings = [
        ...checkSchemas(files, validators),
        ...checkModules(files, descriptor),
        ...checkLayers(files),
        ...checkMenu(files),
        ...layerIds(draft).flatMap((id) => checkLayer(id, files, draft.assets)),
        ...checkClusterStyles(layerIds(draft), files),
        ...checkExtents(layerIds(draft), files, draft.assets),
        ...checkAddresses(files),
        ...checkWeight(draft.assets),
        ...checkStartView(files, draft.assets),
    ];
    return {
        errors: findings.filter((f) => f.severity === "error"),
        warnings: findings.filter((f) => f.severity === "warning"),
    };
}

let pending: Promise<Validators> | null = null;

/**
 * Loads the compiled schemas, once — a chunk of its own, fetched on the first validation.
 *
 * @returns The validators, by schema.
 */
export function loadValidators(): Promise<Validators> {
    // Named one by one: the module's exports as the declaration types them, nothing else.
    pending ??= import("virtual:profile-kit-validators").then((m): Validators => ({
        basemaps: m.basemaps,
        features: m.features,
        layerConfig: m.layerConfig,
        layers: m.layers,
        mapping: m.mapping,
        menu: m.menu,
        profile: m.profile,
        style: m.style,
        themes: m.themes,
        ui: m.ui,
    }));
    return pending;
}
