/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * @description "Forget this device" — erases what GeoLeaf keeps of a user on a device that will
 * be handed to someone else. Reached through `GeoLeaf.Storage.forgetDevice`.
 *
 * It lives in the kernel, beside the façade that exposes it, and reads the browser's stores
 * directly rather than through the offline engine: a page whose engine is not loaded — or was
 * never enabled — still holds a theme, a language, a profile choice, caches written by the
 * service worker, and what its plugins keep.
 *
 * 🛑 **The database is EMPTIED, never deleted.** Measured in Chromium: `deleteDatabase` against a
 * connection that does not close on `versionchange` (another tab running an older build) fires
 * `blocked` and stays pending — and every `open` made afterwards queues BEHIND it, so the page
 * that asked to forget loses its storage until the other tab goes away. A delete request
 * cannot be withdrawn. Clearing every store in one transaction waits on nobody, is seen at once
 * by the other connections, and leaves the engine of this page working on an empty database.
 *
 * ⚠️ The names below are LITERALS shared with the modules that write them: the kernel cannot
 * import a capability, and the list is the point — a guard test reads each literal back from
 * its source.
 */

import { PluginRegistry } from "../api/plugin-registry.js";
import { ForgetDeviceContract } from "../shared/forget-device-seam.js";
import { clearLogEntries } from "../../utils/log/log-record.js";

/** The offline engine's database (`capabilities/offline/db/indexeddb.ts`). */
const DB_NAME = "geoleaf-db";

/** Prefix of every Cache API bucket the service worker writes. */
const CACHE_PREFIX = "geoleaf-";

/**
 * Suffix of the bucket holding the application shell. Kept: it holds what was deployed, nothing
 * a user did — and without it the page no longer opens off-network.
 */
const SHELL_CACHE_SUFFIX = "-static";

/**
 * `localStorage` keys the core writes a user's choice under: theme, profile, palette, language,
 * and the two dismissed install prompts.
 *
 * ⚠️ `gl-pwa-holders` is not one of them: it records which configurations of this origin
 * registered the service worker, not what a user did, and erasing it makes the next boot
 * unregister a worker another page relies on.
 */
export const CORE_LOCAL_KEYS: readonly string[] = [
    "geoleaf_theme",
    "gl-profile",
    "gl-palette",
    "gl-lang",
    "gl_pwa_install_dismissed",
    "gl_pwa_ios_dismissed",
];

/** `sessionStorage` keys the core writes: the profile picked for this tab, the timing switch. */
export const CORE_SESSION_KEYS: readonly string[] = ["gl-selected-profile", "__GEOLEAF_PERF__"];

/** What the caller accepts to lose. */
export interface ForgetDeviceOptions {
    /** Erase even when captures that never reached a server are still queued. Default `false`. */
    readonly discardUnsent?: boolean;
}

/** One part that could not be erased. */
interface ForgetDeviceFailure {
    /** The part: `"database"`, `"caches"`, `"preferences"`, `"log"` or `"plugin:<id>"`. */
    readonly part: string;
    /** Why, as the browser or the plugin said it. */
    readonly reason: string;
}

/** What `forgetDevice` did. */
export interface ForgetDeviceReport {
    /** `false` when the call refused: nothing was erased. */
    readonly forgotten: boolean;
    /**
     * Queued captures that never reached a server, counted before anything is erased; `null`
     * when the queue could not be read.
     */
    readonly unsent: number | null;
    /** The parts erased, in order — `"plugin:<id>"` for each registered step. */
    readonly erased: readonly string[];
    /** The parts that failed — the others were erased all the same. */
    readonly failed: readonly ForgetDeviceFailure[];
}

function _factory(): IDBFactory | undefined {
    return (globalThis as { indexedDB?: IDBFactory }).indexedDB;
}

function _settled<T>(request: IDBRequest<T>): Promise<T> {
    return new Promise((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error ?? new Error("IndexedDB request failed"));
    });
}

/**
 * Opens the engine's database as it is, or answers `null` when there is none — without creating
 * it: a versionless `open` on an absent database would write an empty one, which the engine
 * would then find at a version it never wrote.
 */
async function _openExisting(): Promise<IDBDatabase | null> {
    const factory = _factory();
    if (!factory) return null;
    if (typeof factory.databases === "function") {
        const known = await factory.databases();
        if (!known.some((entry) => entry.name === DB_NAME)) return null;
    }
    const request = factory.open(DB_NAME);
    let created = false;
    request.onupgradeneeded = () => {
        created = true;
        request.transaction?.abort();
    };
    try {
        return await _settled(request);
    } catch (error) {
        if (created) return null;
        throw error;
    }
}

/** Queued captures no server has: every entry of the queue but the `synced` ones. */
async function _countUnsent(): Promise<number> {
    const db = await _openExisting();
    if (!db) return 0;
    try {
        if (!db.objectStoreNames.contains("outbox")) return 0;
        const entries = await _settled(
            db.transaction("outbox", "readonly").objectStore("outbox").getAll()
        );
        return entries.filter((entry) => (entry as { state?: unknown })?.state !== "synced").length;
    } finally {
        db.close();
    }
}

/** Empties every store of the engine's database, in one transaction. */
async function _emptyDatabase(): Promise<void> {
    const db = await _openExisting();
    if (!db) return;
    try {
        const names = Array.from(db.objectStoreNames);
        if (names.length === 0) return;
        const tx = db.transaction(names, "readwrite");
        const done = new Promise<void>((resolve, reject) => {
            tx.oncomplete = () => resolve();
            tx.onabort = () => reject(tx.error ?? new Error("IndexedDB transaction aborted"));
            tx.onerror = () => reject(tx.error ?? new Error("IndexedDB transaction failed"));
        });
        for (const name of names) tx.objectStore(name).clear();
        await done;
    } finally {
        db.close();
    }
}

/** Deletes the service worker's buckets, the application shell excepted. */
async function _deleteCaches(): Promise<void> {
    const storage = (globalThis as { caches?: CacheStorage }).caches;
    if (!storage) return;
    for (const name of await storage.keys()) {
        if (!name.startsWith(CACHE_PREFIX) || name.endsWith(SHELL_CACHE_SUFFIX)) continue;
        await storage.delete(name);
    }
}

/** Removes the core's keys from both storages; a storage the browser withholds holds none. */
function _removePreferences(): void {
    const scope = globalThis as { localStorage?: Storage; sessionStorage?: Storage };
    for (const key of CORE_LOCAL_KEYS) scope.localStorage?.removeItem(key);
    for (const key of CORE_SESSION_KEYS) scope.sessionStorage?.removeItem(key);
}

/**
 * Loads the plugins that kept something on this device and are not in this page, so that each
 * registers its step.
 *
 * @returns The ones that could not be: what they kept stays, and the report says so.
 */
async function _loadAbsentPlugins(): Promise<ForgetDeviceFailure[]> {
    const failed: ForgetDeviceFailure[] = [];
    for (const id of ForgetDeviceContract._absent()) {
        try {
            await PluginRegistry.load(id);
        } catch (error) {
            failed.push({ part: `plugin:${id}`, reason: _reason(error) });
        }
    }
    return failed;
}

function _reason(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
}

/**
 * Erases what GeoLeaf keeps on this device, so that the next person to use it finds nothing of
 * the previous one.
 *
 * Erased, in this order: what each plugin registered a step for
 * (`GeoLeaf.Storage.registerForgetStep`) — a plugin that registered one in an earlier page and is
 * not loaded in this one is loaded for it; every store of the offline database — entities, the
 * write queue, conflicts, local images, metadata, preferences; the service worker's caches —
 * tiles, profile resources, responses kept at run time; the core's own keys in `localStorage`
 * and `sessionStorage` ({@link CORE_LOCAL_KEYS}, {@link CORE_SESSION_KEYS}); the log's record.
 *
 * Kept: the cache of the application shell and the service worker's registration, so the page
 * still opens off-network; the records of which configurations registered the worker and which
 * plugins keep something here; anything
 * the host page stored itself; a plugin's data when that plugin registered no step. The write
 * session is not ended either — signing out is the business of whoever holds the token.
 *
 * 🛑 **It refuses while captures wait.** A queued capture that no server has exists nowhere
 * else: by default the call erases nothing and answers `forgotten: false` with their count in
 * `unsent` — and likewise, with `unsent: null`, when the queue cannot be read. Pass
 * `discardUnsent: true` to erase them all the same.
 *
 * A part that fails does not stop the others, and the call never throws: `failed` names what
 * stayed. The page keeps running on an empty database; views already drawn still show what
 * they loaded, so a host hands the device over after a reload.
 *
 * @param options - `discardUnsent` to erase captures that were never sent.
 * @returns What was erased, what failed, and how many unsent captures were found.
 */
export async function forgetDevice(options: ForgetDeviceOptions = {}): Promise<ForgetDeviceReport> {
    let unsent: number | null;
    try {
        unsent = await _countUnsent();
    } catch {
        unsent = null;
    }
    if (unsent !== 0 && options.discardUnsent !== true) {
        return { forgotten: false, unsent, erased: [], failed: [] };
    }

    const failed = await _loadAbsentPlugins();
    const parts: Array<[string, () => unknown]> = [
        ...ForgetDeviceContract._entries().map(([id, step]): [string, () => unknown] => [
            `plugin:${id}`,
            step,
        ]),
        ["database", _emptyDatabase],
        ["caches", _deleteCaches],
        ["preferences", _removePreferences],
        ["log", clearLogEntries],
    ];
    const erased: string[] = [];
    for (const [part, run] of parts) {
        try {
            await run();
            erased.push(part);
        } catch (error) {
            failed.push({ part, reason: _reason(error) });
        }
    }
    return { forgotten: true, unsent, erased, failed };
}
