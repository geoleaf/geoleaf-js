/*!
 * @geoleaf/profile-kit — what a schema refuses, said in the author's language, once per cause
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The compiled validators report in English, one line per schema branch tried: an object that
 * matches none of a `oneOf` gives one line for each branch, then one for the `oneOf` itself. Shown
 * as they come, three lines in English said that `label.enabled` was missing, and the link led to
 * the title of the file.
 *
 * Here each error becomes a translation key with the one name it needs — a property, a type, the
 * allowed values —, never the validator's own sentence. The branches of a `oneOf` or an `anyOf`
 * collapse to the one cause they share: the properties they require (« declare one of: display,
 * edit »), or a single line saying no form fits. A missing property points at itself, so the link
 * focuses its field.
 */

import type { Finding } from "./checks.js";
import { formatPointer, parsePointer } from "./json-pointer.js";

/** An error of a compiled validator, as it reaches the editor. */
export interface SchemaError {
    readonly instancePath: string;
    readonly keyword: string;
    readonly schemaPath?: string;
    readonly params?: Readonly<Record<string, unknown>>;
    readonly message?: string;
}

/** Keywords that try several branches, each reporting its own errors. */
const BRANCHING = new Set(["oneOf", "anyOf"]);

/**
 * Turns the errors of one file into findings: translated, grouped by cause.
 *
 * @param path - The file, by profile-relative path.
 * @param errors - What its validator reported.
 * @returns The findings, errors all, in the order of their causes.
 */
export function schemaFindings(path: string, errors: readonly SchemaError[]): Finding[] {
    const taken = new Set<SchemaError>();
    const out: Finding[] = [];
    // Outermost first: a validator reports a nested branching before the one that holds it.
    const branchings = errors
        .filter((e) => BRANCHING.has(e.keyword))
        .sort((a, b) => (a.schemaPath ?? "").length - (b.schemaPath ?? "").length);
    for (const branching of branchings) {
        if (taken.has(branching)) continue;
        const prefix = `${branching.schemaPath ?? ""}/`;
        const branches = errors.filter(
            (e) =>
                e !== branching &&
                !!branching.schemaPath &&
                // A schema path is relative to its reference: two branchings may share one, so
                // the branch must also lie under the same place of the data.
                isUnder(e.instancePath, branching.instancePath) &&
                e.schemaPath?.startsWith(prefix)
        );
        taken.add(branching);
        for (const e of branches) taken.add(e);
        out.push(...collapse(path, branching, branches));
    }
    for (const error of errors) {
        if (!taken.has(error)) out.push(one(path, error));
    }
    return dedupe(out);
}

/** The branches of a `oneOf` or `anyOf`, said by the cause they share. */
function collapse(path: string, branching: SchemaError, branches: SchemaError[]): Finding[] {
    const required = branches.filter((e) => e.keyword === "required");
    const at = branching.instancePath;
    if (required.length > 0 && required.length === branches.length) {
        const names = [...new Set(required.map(missing).filter((n): n is string => !!n))];
        if (names.length > 1) {
            return [finding(path, "studio.schema.requireOne", at, names.join(", "))];
        }
    }
    if (required.length > 0) return required.map((e) => one(path, e));
    return [finding(path, "studio.schema.noForm", at)];
}

/** One error, translated. */
function one(path: string, error: SchemaError): Finding {
    const params = error.params ?? {};
    const at = error.instancePath;
    switch (error.keyword) {
        case "required": {
            const name = missing(error);
            return name
                ? finding(path, "studio.schema.required", child(at, name), name)
                : finding(path, "studio.schema.invalid", at, error.keyword);
        }
        case "type":
            return finding(path, "studio.schema.type", at, text(params["type"]));
        case "enum":
            return finding(path, "studio.schema.enum", at, list(params["allowedValues"]));
        case "const":
            return finding(path, "studio.schema.enum", at, list([params["allowedValue"]]));
        case "additionalProperties": {
            // The name is the file's own key: anyone may have written it, at any length.
            const name = text(params["additionalProperty"]);
            return finding(path, "studio.schema.additional", child(at, name), name);
        }
        case "minimum":
        case "exclusiveMinimum":
        case "maximum":
        case "exclusiveMaximum":
            return finding(path, "studio.schema.range", at, bound(error.keyword, params["limit"]));
        case "minLength":
        case "maxLength":
        case "minItems":
        case "maxItems":
            return finding(path, `studio.schema.${error.keyword}`, at, text(params["limit"]));
        case "pattern":
        case "format":
            return finding(path, "studio.schema.pattern", at);
        default:
            return finding(path, "studio.schema.invalid", at, error.keyword);
    }
}

/** The longest name a finding carries, in code points: a key read from a file can be crafted. */
const MAX_DETAIL = 256;

/**
 * The name a finding carries: control and invisible characters removed, cut at
 * {@link MAX_DETAIL} code points, a pair never split. The pointer stays whole: it leads the
 * editor to the key.
 */
function detailText(value: string): string {
    const clean = value
        .slice(0, MAX_DETAIL * 16)
        .replace(/[\p{Cc}\u2028\u2029]/gu, " ")
        .replace(/\uDB40[\uDC00-\uDC7F]/g, "")
        .replace(
            /[\p{Cf}\p{Cs}\p{Co}\p{Default_Ignorable_Code_Point}\p{Variation_Selector}\u2800]/gu,
            ""
        );
    const points = Array.from(clean);
    return points.length > MAX_DETAIL ? `${points.slice(0, MAX_DETAIL - 1).join("")}…` : clean;
}

function finding(path: string, key: string, pointer: string, detail?: string): Finding {
    return {
        severity: "error",
        key,
        path,
        pointer,
        ...(detail !== undefined ? { detail: detailText(detail) } : {}),
    };
}

/** The property a `required` error names. */
function missing(error: SchemaError): string | null {
    const name = error.params?.["missingProperty"];
    return typeof name === "string" && name ? name : null;
}

function isUnder(pointer: string, base: string): boolean {
    return pointer === base || pointer.startsWith(`${base}/`);
}

/** The pointer of a property under another. */
function child(pointer: string, name: string): string {
    const keys = parsePointer(pointer) ?? [];
    return formatPointer([...keys, name]);
}

function text(value: unknown): string {
    if (Array.isArray(value)) return value.map(text).join(", ");
    return typeof value === "string" || typeof value === "number" ? String(value) : "";
}

function list(values: unknown): string {
    return Array.isArray(values) ? values.map((v) => JSON.stringify(v)).join(", ") : "";
}

function bound(keyword: string, limit: unknown): string {
    const sign = { minimum: "≥", exclusiveMinimum: ">", maximum: "≤", exclusiveMaximum: "<" }[
        keyword
    ];
    return `${sign ?? ""} ${text(limit)}`.trim();
}

/** The same cause at the same place, said once. */
function dedupe(findings: Finding[]): Finding[] {
    const seen = new Set<string>();
    return findings.filter((f) => {
        const id = `${f.key}|${f.pointer ?? ""}|${f.detail ?? ""}`;
        if (seen.has(id)) return false;
        seen.add(id);
        return true;
    });
}
