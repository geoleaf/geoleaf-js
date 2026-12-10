/*!
 * @geoleaf-plugins/studio — compiling a profile
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * What the export and the publication share: validate the draft, write out its documents, compile
 * the bundle with the same assembly the deploy script runs, and name it by its content. A profile
 * with an error is not compiled.
 */

import { assembleBundle } from "@geoleaf/profile-bundle";
import type { DataAsset } from "../domain/assets.js";
import type { ProfileDraft } from "../domain/draft.js";
import type { JsonObject } from "../domain/json.js";
import type { DefaultLookup } from "../domain/materialize.js";
import { PROFILE_FILE } from "../domain/paths.js";
import { bundleFileName, writeOut } from "../domain/profile-out.js";
import { type Validation, type Validators, validate } from "./validate.js";
import type { Descriptor } from "./descriptor.js";
import { defaultsOf, entryFor } from "./descriptor.js";

/** What compiling needs from outside the domain. */
interface CompileDeps {
    readonly descriptor: Descriptor;
    readonly validators: Validators;
    /** The hexadecimal SHA-256 of some bytes. */
    digest(bytes: Uint8Array<ArrayBuffer>): Promise<string>;
}

/** A profile ready to be written: its documents, its bundle, its data files. */
export interface CompiledProfile {
    readonly id: string;
    /** The source documents, `profile.json` naming the bundle, by path in draft order. */
    readonly sources: ReadonlyMap<string, JsonObject>;
    /** The bundle's name, next to `profile.json`. */
    readonly bundleFile: string;
    /** The bundle, as written. */
    readonly bundleText: string;
    /** The data and companion files. */
    readonly assets: readonly DataAsset[];
    /** The warnings validation left. */
    readonly validation: Validation;
}

/** The outcome of compiling. */
export type CompileResult =
    | { readonly kind: "compiled"; readonly profile: CompiledProfile }
    | { readonly kind: "blocked"; readonly validation: Validation };

/** The outcome of writing out and validating a draft. */
type SourcesResult =
    | {
          readonly kind: "valid";
          readonly sources: Map<string, JsonObject>;
          readonly validation: Validation;
      }
    | { readonly kind: "blocked"; readonly validation: Validation };

/**
 * Writes out a draft's documents and validates them.
 *
 * @param draft - The draft.
 * @param deps - Descriptor and validators.
 * @returns The documents as they will be written, or the validation that blocks them.
 */
function writeOutValid(draft: ProfileDraft, deps: Omit<CompileDeps, "digest">): SourcesResult {
    const noDefaults: DefaultLookup = () => undefined;
    const defaultsFor = (path: string): DefaultLookup => {
        const entry = entryFor(deps.descriptor, path);
        return entry ? defaultsOf(entry.params) : noDefaults;
    };
    const sources = writeOut(draft, defaultsFor);
    const validation = validate(draft, sources, deps.validators, deps.descriptor);
    if (validation.errors.length > 0) return { kind: "blocked", validation };
    return { kind: "valid", sources, validation };
}

/**
 * Compiles the bundle of written-out documents and names it by its content.
 *
 * @param id - The profile identifier.
 * @param sources - The documents as they will be written, by path.
 * @param digest - The hexadecimal SHA-256 of some bytes.
 * @returns The documents with `profile.json` naming the bundle, the bundle's name and text.
 */
export async function bundleSources(
    id: string,
    sources: ReadonlyMap<string, JsonObject>,
    digest: CompileDeps["digest"]
): Promise<{ sources: Map<string, JsonObject>; bundleFile: string; bundleText: string }> {
    const profile = sources.get(PROFILE_FILE) ?? {};
    // A written-out profile always carries its manifest, hence is modular: never `null` here.
    const bundle = assembleBundle(profile, id, (path) => sources.get(path));
    const bundleText = JSON.stringify(bundle, null, 2);
    const bundleFile = bundleFileName(await digest(new TextEncoder().encode(bundleText)));
    const named = new Map(sources);
    named.set(PROFILE_FILE, { ...profile, bundleFile });
    return { sources: named, bundleFile, bundleText };
}

/**
 * Validates and compiles a draft.
 *
 * @param draft - The draft.
 * @param deps - Descriptor, validators, digest.
 * @returns The compiled profile, or the validation that blocks it.
 */
export async function compileProfile(
    draft: ProfileDraft,
    deps: CompileDeps
): Promise<CompileResult> {
    const written = writeOutValid(draft, deps);
    if (written.kind === "blocked") return written;
    const out = await bundleSources(draft.id, written.sources, deps.digest);
    return {
        kind: "compiled",
        profile: {
            id: draft.id,
            ...out,
            assets: [...draft.assets.values()],
            validation: written.validation,
        },
    };
}
