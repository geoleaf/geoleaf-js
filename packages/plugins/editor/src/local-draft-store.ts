/*!
 * @geoleaf-plugins/editor — The entry kept across a reload: its place in the session store
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Where the entries live and what is read back of them: the keys of the active profile, the write,
 * the purge, and the judgement of an entry found — unreadable, layer no longer editable, schema
 * changed. Part of the chunk fetched on demand (`local-draft-engine.ts`).
 *
 * An entry keeps its key from its first write to its end. The first of a profile takes the bare
 * key; one written while another is still kept takes the next rank (`…#2`), and leaves that other
 * where it is.
 */

import type { FieldConfig } from "@geoleaf/field-renderer";
import { getGeoLeaf } from "@geoleaf/host-runtime";

import { getEditableLayers } from "./config.js";
import {
    LOCAL_DRAFT_KEY_PREFIX,
    localDraftDeps,
    type LocalDraft,
    type LocalDraftDiscard,
} from "./local-draft.js";

/** The first session-storage key of the active profile, or `null` when it has no id. */
function localDraftKey(): string | null {
    const profile: unknown = getGeoLeaf()?.Config?.getActiveProfile?.();
    const id: unknown = profile && typeof profile === "object" ? Reflect.get(profile, "id") : null;
    return typeof id === "string" && id ? `${LOCAL_DRAFT_KEY_PREFIX}${id}` : null;
}

/** The session storage, or `null` where the browser refuses it. */
function localDraftStore(): Storage | null {
    try {
        return globalThis.sessionStorage ?? null;
    } catch {
        return null;
    }
}

/**
 * The ordered `id:type` of a schema's fields — what tells a form that changed from one that
 * did not.
 *
 * @param schema - A layer's form schema.
 * @returns The fingerprint.
 * @example
 * schemaFingerprint([{ id: "nom", type: "text", label: "Nom" }]); // → "nom:text"
 */
export function schemaFingerprint(schema: readonly FieldConfig[]): string {
    return schema.map((field) => `${field.id}:${field.type}`).join("|");
}

/** The first key of the active profile that holds nothing, or `null` for a profile without id. */
function _freeKey(store: Storage): string | null {
    const first = localDraftKey();
    let key = first;
    for (let rank = 2; key !== null && store.getItem(key) !== null; rank++)
        key = `${first}#${rank}`;
    return key;
}

/**
 * Writes an entry of the active profile. Throws what the store throws — full, or refused.
 *
 * @param draft - The entry.
 * @param key - The key this entry already has; `null` for its first write, which takes a free one.
 * @returns The entry's key, or `null` when nothing can be written (no store, a profile without id).
 * @example
 * key = writeLocalDraft(draft, key);
 */
export function writeLocalDraft(draft: LocalDraft, key: string | null): string | null {
    const store = localDraftStore();
    const own = key ?? (store && _freeKey(store));
    if (!store || !own) return null;
    store.setItem(own, JSON.stringify(draft));
    return own;
}

/**
 * Erases one entry.
 *
 * @param key - The entry's key, as {@link writeLocalDraft} or {@link readLocalDraft} gave it.
 * @example
 * purgeLocalDraft(key);
 */
export function purgeLocalDraft(key: string): void {
    try {
        localDraftStore()?.removeItem(key);
    } catch {
        // Nothing to erase where the store is refused.
    }
}

const _KINDS: readonly unknown[] = ["shape", "capture"];

const _isRecord = (value: unknown): value is object => !!value && typeof value === "object";

/** Whether every named member of an object is text. */
const _hasText = (holder: object, names: readonly string[]): boolean =>
    names.every((name) => typeof Reflect.get(holder, name) === "string");

/** Whether a captured position can be put back on the map: a point with two finite coordinates. */
function _isPlaceable(geometry: object): boolean {
    const at: unknown = Reflect.get(geometry, "coordinates");
    return (
        Reflect.get(geometry, "type") === "Point" &&
        Array.isArray(at) &&
        Number.isFinite(at[0]) &&
        Number.isFinite(at[1])
    );
}

/** Whether a parsed value has the shape of an entry — every member this module reads. */
function _isDraft(parsed: object): parsed is LocalDraft {
    const geometry: unknown = Reflect.get(parsed, "geometry");
    const dropped: unknown = Reflect.get(parsed, "dropped");
    return (
        _KINDS.includes(Reflect.get(parsed, "kind")) &&
        _hasText(parsed, ["geometryType", "layerId", "fingerprint"]) &&
        _isRecord(geometry) &&
        _hasText(geometry, ["type"]) &&
        (Reflect.get(parsed, "kind") !== "capture" || _isPlaceable(geometry)) &&
        _isRecord(Reflect.get(parsed, "values")) &&
        Array.isArray(dropped) &&
        dropped.every((id) => typeof id === "string")
    );
}

/** Reads a stored entry back, or `null` when it is not one. */
function _parse(raw: string): LocalDraft | null {
    try {
        const parsed: unknown = JSON.parse(raw);
        return _isRecord(parsed) && _isDraft(parsed) ? parsed : null;
    } catch {
        return null;
    }
}

/** Whether a store key is one of a profile's: its first key, alone or followed by a rank. */
function _isKeyOf(first: string, name: string): boolean {
    return name === first || (name.startsWith(first) && /^#\d+$/.test(name.slice(first.length)));
}

/** The first entry of the active profile, or `null` — none kept, or a store that refuses. */
function _rawEntry(): { key: string; raw: string } | null {
    const first = localDraftKey();
    if (!first) return null;
    try {
        const store = localDraftStore();
        // Ranks are left empty by the entries that ended: every key is looked at, not the first.
        const key = Object.keys(store ?? {})
            .filter((name) => _isKeyOf(first, name))
            .sort((a, b) => a.length - b.length || (a < b ? -1 : 1))[0];
        const raw = key === undefined ? null : (store?.getItem(key) ?? null);
        return key === undefined || raw === null ? null : { key, raw };
    } catch {
        return null;
    }
}

/** Why an entry read back cannot be resumed, or `null` when it can. */
function _discardReason(
    draft: LocalDraft | null,
    getSchema: (layerId: string) => FieldConfig[]
): LocalDraftDiscard | null {
    if (!draft) return "unreadable";
    if (!getEditableLayers(draft.geometryType).some((l) => l.id === draft.layerId)) return "layer";
    return schemaFingerprint(getSchema(draft.layerId)) === draft.fingerprint ? null : "schema";
}

/**
 * Reads the first entry kept for the active profile, and judges whether it can still be resumed.
 *
 * An entry that cannot is ERASED here, and its reason returned for the caller to say.
 *
 * @returns The entry and its key, the reason it was discarded, or `null` when none is kept — or while the
 *   editor is not wired yet, when nothing can be judged.
 * @example
 * const found = readLocalDraft();
 * if (found && "draft" in found) offerToResume(found.draft);
 */
export function readLocalDraft():
    { draft: LocalDraft; key: string } | { discarded: LocalDraftDiscard } | null {
    // Not judged before the editor is wired: without the schemas, every entry would look changed.
    const deps = localDraftDeps();
    const entry = deps ? _rawEntry() : null;
    if (!deps || !entry) return null;
    const draft = _parse(entry.raw);
    const discarded = _discardReason(draft, deps.getSchema);
    if (!draft || discarded) {
        purgeLocalDraft(entry.key);
        return { discarded: discarded ?? "unreadable" };
    }
    return { draft, key: entry.key };
}
