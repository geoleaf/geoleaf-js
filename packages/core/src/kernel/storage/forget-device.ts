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

/**
 * The offline engine's database (`capabilities/offline/db/indexeddb.ts`) — the only name it may
 * have: the service worker and this module read it under that one.
 */
export const DB_NAME = "geoleaf-db";

/** Prefix of every Cache API bucket the service worker writes. */
const CACHE_PREFIX = "geoleaf-";

/**
 * Suffix of the bucket holding the application's files. Kept: the service worker admits to it
 * only what the build listed, nothing a user did or was shown — and without it the page no longer
 * opens off-network.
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
    /**
     * Erase even when captures or photos that never reached a server are still waiting. Default
     * `false`.
     */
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
    /**
     * Photos kept on the device that no server has, counted at the same moment; `null` when they
     * could not be read. A photo already delivered is not one of them, even when its address has
     * yet to reach its entity; nor is one that no entity, no queued capture and no interrupted
     * entry holds any more. One whose field declares no upload address counts.
     */
    readonly unsentImages: number | null;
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

/** What one store of the database holds; `null` when it cannot be read. */
async function _records(store: string): Promise<object[] | null> {
    try {
        const db = await _openExisting();
        if (!db) return [];
        try {
            if (!db.objectStoreNames.contains(store)) return [];
            const records: unknown[] = await _settled(
                db.transaction(store, "readonly").objectStore(store).getAll()
            );
            return records.filter((r): r is object => typeof r === "object" && r !== null);
        } finally {
            db.close();
        }
    } catch {
        return null;
    }
}

/** How many queued captures no server has: every entry of the queue but the `synced` ones. */
async function _countUnsent(): Promise<number | null> {
    const queue: Array<{ state?: unknown }> | null = await _records("outbox");
    return queue && queue.filter((entry) => entry.state !== "synced").length;
}

/** What this tab keeps for its session, as text: a plugin's interrupted entry is there. */
function _sessionTexts(): string[] {
    try {
        return Object.values(globalThis.sessionStorage ?? {}).map(String);
    } catch {
        return [];
    }
}

/**
 * How many photos no server has, that something still holds: an entity, a queued capture, or an
 * interrupted entry. `uploaded` is set by the delivery; `url` alone is the address a server
 * already gave, on a photo whose entity has not taken it yet.
 *
 * ⚠️ A photo nothing names any more — the form it was taken in was abandoned, or the entity had it
 * replaced — would never be sent or seen again: counted, it made every call refuse, and taught the
 * host to pass `discardUnsent` always. It goes with the database.
 */
async function _countUnsentImages(): Promise<number | null> {
    const images: Array<{ id?: unknown; uploaded?: unknown; url?: unknown }> | null =
        await _records("local_images");
    const owed = images?.filter((image) => !image.uploaded && !image.url);
    if (!owed?.length) return owed ? 0 : null;
    const holders = [await _records("features"), await _records("outbox")];
    if (holders.includes(null)) return null;
    const texts = [...holders.flat().map((record) => JSON.stringify(record)), ..._sessionTexts()];
    return owed.filter(({ id }) => texts.some((text) => text.includes(String(id)))).length;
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

/** Prefix of the database a plugin keeps for itself: `geoleaf-<plugin id>`. */
const PLUGIN_DB_PREFIX = "geoleaf-";

/**
 * The plugins this page can load whose database is on the device, and which registered no step.
 *
 * ⚠️ The record of the steps starts with the version that introduced each of them: a device used
 * before then holds the data and no trace of a step. The database's name is the trace. Where the
 * browser does not list its databases, the record is all there is.
 */
async function _undeclaredPlugins(): Promise<string[]> {
    const factory = _factory();
    if (typeof factory?.databases !== "function") return [];
    const names = (await factory.databases()).map((entry) => entry.name);
    const stepped = new Set(ForgetDeviceContract._entries().map(([id]) => id));
    return PluginRegistry.getAvailableModules().filter(
        (id) => !stepped.has(id) && names.includes(`${PLUGIN_DB_PREFIX}${id}`)
    );
}

/**
 * Loads the plugins that kept something on this device and are not in this page, so that each
 * registers its step.
 *
 * 🛑 A plugin that loads and registers NOTHING is a failure, not a success: its step was known,
 * it is not there, and what it kept stays.
 *
 * @returns The ones whose step could not be had: what they kept stays, and the report says so.
 */
async function _loadAbsentPlugins(): Promise<ForgetDeviceFailure[]> {
    const failed: ForgetDeviceFailure[] = [];
    const undeclared = await _undeclaredPlugins().catch(() => []);
    for (const id of new Set([...ForgetDeviceContract._absent(), ...undeclared])) {
        try {
            await PluginRegistry.load(id);
            if (!ForgetDeviceContract._has(id)) {
                throw new Error("the plugin is loaded and registered no forget step");
            }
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
 * not loaded in this one is loaded for it, as is one whose database is found on the device; every store of the offline database — entities, the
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
 * 🛑 **It refuses while captures or photos wait.** A queued capture that no server has exists
 * nowhere else, and neither does the photo taken with it, which may still wait once its capture
 * has left: by default the call erases nothing and answers `forgotten: false` with their counts in
 * `unsent` and `unsentImages` — and likewise, with `null`, when they cannot be read. Pass
 * `discardUnsent: true` to erase them all the same.
 *
 * A part that fails does not stop the others, and the call never throws: `failed` names what
 * stayed. The page keeps running on an empty database; views already drawn still show what
 * they loaded, so a host hands the device over after a reload.
 *
 * @param options - `discardUnsent` to erase captures and photos that were never sent.
 * @returns What was erased, what failed, and how many unsent captures and photos were found.
 */
export async function forgetDevice(options: ForgetDeviceOptions = {}): Promise<ForgetDeviceReport> {
    const unsent = await _countUnsent();
    const unsentImages = await _countUnsentImages();
    if ((unsent !== 0 || unsentImages !== 0) && options.discardUnsent !== true) {
        return { forgotten: false, unsent, unsentImages, erased: [], failed: [] };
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
    return { forgotten: true, unsent, unsentImages, erased, failed };
}
