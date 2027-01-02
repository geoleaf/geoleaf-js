/*!
 * @geoleaf-plugins/elevation-profile — Altitudes kept on the device
 *
 * What an offline preparation leaves behind, so that a circuit still shows its profile without a
 * network. The plugin's own IndexedDB database, apart from the core's.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import type { PluginConfig } from "./config.js";
import type { Vertex } from "./elevation-outcome.js";
import { isUnknownArray, isUnknownRecord } from "@geoleaf/host-runtime";

import { isPlausible } from "./geometry-elevation.js";

/**
 * One line's altitudes. Nothing else is kept: the points, the slopes and the climb are computed
 * again from the line, so a change in how they are computed needs no clean-up here.
 */
interface KeptRecord {
    readonly key: string;
    /** The profile whose preparation kept it: clearing that profile's cache takes it away. */
    readonly profileId: string;
    /** When it was kept, or prepared again. Timestamp, ms. */
    readonly at: number;
    readonly elevations: Float64Array;
    readonly credits: readonly string[];
}

/** Altitudes found again. */
type KeptElevations = Pick<KeptRecord, "elevations" | "credits">;

/** Most lines kept, every profile together. One weighs 16 KB at the default sampling. */
export const MAX_KEPT = 200;

const DB_NAME = "geoleaf-elevation-profile";
const STORE = "elevations";
/** Part of the key: raised when the sampling itself changes, it leaves the older entries behind. */
const SAMPLING_VERSION = 1;

function openDatabase(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, 1);
        request.onupgradeneeded = () => {
            request.result.createObjectStore(STORE, { keyPath: "key" }).createIndex("at", "at");
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error ?? new Error("IndexedDB open failed"));
    });
}

/**
 * Opens, acts and closes: a connection kept open would hold back another tab.
 *
 * @param mode Whether the store is written.
 * @param act What is asked of the store; the last request's result is read once it is committed.
 * @returns The result. Rejects when the database refuses.
 */
async function inStore<T>(
    mode: IDBTransactionMode,
    act: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
    const db = await openDatabase();
    try {
        return await new Promise<T>((resolve, reject) => {
            const transaction = db.transaction(STORE, mode);
            const request = act(transaction.objectStore(STORE));
            transaction.oncomplete = () => resolve(request.result);
            transaction.onabort = () =>
                reject(transaction.error ?? new Error("IndexedDB transaction failed"));
        });
    } finally {
        db.close();
    }
}

/**
 * Names a line by what its altitudes depend on: its coordinates, how it is cut, and the elevation
 * the profile declares. A circuit that is edited gets another name, and never the old altitudes.
 *
 * ⚠️ The active basemap is left out: a circuit prepared on one basemap keeps its profile on the
 * others, with the credit of the elevation it was read in.
 *
 * @param line The vertices.
 * @param config The plugin's configuration.
 * @returns The name, or `null` where the page may not compute one (no secure context).
 */
export async function keyOf(
    line: readonly Vertex[],
    config: Pick<PluginConfig, "sampling" | "dem" | "fallbackDem">
): Promise<string | null> {
    const subtle = globalThis.crypto?.subtle;
    if (!subtle) return null;
    const { sampling, dem, fallbackDem } = config;
    const named = JSON.stringify([SAMPLING_VERSION, line, sampling, dem, fallbackDem]);
    const digest = await subtle.digest("SHA-256", new TextEncoder().encode(named));
    return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Whether a value is a `Float64Array`, whichever realm built it: what the database hands back
 * was cloned, and `instanceof` compares against this realm's constructor only.
 */
function isFloat64Array(value: unknown): value is Float64Array {
    return (
        ArrayBuffer.isView(value) &&
        Object.prototype.toString.call(value) === "[object Float64Array]"
    );
}

/** Whether a record holds believable altitudes, one per point, and credits that are text. */
function isUsable(record: unknown, points: number): record is KeptElevations {
    if (!isUnknownRecord(record)) return false;
    const { elevations, credits } = record;
    return (
        isFloat64Array(elevations) &&
        elevations.length === points &&
        elevations.every(isPlausible) &&
        isUnknownArray(credits) &&
        credits.every((credit) => typeof credit === "string")
    );
}

/**
 * Finds the altitudes kept for a line. An entry that cannot be one is thrown away.
 *
 * @param key The line's name.
 * @param points How many points the line is cut into.
 * @returns The altitudes and their credits, or `null` — also when the database cannot be read.
 */
export async function readKept(key: string, points: number): Promise<KeptElevations | null> {
    try {
        // What the store hands back is typed by nobody: it is read as unknown, then checked.
        const record = await inStore("readonly", (store): IDBRequest<unknown> => store.get(key));
        if (record === undefined) return null;
        if (isUsable(record, points)) return record;
        await inStore("readwrite", (store) => store.delete(key));
    } catch {
        // No database here, or one that cannot be read: nothing was kept.
    }
    return null;
}

/**
 * Keeps the altitudes of a line. Past `MAX_KEPT`, the oldest leave.
 *
 * @param key The line's name.
 * @param profileId The profile being prepared.
 * @param kept The altitudes and their credits.
 * @returns Whether they are on the device.
 */
export async function writeKept(
    key: string,
    profileId: string,
    { elevations, credits }: KeptElevations
): Promise<boolean> {
    if (!isUsable({ elevations, credits }, elevations.length)) return false;
    try {
        await inStore("readwrite", (store) => {
            store.put({ key, profileId, at: Date.now(), elevations, credits });
            const byAge = store.index("at").getAllKeys();
            byAge.onsuccess = () => {
                const extra = byAge.result.length - MAX_KEPT;
                for (const old of byAge.result.slice(0, Math.max(0, extra))) store.delete(old);
            };
            return byAge;
        });
        return true;
    } catch {
        return false;
    }
}

/**
 * Throws away everything kept, every profile together — this plugin's part of "forget this
 * device".
 *
 * @returns Once the store is empty; at once in a page that has no IndexedDB. Rejects when the
 *   database refuses, so that the host's report says what stayed.
 * @example
 * await forgetAllKept();
 */
export async function forgetAllKept(): Promise<void> {
    if (typeof indexedDB === "undefined") return;
    await inStore("readwrite", (store) => store.clear());
}

/**
 * Throws away what the preparations of one profile kept.
 *
 * @param profileId The profile.
 */
export async function forgetKept(profileId: string): Promise<void> {
    try {
        await inStore("readwrite", (store) => {
            const walk = store.openCursor();
            walk.onsuccess = () => {
                const cursor = walk.result;
                if (!cursor) return;
                if ((cursor.value as KeptRecord).profileId === profileId) cursor.delete();
                cursor.continue();
            };
            return walk;
        });
    } catch {
        // No database: nothing to throw away.
    }
}
