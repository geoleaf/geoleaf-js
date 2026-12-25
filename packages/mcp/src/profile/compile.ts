/*!
 * @geoleaf/mcp — compiling a profile, as the server judges it
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The kit validates and compiles a profile for every editor; the server is stricter on one point.
 * An `http:` address is a warning to the kit — a map served over `http:` reads it — but an error
 * here: the preview page and every published map are served to a browser that would fetch it in
 * clear, and an `http:` address is how a profile left in the folder names a service of the
 * machine. Every tool compiles through {@link compileChecked}, so a profile that holds one is
 * neither written, shown nor exported.
 */

import {
    type CompileResult,
    type Finding,
    type ProfileDraft,
    compileProfile,
} from "@geoleaf/profile-kit";

import { compileDeps } from "./open-profile.js";

/** The kit's warnings the server takes as errors. */
const BLOCKING: ReadonlySet<string> = new Set(["studio.check.http"]);

/**
 * Validates and compiles a draft, with the server's own severities.
 *
 * @param draft - The draft.
 * @returns The compiled profile, or the validation that blocks it — the kit's errors, and its
 *   warnings about an `http:` address, as errors.
 */
export async function compileChecked(draft: ProfileDraft): Promise<CompileResult> {
    const result = await compileProfile(draft, await compileDeps());
    const validation = result.kind === "compiled" ? result.profile.validation : result.validation;
    const promoted = validation.warnings.filter((finding) => BLOCKING.has(finding.key));
    if (promoted.length === 0) return result;
    return {
        kind: "blocked",
        validation: {
            errors: [
                ...validation.errors,
                ...promoted.map((finding): Finding => ({ ...finding, severity: "error" })),
            ],
            warnings: validation.warnings.filter((finding) => !BLOCKING.has(finding.key)),
        },
    };
}
