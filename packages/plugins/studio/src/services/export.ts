/*!
 * @geoleaf-plugins/studio — exporting a profile as an archive
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Lays out a compiled profile as the files of its archive, under one folder named after the
 * profile: sources, bundle, data and companion files from the byte store, and the generated
 * README. Every path is checked against the profile structure once more on the way out — the
 * archive can only hold what the studio recognises.
 */

import { type ProfileDraft, layerIds } from "../domain/draft.js";
import { isSafeProfilePath, layerConfigPath } from "../domain/paths.js";
import { profileFileKind } from "../domain/profile-tree.js";
import { sourceText } from "../domain/profile-out.js";
import { type Translate, readmeText } from "../domain/readme.js";
import { pluginsRequiredBy } from "../domain/source.js";
import type { CompiledProfile } from "./compile.js";
import type { AssetStore } from "./persistence.js";

/** The README at the root of an exported profile. */
const README_FILE = "README.md";

/** Thrown when a file of the profile cannot be laid out; nothing is exported. */
export class ExportError extends Error {
    /**
     * @param reason - What went wrong.
     * @param path - The file concerned.
     */
    constructor(
        readonly reason: "unsafe-path" | "missing-bytes",
        readonly path: string
    ) {
        super(`Export failed (${reason}): ${path}`);
        this.name = "ExportError";
    }
}

function checked(path: string): string {
    const kind = isSafeProfilePath(path) ? profileFileKind(path) : null;
    if (kind === null) throw new ExportError("unsafe-path", path);
    return path;
}

/** The plugins the draft's layers need, sorted. */
function requiredPlugins(compiled: CompiledProfile, draft: ProfileDraft): string[] {
    const out = new Set<string>();
    for (const id of layerIds(draft)) {
        const config = compiled.sources.get(layerConfigPath(id));
        if (config) for (const plugin of pluginsRequiredBy(config)) out.add(plugin);
    }
    return [...out].sort();
}

/**
 * The files of the archive of a compiled profile.
 *
 * @param compiled - The compiled profile.
 * @param draft - Its draft, for the README.
 * @param store - Where the bytes of the data files are.
 * @param t - The studio's translation, for the README.
 * @returns The files, by path under `<id>/`.
 * @throws {ExportError} When a path is not one of a profile, or bytes are missing from the store.
 */
export async function archiveFiles(
    compiled: CompiledProfile,
    draft: ProfileDraft,
    store: AssetStore,
    t: Translate
): Promise<Map<string, Uint8Array>> {
    const encoder = new TextEncoder();
    const root = `${compiled.id}/`;
    const out = new Map<string, Uint8Array>();
    for (const [path, json] of compiled.sources) {
        out.set(root + checked(path), encoder.encode(sourceText(json)));
    }
    out.set(root + checked(compiled.bundleFile), encoder.encode(compiled.bundleText));
    for (const asset of compiled.assets) {
        const blob = await store.get(asset.key);
        if (!blob) throw new ExportError("missing-bytes", asset.path);
        out.set(root + checked(asset.path), new Uint8Array(await blob.arrayBuffer()));
    }
    const profile = compiled.sources.get("profile.json") ?? {};
    const label = typeof profile["label"] === "string" ? profile["label"] : compiled.id;
    const readme = readmeText(
        {
            id: compiled.id,
            label,
            plugins: requiredPlugins(compiled, draft),
            bundleFile: compiled.bundleFile,
        },
        t
    );
    out.set(root + README_FILE, encoder.encode(readme));
    return out;
}
