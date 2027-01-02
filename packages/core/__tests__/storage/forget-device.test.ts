/**
 * "Forget this device" — what `GeoLeaf.Storage.forgetDevice` erases, what it keeps, and when it
 * refuses.
 *
 * The database is the real engine's shape under `fake-indexeddb` (a fresh factory per test), the
 * Cache API is a map standing in for the browser's, and the two storages are jsdom's own —
 * written and read through their methods, never spied on their prototype.
 */

import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, test, expect, beforeEach, afterEach, vi } from "vitest";
import { IDBFactory } from "fake-indexeddb";
import {
    forgetDevice,
    CORE_LOCAL_KEYS,
    CORE_SESSION_KEYS,
} from "../../src/kernel/storage/forget-device.js";
import { ForgetDeviceContract } from "../../src/kernel/shared/forget-device-seam.js";
import { recordLogEntry, getLogEntries } from "../../src/utils/log/log-record.js";
import { Storage } from "../../src/kernel/storage/facade.js";
import { PluginRegistry } from "../../src/kernel/api/plugin-registry.js";

const DB_NAME = "geoleaf-db";
const STORES = [
    "layers",
    "preferences",
    "metadata",
    "local_images",
    "features",
    "outbox",
    "conflicts",
];

function request<T>(req: IDBRequest<T>): Promise<T> {
    return new Promise((resolve, reject) => {
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
    });
}

/** Opens (and on first call creates) a database with the engine's store names. */
async function openDb(): Promise<IDBDatabase> {
    const req = indexedDB.open(DB_NAME, 7);
    req.onupgradeneeded = () => {
        for (const name of STORES) req.result.createObjectStore(name, { keyPath: "id" });
    };
    return request(req);
}

async function put(store: string, value: Record<string, unknown>): Promise<void> {
    const db = await openDb();
    await request(db.transaction(store, "readwrite").objectStore(store).put(value));
    db.close();
}

async function count(store: string): Promise<number> {
    const db = await openDb();
    const n = await request(db.transaction(store).objectStore(store).count());
    db.close();
    return n;
}

/** A Cache API reduced to its names. */
function stubCaches(names: string[]): Set<string> {
    const held = new Set(names);
    vi.stubGlobal("caches", {
        keys: async () => [...held],
        delete: async (name: string) => held.delete(name),
    });
    return held;
}

beforeEach(() => {
    vi.stubGlobal("indexedDB", new IDBFactory());
    localStorage.clear();
    sessionStorage.clear();
    ForgetDeviceContract._reset();
});

afterEach(() => {
    vi.unstubAllGlobals();
});

describe("forgetDevice — the guard on captures never sent", () => {
    test("refuses while a capture waits, and erases nothing", async () => {
        await put("outbox", { id: "e1", state: "pending" });
        await put("outbox", { id: "e2", state: "quarantined" });
        await put("outbox", { id: "e3", state: "synced" });
        await put("features", { id: "f1" });
        localStorage.setItem("gl-lang", "fr");
        const held = stubCaches(["geoleaf-data-tiles"]);
        const step = vi.fn();
        ForgetDeviceContract.register("probe", step);

        const report = await forgetDevice();

        expect(report).toEqual({
            forgotten: false,
            unsent: 2,
            unsentImages: 0,
            erased: [],
            failed: [],
        });
        expect(await count("outbox")).toBe(3);
        expect(await count("features")).toBe(1);
        expect(localStorage.getItem("gl-lang")).toBe("fr");
        expect(held.has("geoleaf-data-tiles")).toBe(true);
        expect(step).not.toHaveBeenCalled();
    });

    test("`discardUnsent` erases them, and says how many went", async () => {
        await put("outbox", { id: "e1", state: "failed" });
        const report = await forgetDevice({ discardUnsent: true });
        expect(report.forgotten).toBe(true);
        expect(report.unsent).toBe(1);
        expect(await count("outbox")).toBe(0);
    });

    test("a queue holding only what the server has is no obstacle", async () => {
        await put("outbox", { id: "e1", state: "synced" });
        const report = await forgetDevice();
        expect(report.forgotten).toBe(true);
        expect(report.unsent).toBe(0);
    });

    test("a queue that cannot be read is not presumed empty", async () => {
        await put("outbox", { id: "e1", state: "pending" });
        const real = indexedDB;
        vi.stubGlobal("indexedDB", {
            databases: () => real.databases(),
            open: () => {
                throw new Error("database unavailable");
            },
        });
        const report = await forgetDevice();
        expect(report.forgotten).toBe(false);
        expect(report.unsent).toBeNull();
        expect(report.unsentImages).toBeNull();
        vi.stubGlobal("indexedDB", real);
        expect(await count("outbox")).toBe(1);
    });
});

describe("forgetDevice — the guard on photos never sent", () => {
    test("🛑 refuses while a photo waits, its capture already sent", async () => {
        await put("outbox", { id: "e1", state: "synced" });
        await put("features", { id: "f1", feature: { properties: { photo: "token:i1" } } });
        await put("local_images", { id: "i1", uploaded: 0 });
        await put("local_images", { id: "i2", uploaded: 1, url: "https://h.example/2.jpg" });
        // Delivered: the address is known, only its entity has yet to take it.
        await put("local_images", { id: "i3", uploaded: 0, url: "https://h.example/3.jpg" });

        const report = await forgetDevice();

        expect(report).toMatchObject({ forgotten: false, unsent: 0, unsentImages: 1 });
        expect(await count("local_images")).toBe(3);
    });

    test("🛑 a photo nothing holds any more is no obstacle", async () => {
        await put("features", { id: "f1", feature: { properties: { photo: "token:other" } } });
        await put("local_images", { id: "i1", uploaded: 0 });
        expect(await forgetDevice()).toMatchObject({ forgotten: true, unsentImages: 0 });
    });

    test.each([
        ["a queued capture", () => put("outbox", { id: "e1", state: "synced", kept: "token:i1" })],
        [
            "an interrupted entry",
            async () => sessionStorage.setItem("draft", '{"photo":"token:i1"}'),
        ],
    ])("🛑 one held by %s counts", async (_case, hold) => {
        await hold();
        await put("local_images", { id: "i1", uploaded: 0 });
        expect(await forgetDevice()).toMatchObject({ forgotten: false, unsentImages: 1 });
    });

    test("one whose field declares no upload address counts", async () => {
        await put("features", { id: "f1", feature: { properties: { photo: "token:i1" } } });
        await put("local_images", { id: "i1", uploaded: 0, endpoint: null });
        expect(await forgetDevice()).toMatchObject({ forgotten: false, unsentImages: 1 });
    });

    test("`discardUnsent` erases it, and says so", async () => {
        sessionStorage.setItem("draft", "token:i1");
        await put("local_images", { id: "i1", uploaded: 0 });
        const report = await forgetDevice({ discardUnsent: true });
        expect(report).toMatchObject({ forgotten: true, unsentImages: 1 });
        expect(await count("local_images")).toBe(0);
    });

    test("photos the server has are no obstacle", async () => {
        await put("local_images", { id: "i2", uploaded: 1, url: "https://h.example/2.jpg" });
        expect(await forgetDevice()).toMatchObject({ forgotten: true, unsentImages: 0 });
    });
});

describe("forgetDevice — what is erased", () => {
    test("every store of the database is emptied, the schema stays", async () => {
        for (const store of STORES) await put(store, { id: "x", state: "synced", uploaded: 1 });
        const report = await forgetDevice();
        expect(report.erased).toContain("database");
        for (const store of STORES) expect(await count(store)).toBe(0);
    });

    test("a store emptied while another connection is open — nothing waits on it", async () => {
        await put("features", { id: "f1" });
        const other = await openDb();
        const report = await forgetDevice();
        expect(report.erased).toContain("database");
        expect(await request(other.transaction("features").objectStore("features").count())).toBe(
            0
        );
        other.close();
    });

    test("an absent database is not created", async () => {
        const report = await forgetDevice();
        expect(report.forgotten).toBe(true);
        expect((await indexedDB.databases()).map((d) => d.name)).not.toContain(DB_NAME);
    });

    test("GeoLeaf's caches go, the application shell and foreign caches stay", async () => {
        const held = stubCaches([
            "geoleaf-v3.32.0-static",
            "geoleaf-v3.32.0-runtime",
            "geoleaf-v3.32.0-profile-demo",
            "geoleaf-data-tiles",
            "host-own-cache",
        ]);
        const report = await forgetDevice();
        expect(report.erased).toContain("caches");
        expect([...held].sort()).toEqual(["geoleaf-v3.32.0-static", "host-own-cache"]);
    });

    test("the core's preference keys go, the host's stay", async () => {
        for (const key of CORE_LOCAL_KEYS) localStorage.setItem(key, "v");
        for (const key of CORE_SESSION_KEYS) sessionStorage.setItem(key, "v");
        localStorage.setItem("host-key", "kept");
        localStorage.setItem("gl-pwa-holders", '["demo"]');
        const report = await forgetDevice();
        expect(report.erased).toContain("preferences");
        for (const key of CORE_LOCAL_KEYS) expect(localStorage.getItem(key)).toBeNull();
        for (const key of CORE_SESSION_KEYS) expect(sessionStorage.getItem(key)).toBeNull();
        expect(localStorage.getItem("host-key")).toBe("kept");
        expect(localStorage.getItem("gl-pwa-holders")).toBe('["demo"]');
    });

    test("the log's record is emptied", async () => {
        recordLogEntry("warn", "log", ["layer parcels failed for user 12"]);
        expect(getLogEntries().length).toBeGreaterThan(0);
        const report = await forgetDevice();
        expect(report.erased).toContain("log");
        expect(getLogEntries()).toEqual([]);
    });

    test("each plugin step runs; one that throws is reported and stops nothing", async () => {
        const first = vi.fn();
        const last = vi.fn(async () => undefined);
        ForgetDeviceContract.register("first", first);
        ForgetDeviceContract.register("broken", () => {
            throw new Error("storage refused");
        });
        ForgetDeviceContract.register("last", last);
        await put("features", { id: "f1" });

        const report = await forgetDevice();

        expect(first).toHaveBeenCalledTimes(1);
        expect(last).toHaveBeenCalledTimes(1);
        expect(report.erased).toEqual(
            expect.arrayContaining(["plugin:first", "plugin:last", "database"])
        );
        expect(report.erased).not.toContain("plugin:broken");
        expect(report.failed).toEqual([{ part: "plugin:broken", reason: "storage refused" }]);
        expect(await count("features")).toBe(0);
    });

    test("a storage that throws is reported, the rest is erased", async () => {
        vi.stubGlobal("localStorage", {
            removeItem: () => {
                throw new Error("denied");
            },
        });
        await put("features", { id: "f1" });
        const report = await forgetDevice();
        expect(report.failed).toEqual([{ part: "preferences", reason: "denied" }]);
        expect(report.erased).toContain("database");
    });
});

describe("forgetDevice — a plugin that kept something and is not loaded", () => {
    afterEach(() => PluginRegistry.registerLazy("notes", async () => undefined));

    /** What a page leaves behind: the step is gone with it, the record of it stays. */
    function reload(): void {
        ForgetDeviceContract._reset();
    }

    test("it is loaded, and its step runs", async () => {
        ForgetDeviceContract.register("notes", vi.fn());
        reload();
        const step = vi.fn();
        const resolver = vi.fn(async () => ForgetDeviceContract.register("notes", step));
        PluginRegistry.registerLazy("notes", resolver);

        const report = await forgetDevice();

        expect(resolver).toHaveBeenCalledTimes(1);
        expect(step).toHaveBeenCalledTimes(1);
        expect(report.erased).toContain("plugin:notes");
        expect(report.failed).toEqual([]);
    });

    test("one that cannot be loaded is reported, and still known the next time", async () => {
        ForgetDeviceContract.register("notes", vi.fn());
        reload();
        PluginRegistry.registerLazy("notes", async () => {
            throw new Error("offline");
        });
        const first = await forgetDevice();
        expect(first.failed).toEqual([{ part: "plugin:notes", reason: "offline" }]);
        expect(first.erased).toContain("database");
        expect((await forgetDevice()).failed).toHaveLength(1);
    });

    test("nothing is loaded for a plugin that never kept anything here", async () => {
        const resolver = vi.fn(async () => undefined);
        PluginRegistry.registerLazy("notes", resolver);
        expect((await forgetDevice()).failed).toEqual([]);
        expect(resolver).not.toHaveBeenCalled();
    });

    test("🛑 one that loads and registers no step is reported, not passed over", async () => {
        ForgetDeviceContract.register("notes", vi.fn());
        reload();
        PluginRegistry.registerLazy("notes", async () => undefined);
        const report = await forgetDevice();
        expect(report.failed).toEqual([
            { part: "plugin:notes", reason: expect.stringMatching(/no forget step/) as string },
        ]);
        expect(report.erased).not.toContain("plugin:notes");
    });

    test("🛑 its database is enough to call it: an earlier version recorded no step", async () => {
        const db = await request(indexedDB.open("geoleaf-notes", 1));
        db.close();
        const step = vi.fn();
        PluginRegistry.registerLazy("notes", async () =>
            ForgetDeviceContract.register("notes", step)
        );
        const report = await forgetDevice();
        expect(step).toHaveBeenCalledTimes(1);
        expect(report.erased).toContain("plugin:notes");
    });

    test("nothing is loaded when the call refuses", async () => {
        ForgetDeviceContract.register("notes", vi.fn());
        reload();
        const resolver = vi.fn(async () => undefined);
        PluginRegistry.registerLazy("notes", resolver);
        await put("outbox", { id: "e1", state: "pending" });
        expect((await forgetDevice()).forgotten).toBe(false);
        expect(resolver).not.toHaveBeenCalled();
    });
});

describe("GeoLeaf.Storage — the two doors", () => {
    test("`forgetDevice` and `registerForgetStep` reach the same registry", async () => {
        const step = vi.fn();
        Storage.registerForgetStep("door", step);
        const report = await Storage.forgetDevice();
        expect(step).toHaveBeenCalledTimes(1);
        expect(report.erased).toContain("plugin:door");
        Storage.registerForgetStep("door", null);
        await Storage.forgetDevice();
        expect(step).toHaveBeenCalledTimes(1);
    });
});

describe("the erased keys are the ones the core writes", () => {
    const here = dirname(fileURLToPath(import.meta.url));
    const read = (path: string): string => readFileSync(resolve(here, "../../src", path), "utf8");
    const literal = (path: string, name: string): string => {
        const found = new RegExp(`${name} = "([^"]+)"`).exec(read(path));
        if (!found?.[1]) throw new Error(`${name} not found in ${path}`);
        return found[1];
    };

    test("each key a module persists a user's choice under is on the list", () => {
        const local = [
            literal("kernel/ui/theme.ts", "THEME_KEY"),
            literal("kernel/shared/profile-storage-keys.ts", "PROFILE_STORAGE_KEY"),
            literal("capabilities/pwa/ios-banner.ts", "IOS_DISMISSED_KEY"),
            literal("capabilities/pwa/install-prompt.ts", "DISMISSED_KEY"),
            literal("capabilities/theme-palette/palette-engine.ts", "PALETTE_STORAGE_KEY"),
            literal("utils/i18n/i18n.ts", "LANG_STORAGE_KEY"),
        ];
        expect([...CORE_LOCAL_KEYS].sort()).toEqual(local.sort());
        expect([...CORE_SESSION_KEYS]).toContain(
            literal("kernel/shared/profile-storage-keys.ts", "SELECTED_PROFILE_STORAGE_KEY")
        );
        expect(read("capabilities/offline/db/indexeddb.ts")).toContain(`_dbName: "${DB_NAME}"`);
    });
});
