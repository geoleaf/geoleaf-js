/*!
 * @geoleaf-plugins/editor — The entry kept across a reload
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * An entry interrupted by a reload, or by a tab the system closed in the background, used to be
 * lost without a word: the three exits a user triggers (cross, Escape, click outside) go through
 * a confirmation, the ones they do not trigger went through nothing.
 *
 * This module keeps the creation form being filled and hands it back at the next entry into the
 * editor. An entry offered and left unanswered stays kept beside the one typed after it: each
 * has its own place in the store, and none takes another's.
 *
 * - **Where**: the browser's SESSION storage, under keys carrying the profile's id. It survives
 *   a reload and a restored tab and goes with the tab: nobody else's entry is found on a shared
 *   device, and nothing has to be purged by age.
 * - **When**: at `pagehide`, and when the page goes to the background (`visibilitychange`),
 *   while a form is open and holds something typed. Never on a keystroke.
 * - **What**: the kind of entry (a drawn shape, a captured position), its geometry, the target
 *   layer, the values — text, numbers, booleans and lists of those ONLY — and the fingerprint
 *   of the layer's schema. A photo is not kept: its weight exceeds what a session store takes;
 *   the fields left out are named, so that the form found again can say so.
 * - **Purge**: when the entry is saved, on every abandonment the user confirms — that is,
 *   whenever its draft ends — and when the user declines to resume it. The end of ANOTHER entry
 *   erases nothing of it.
 *
 * An entry is DISCARDED, with its reason, when it cannot be read, when its layer is no longer
 * editable, or when the layer's schema changed since.
 *
 * ⚠️ THIS MODULE IS THE PART THAT BOOTS WITH THE EDITOR, and it is kept to the bone: the key,
 * whether an entry is kept, and the way to the engine. Listening to the page leaving, writing an
 * entry, judging one, offering it back and putting its geometry back live in
 * `local-draft-engine.ts`, a chunk fetched when a creation form opens or when an entry is found —
 * the editor's boot weight is budgeted, and a page that never interrupts an entry pays for none of
 * it. A page that leaves before that chunk has landed keeps nothing, as before this module
 * existed.
 */

import type { Geometry } from "geojson";
import type { FieldConfig, ModalFormState } from "@geoleaf/field-renderer";
import { getGeoLeaf } from "@geoleaf/host-runtime";

/** Prefix of the session-storage keys; the profile's id follows, then a rank from the second on. */
export const LOCAL_DRAFT_KEY_PREFIX = "gl-editor-draft:";

/** What the opener of a form knows of the entry: its kind and where it sits NOW. */
export interface LocalDraftSource {
    /** A shape drawn with a tool, or a position captured for the add form. */
    kind: "shape" | "capture";
    /** The geometry type the layer menu was filtered by. */
    geometryType: string;
    geometry: Geometry;
    /** The drawing engine's own properties of a shape (its mode). */
    properties?: Record<string, unknown>;
    /** A captured position's accuracy, in metres. */
    accuracy?: number;
}

/** An entry as it is kept. */
export interface LocalDraft extends LocalDraftSource {
    layerId: string;
    values: Record<string, unknown>;
    /** The ordered `id:type` of the layer's fields when the entry was kept. */
    fingerprint: string;
    /** Ids of the fields whose value was not kept (a photo, an object). */
    dropped: string[];
}

/** Why an entry was discarded instead of being offered. */
export type LocalDraftDiscard = "unreadable" | "layer" | "schema";

/** The engine chunk, as its `import()` hands it. */
type LocalDraftEngine = typeof import("./local-draft-engine.js");

/** What the module needs of the editor: the engine's loader, the form's state, a schema. */
export interface LocalDraftDeps {
    /** Fetches the engine chunk — `() => import("./local-draft-engine.js")`. */
    loadEngine: () => Promise<LocalDraftEngine>;
    readForm: () => ModalFormState | null;
    getSchema: (layerId: string) => FieldConfig[];
}

let _deps: LocalDraftDeps | null = null;
let _engine: Promise<LocalDraftEngine> | null = null;

/**
 * Fetches the engine chunk — once; a failed fetch is forgotten, so the next call tries again. The
 * editor's entry holds the `import()`: the engine reaches back into the modules that call this
 * one, and a loader here would close that loop.
 *
 * @returns The engine module; rejected while the editor is not wired.
 * @example
 * const { offerLocalDraft } = await loadLocalDraftEngine();
 */
export function loadLocalDraftEngine(): Promise<LocalDraftEngine> {
    if (!_deps) return Promise.reject(new Error("editor not wired"));
    return (_engine ??= _deps.loadEngine().catch((err: unknown) => {
        _engine = null;
        throw err;
    }));
}

/**
 * What the editor wired: how to read the open form, and a layer's schema.
 *
 * @returns The collaborators, or `null` while the editor is not wired.
 * @internal
 */
export function localDraftDeps(): LocalDraftDeps | null {
    return _deps;
}

/** The keys found in the session store; throws where the browser refuses it. */
function _readKeptKeys(): string[] {
    return Object.keys(globalThis.sessionStorage ?? {}).filter((key) =>
        key.startsWith(LOCAL_DRAFT_KEY_PREFIX)
    );
}

/** The keys of the entries kept in this tab, whatever their profile. */
function _keptKeys(): string[] {
    try {
        return _readKeptKeys();
    } catch {
        // A browser that refuses the store keeps nothing.
        return [];
    }
}

/**
 * Says how the form in progress is read. Nothing is listened to yet: the engine starts keeping
 * when a creation form opens ({@link trackLocalDraft}).
 *
 * @param deps - How to read the open form, and a layer's schema.
 * @example
 * initLocalDraft({
 *     loadEngine: () => import("./local-draft-engine.js"),
 *     readForm: () => modal.getState(),
 *     getSchema,
 * });
 */
export function initLocalDraft(deps: LocalDraftDeps): void {
    _deps = deps;
}

/**
 * Stops keeping. What is already kept stays: the tab may come back.
 *
 * @example
 * destroyLocalDraft();
 */
export function destroyLocalDraft(): void {
    _deps = null;
    void _engine?.then((engine) => engine.stopKeeping()).catch(() => undefined);
}

/**
 * Declares the entry the open form belongs to: the engine is fetched, and keeps it from then on
 * when the page leaves.
 *
 * @param read - Reads the entry's geometry NOW — a marker dragged, a shape redone.
 * @returns What its draft calls when it ends (saved, or abandoned): the entry is no longer
 *   tracked, and what was kept of it — of it alone — is erased.
 * @example
 * const forget = trackLocalDraft(() => ({ kind: "capture", geometryType: "Point", geometry }));
 * const draft = beginDraft(null, cleanup, forget);
 */
export function trackLocalDraft(read: () => LocalDraftSource | null): () => void {
    // A chunk that does not come keeps nothing — the form works all the same.
    const engine = loadLocalDraftEngine();
    engine.then((e) => e.keepFrom(read)).catch(() => undefined);
    return () => {
        engine.then((e) => e.endKept(read)).catch(() => undefined);
    };
}

/**
 * Whether this tab keeps an entry — a cheap look, before the engine is fetched to judge it.
 *
 * ⚠️ For ANY profile: the engine reads the active profile's, and answers "none" for another's.
 *
 * @returns `true` when the session store holds one.
 * @example
 * if (hasLocalDraft()) void offerKeptEntry();
 */
export function hasLocalDraft(): boolean {
    return _keptKeys().length > 0;
}

/**
 * Registers this plugin's part of `GeoLeaf.Storage.forgetDevice()`: the entries kept for EVERY
 * profile are erased, and the form still open is no longer kept when the page leaves. A core that
 * predates the member registers nothing.
 *
 * ⚠️ Done HERE, not in the engine chunk: forgetting must not wait for a file to come. And it
 * THROWS when the store refuses, so that the report says what stayed.
 *
 * @example
 * registerLocalDraftForget();
 */
export function registerLocalDraftForget(): void {
    const storage: unknown = getGeoLeaf()?.Storage;
    const register: unknown =
        storage && typeof storage === "object" ? Reflect.get(storage, "registerForgetStep") : null;
    if (typeof register !== "function") return;
    Reflect.apply(register, storage, [
        "editor",
        (): void => {
            // The open form would be written again as the page leaves.
            void _engine?.then((engine) => engine.stopKeeping()).catch(() => undefined);
            for (const key of _readKeptKeys()) globalThis.sessionStorage.removeItem(key);
        },
    ]);
}
