/// <reference path="../../types/fake-indexeddb-auto.d.ts" />
/**
 * THE ADDRESS OF A WRITE.
 *
 * A write filters the row it touches through the QUERY of its address. Concatenated onto an
 * endpoint that already carries a `#` or a `?`, the filter lands in the fragment — which never
 * leaves the browser — or behind someone else's parameters: the request that reaches the server
 * is then an unfiltered DELETE or PATCH on the whole collection. A typo is enough.
 *
 * These tests run the real drain against `fake-indexeddb` and a controlled `fetch`: what is
 * asserted is the request that left, or that none did.
 */

import { describe, test, expect, vi, beforeAll, beforeEach, afterEach } from "vitest";
import type { Mock } from "vitest";
import type { IndexedDB as IndexedDBModule } from "../../../src/capabilities/offline/db/indexeddb.js";
import type { StorageContract as StorageContractModule } from "../../../src/kernel/shared/storage-contract.js";
import type { applyEdit as applyEditFn } from "../../../src/capabilities/offline/write/local-edit-api.js";
import type { pushOutbox as pushOutboxFn } from "../../../src/capabilities/offline/write/push-engine.js";
import { readServerVersion } from "../../../src/capabilities/offline/write/conflict-store.js";
import {
    filteredUrl,
    judgeWriteAddress,
    _resetWriteAddressWarnings,
} from "../../../src/capabilities/offline/write/write-address.js";
import { WriteOriginsContract } from "../../../src/kernel/shared/write-origins-seam.js";
import { Sync } from "../../../src/api/geoleaf.sync.js";
import { Log } from "../../../src/utils/log/index.js";
import type { FeatureRecord, OutboxEntry } from "../../../src/contracts/sync.contract.js";

type FakeResponse = { ok: boolean; status: number; json: () => Promise<unknown> };
type FetchSpy = Mock<(url: unknown, init?: RequestInit) => Promise<FakeResponse>>;

const DB_NAME = "geoleaf-write-address-test";
const g = globalThis as { GeoLeaf?: unknown; fetch?: unknown };

let IndexedDB: typeof IndexedDBModule;
let StorageContract: typeof StorageContractModule;
let applyEdit: typeof applyEditFn;
let pushOutbox: typeof pushOutboxFn;
let fetchSpy: FetchSpy;
let endpoint: string;

/** Every request answered 200 with one row — a server that does what it is asked. */
function serve(): void {
    fetchSpy = vi.fn(async () => ({ ok: true, status: 200, json: async () => [{ id: 5 }] }));
    globalThis.fetch = fetchSpy as never;
}

const sentUrls = (): URL[] => fetchSpy.mock.calls.map((call) => new URL(String(call[0])));

function readAll<T>(store: string): Promise<T[]> {
    return new Promise((resolve, reject) => {
        const req = (IndexedDB._db as IDBDatabase)
            .transaction([store], "readonly")
            .objectStore(store)
            .getAll();
        req.onsuccess = () => resolve(req.result as T[]);
        req.onerror = () => reject(req.error);
    });
}

/** An entity the server already knows as row 5. */
async function seedRow5(): Promise<void> {
    const features = IndexedDB._ensureModule("Features");
    if (!features) throw new TypeError("no Features module");
    await features.put({
        layerId: "sites",
        localId: "srv:5",
        serverId: "5",
        syncState: "synced",
        updatedAt: 1,
        version: null,
        feature: {
            type: "Feature",
            geometry: { type: "Point", coordinates: [2.3, 48.8] },
            properties: { title: "kept" },
        },
    });
}

beforeAll(async () => {
    await import("fake-indexeddb/auto");
    ({ IndexedDB } = await import("../../../src/capabilities/offline/db/indexeddb.js"));
    ({ StorageContract } = await import("../../../src/kernel/shared/storage-contract.js"));
    ({ applyEdit } = await import("../../../src/capabilities/offline/write/local-edit-api.js"));
    ({ pushOutbox } = await import("../../../src/capabilities/offline/write/push-engine.js"));
});

beforeEach(async () => {
    endpoint = "https://backend.test/sites";
    g.GeoLeaf = {
        Config: {
            getActiveProfile: () => ({
                layers: [
                    {
                        id: "sites",
                        edition: { create: true, update: true, delete: true },
                        write: {
                            enabled: true,
                            endpoint,
                            dialect: "collection",
                            geometryProperty: "geom",
                            properties: ["title"],
                        },
                    },
                ],
            }),
        },
    };
    IndexedDB.close();
    IndexedDB._dbName = DB_NAME;
    await IndexedDB.init();
    StorageContract.init({
        get DB() {
            return IndexedDB;
        },
        isAvailable: () => true,
    });
    WriteOriginsContract._reset();
    _resetWriteAddressWarnings();
    serve();
});

afterEach(async () => {
    IndexedDB.close();
    delete g.GeoLeaf;
    delete g.fetch;
    vi.restoreAllMocks();
    WriteOriginsContract._reset();
    await new Promise<void>((resolve) => {
        const req = globalThis.indexedDB.deleteDatabase(DB_NAME);
        req.onsuccess = req.onerror = req.onblocked = () => resolve();
    });
});

describe("an endpoint that carries a fragment or a query", () => {
    test.each([
        ["a trailing #", "https://backend.test/sites#"],
        ["a fragment", "https://backend.test/sites#rows"],
        ["a trailing ?", "https://backend.test/sites?"],
        ["a query", "https://backend.test/sites?select=*"],
    ])("a deletion never leaves through %s", async (_name, hostile) => {
        await seedRow5();
        endpoint = hostile;
        await applyEdit({ layerId: "sites", kind: "delete", localId: "srv:5" });

        const report = await pushOutbox();

        // Sent as written, the filter sat in the fragment or behind the declared query: the
        // server received a DELETE on the collection.
        expect(fetchSpy).not.toHaveBeenCalled();
        expect(report.pushed).toBe(0);
        // Nothing is lost: the entity and its entry are both still there, the entry set aside.
        expect(await readAll<FeatureRecord>("features")).toHaveLength(1);
        const rows = await readAll<OutboxEntry & { quarantine?: string }>("outbox");
        expect(rows).toHaveLength(1);
        expect(rows[0]?.quarantine).toBe("layerNoLongerWritable");
    });

    test("a modification does not leave either", async () => {
        await seedRow5();
        endpoint = "https://backend.test/sites#";
        await applyEdit({
            layerId: "sites",
            kind: "update",
            localId: "srv:5",
            feature: {
                type: "Feature",
                geometry: { type: "Point", coordinates: [2.3, 48.8] },
                properties: { title: "renamed" },
            },
        });

        await pushOutbox();

        expect(fetchSpy).not.toHaveBeenCalled();
    });

    test("the read-back of a conflict does not leave either", async () => {
        const record = { layerId: "sites", localId: "srv:5", serverId: "5" } as FeatureRecord;

        const snapshot = await readServerVersion(record, {
            endpoint: "https://backend.test/sites#",
            versionProperty: "updated_at",
        });

        expect(fetchSpy).not.toHaveBeenCalled();
        expect(snapshot.outcome).toBe("unreadable");
    });

    test("the refusal is said, with its reason and without the address's query", async () => {
        const warn = vi.spyOn(Log, "warn").mockImplementation(() => undefined);
        await seedRow5();
        endpoint = "https://backend.test/sites?apikey=s3cret";
        await applyEdit({ layerId: "sites", kind: "delete", localId: "srv:5" });

        await pushOutbox();

        const said = warn.mock.calls.map((call) => call.join(" ")).join("\n");
        expect(said).toMatch(/"sites".*query/);
        expect(said).not.toContain("s3cret");
    });
});

describe("an endpoint written as it should be", () => {
    test("the filters of a write sit in the query, encoded", async () => {
        await seedRow5();
        await applyEdit({ layerId: "sites", kind: "delete", localId: "srv:5" });

        const report = await pushOutbox();

        expect(report.pushed).toBe(1);
        const [url] = sentUrls();
        if (!url) throw new TypeError("no request left");
        expect(url.origin + url.pathname).toBe("https://backend.test/sites");
        expect(url.searchParams.get("id")).toBe("eq.5");
        expect(url.hash).toBe("");
    });

    test("filteredUrl encodes what a filter value may hold", () => {
        const url = filteredUrl("https://backend.test/sites", [
            ["id", "eq.a b&c#d"],
            ["updated_at", "eq.2026-08-03T20:41:05.130076+00:00"],
        ]);
        expect(url).toContain("updated_at=eq.2026-08-03T20%3A41%3A05.130076%2B00%3A00");
        const parsed = new URL(url);
        expect(parsed.searchParams.get("id")).toBe("eq.a b&c#d");
        expect(parsed.hash).toBe("");
        expect([...parsed.searchParams.keys()]).toEqual(["id", "updated_at"]);
    });

    test("a relative endpoint is resolved against the page, as the request was", () => {
        const judged = judgeWriteAddress("/api/sites");
        expect(judged).toEqual({
            ok: true,
            href: new URL("/api/sites", document.baseURI).href,
            origin: new URL(document.baseURI).origin,
        });
    });

    test("what is not an address is refused as unreadable", () => {
        expect(judgeWriteAddress("https://")).toEqual({ ok: false, reason: "unreadable" });
        expect(judgeWriteAddress("")).toEqual({ ok: false, reason: "unreadable" });
        expect(judgeWriteAddress("javascript:alert(1)")).toEqual({
            ok: false,
            reason: "unreadable",
        });
    });
});

describe("the origins a host lets its page write to", () => {
    test("without a list, another origin is written to — and said once", async () => {
        const warn = vi.spyOn(Log, "warn").mockImplementation(() => undefined);

        expect(judgeWriteAddress("https://backend.test/sites").ok).toBe(true);
        expect(judgeWriteAddress("https://backend.test/other").ok).toBe(true);
        expect(judgeWriteAddress("/api/sites").ok).toBe(true);

        const said = warn.mock.calls.filter((call) => String(call[0]).includes("another origin"));
        expect(said).toHaveLength(1);
        expect(String(said[0]?.[0])).toContain("https://backend.test");
    });

    test("with a list, an origin outside it is refused and nothing leaves", async () => {
        Sync.setWriteOrigins(["https://api.example.org"]);
        await seedRow5();
        await applyEdit({ layerId: "sites", kind: "delete", localId: "srv:5" });

        const report = await pushOutbox();

        expect(fetchSpy).not.toHaveBeenCalled();
        expect(report.pushed).toBe(0);
        expect(judgeWriteAddress("https://backend.test/sites")).toEqual({
            ok: false,
            reason: "origin",
        });
    });

    test("with a list, an origin inside it is written to, and the page's own always is", async () => {
        // An entry may be written as an address: its origin is what counts.
        Sync.setWriteOrigins(["https://backend.test/anything?x=1"]);
        await seedRow5();
        await applyEdit({ layerId: "sites", kind: "delete", localId: "srv:5" });

        const report = await pushOutbox();

        expect(report.pushed).toBe(1);
        expect(judgeWriteAddress("/api/sites").ok).toBe(true);
    });

    test("a plugin about to send something elsewhere asks the same list", () => {
        const allowed = (address: string): boolean => Sync.isWriteOriginAllowed(address);
        expect(allowed("https://backend.test/photos?album=1")).toBe(true);
        expect(allowed("ftp://backend.test/photos")).toBe(false);
        expect(allowed("http://")).toBe(false);

        Sync.setWriteOrigins(["https://api.example.org"]);
        expect(allowed("https://api.example.org/photos")).toBe(true);
        expect(allowed("/photos")).toBe(true);
        expect(allowed("https://backend.test/photos")).toBe(false);
        expect(allowed("http://api.example.org/photos")).toBe(false);
    });

    test("an empty list leaves the page's own origin only, and `null` lifts the list", () => {
        Sync.setWriteOrigins([]);
        expect(judgeWriteAddress("https://backend.test/sites").ok).toBe(false);
        expect(judgeWriteAddress("/api/sites").ok).toBe(true);

        Sync.setWriteOrigins(null);
        expect(judgeWriteAddress("https://backend.test/sites").ok).toBe(true);
    });

    test("an entry that is not an address is dropped, and said", () => {
        const warn = vi.spyOn(Log, "warn").mockImplementation(() => undefined);
        Sync.setWriteOrigins(["not an address", "https://backend.test"]);

        expect(WriteOriginsContract._get()).toEqual(["https://backend.test"]);
        expect(warn).toHaveBeenCalledOnce();
    });

    test("a value that is neither a list nor null does not lift the list in force", () => {
        const warn = vi.spyOn(Log, "warn").mockImplementation(() => undefined);
        Sync.setWriteOrigins(["https://backend.test"]);
        Sync.setWriteOrigins("https://elsewhere.test" as unknown as string[]);
        Sync.setWriteOrigins(undefined as unknown as null);

        expect(WriteOriginsContract._get()).toEqual(["https://backend.test"]);
        expect(warn).toHaveBeenCalledTimes(2);
    });
});
