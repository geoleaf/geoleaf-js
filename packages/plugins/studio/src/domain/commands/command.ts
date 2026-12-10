/*!
 * @geoleaf-plugins/studio — the command contract
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * What every change to the draft is: a label for the history and the status line, and a pure
 * function from one draft to the next — with `withFiles`, which builds that next draft. The
 * commands themselves live beside this file.
 */

import type { DataAsset } from "../assets.js";
import type { DraftFile, ProfileDraft } from "../draft.js";
import { keyState } from "../materialize.js";
import { PROFILE_FILE, isIdentifier } from "../paths.js";

/**
 * One change to the draft, as the user asked for it.
 *
 * There is no `revert`: the draft is immutable, so undoing a command means going back to the
 * draft that preceded it, which the history keeps. A hand-written inverse is a second
 * implementation of the same change, free to drift from the first.
 */
export interface Command {
    /** Translation key of what the command did — announced on undo and redo. */
    readonly labelKey: string;
    /** Values substituted into the label (`{id}` → the layer identifier). */
    readonly labelParams: Readonly<Record<string, string>>;
    /**
     * The route of the tab the command leads to (`["layers", "sites"]`), when it creates one —
     * shown after the command runs and again when it is redone, so the user lands where the
     * change is. Absent: the route stays where it was.
     */
    readonly target?: readonly string[];
    /**
     * Applies the change.
     *
     * @param draft - The current draft, never modified.
     * @returns The new draft — the same object when the command has nothing to change.
     */
    apply(draft: ProfileDraft): ProfileDraft;
}

/**
 * Returns a copy of the draft with some files replaced, added or removed.
 *
 * @param draft - The draft to derive from.
 * @param set - Files to add or replace, by path.
 * @param remove - Paths to drop.
 * @returns The new draft; untouched files are shared with `draft`, and so are its data files. Its
 *   identifier is the one `profile.json` now declares, when valid — the application reads the
 *   profile's folder by that `id`, so the archive, its folder and the publication follow it.
 */
export function withFiles(
    draft: ProfileDraft,
    set: readonly DraftFile[],
    remove: readonly string[] = []
): ProfileDraft {
    const files = new Map(draft.files);
    for (const path of remove) files.delete(path);
    for (const file of set) files.set(file.path, file);
    return { id: declaredId(files.get(PROFILE_FILE)) ?? draft.id, files, assets: draft.assets };
}

/** The identifier `profile.json` declares, when it is a valid one. */
function declaredId(profile: DraftFile | undefined): string | null {
    if (!profile) return null;
    const { value } = keyState(profile, "/id");
    return typeof value === "string" && isIdentifier(value) ? value : null;
}

/**
 * Returns a copy of the draft with some data files replaced, added or removed.
 *
 * @param draft - The draft to derive from.
 * @param set - Data files to add or replace, by path.
 * @param remove - Paths to drop.
 * @returns The new draft; its JSON files are shared with `draft`.
 */
export function withAssets(
    draft: ProfileDraft,
    set: readonly DataAsset[],
    remove: readonly string[] = []
): ProfileDraft {
    const assets = new Map(draft.assets);
    for (const path of remove) assets.delete(path);
    for (const asset of set) assets.set(asset.path, asset);
    return { id: draft.id, files: draft.files, assets };
}
