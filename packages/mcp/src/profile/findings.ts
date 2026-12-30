/*!
 * @geoleaf/mcp — validation findings, as a client reads them
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The kit reports a finding as a translation key for the studio's dictionaries
 * (`studio.check.type`, `studio.schema.required`…). A model needs no dictionary: the server
 * hands back the key without its editor prefix as a stable `code` (`check.type`,
 * `schema.required`), with the file, the JSON pointer and the one name the finding carries.
 *
 * The file, the pointer and the name are read from a profile on disk, which anyone may have
 * written: each is cleaned and bounded, and a validation hands back at most
 * {@link MAX_FINDINGS} errors and as many warnings.
 */

import type { Finding, Validation } from "@geoleaf/profile-kit";

import { MAX_PATH, boundedText, safeText } from "../net/sniff.js";
import type { ToolJson } from "../tool.js";

/** Errors, and warnings, handed back by one validation; the others are counted. */
export const MAX_FINDINGS = 100;

/** What a client is told to do about a finding whose code does not say it. */
const NOTES: Readonly<Record<string, string>> = {
    "check.projected":
        "the coordinates are not longitudes and latitudes in degrees, and the map converts none: get the data in EPSG:4326 (a WFS: srsName=EPSG:4326), or prepare it again from columns of WGS 84 coordinates",
};

/** The prefix of the studio's translation keys, dropped from the codes. */
const EDITOR_PREFIX = "studio.";

/** The finding of a layer that a plugin reads. */
const PLUGIN_NEEDED = "studio.check.plugin";

/**
 * One finding, for a client.
 *
 * @param finding - As the kit reports it.
 * @returns `{ code, file, pointer?, detail?, note? }` — `note`, the server's own sentence, says
 *   what to do when the code does not; file and pointer cut at {@link MAX_PATH} code
 *   points, the name as {@link safeText} bounds it, each cleaned of control and invisible characters.
 */
export function findingJson(finding: Finding): { readonly [key: string]: ToolJson } {
    const code = finding.key.startsWith(EDITOR_PREFIX)
        ? finding.key.slice(EDITOR_PREFIX.length)
        : finding.key;
    return {
        code,
        file: boundedText(finding.path, MAX_PATH),
        ...(finding.pointer !== undefined
            ? { pointer: boundedText(finding.pointer, MAX_PATH) }
            : {}),
        ...(finding.detail !== undefined ? { detail: safeText(finding.detail) } : {}),
        ...(NOTES[code] !== undefined ? { note: NOTES[code] } : {}),
    };
}

/** A plugin ten layers need is one thing to know, not ten: the first layer that needs it says so. */
function oncePerPlugin(warnings: readonly Finding[]): readonly Finding[] {
    const said = new Set<string | undefined>();
    return warnings.filter(({ key, detail }) => {
        if (key !== PLUGIN_NEEDED) return true;
        if (said.has(detail)) return false;
        said.add(detail);
        return true;
    });
}

/**
 * A validation, for a client: errors block, warnings inform.
 *
 * @param validation - As the kit returns it.
 * @returns `{ errors: [...], warnings: [...] }`, at most {@link MAX_FINDINGS} of each, and
 *   `omitted: { errors, warnings }` counting the others when there are any.
 */
export function validationJson(validation: Validation): {
    readonly errors: ToolJson[];
    readonly warnings: ToolJson[];
    readonly omitted?: { readonly errors: number; readonly warnings: number };
} {
    const errors = validation.errors.slice(0, MAX_FINDINGS).map(findingJson);
    const said = oncePerPlugin(validation.warnings);
    const warnings = said.slice(0, MAX_FINDINGS).map(findingJson);
    const omitted = {
        errors: validation.errors.length - errors.length,
        warnings: said.length - warnings.length,
    };
    return omitted.errors + omitted.warnings > 0
        ? { errors, warnings, omitted }
        : { errors, warnings };
}
