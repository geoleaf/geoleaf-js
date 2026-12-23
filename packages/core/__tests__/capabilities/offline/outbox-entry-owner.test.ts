/// <reference path="../../types/fake-indexeddb-auto.d.ts" />
/**
 * A queued capture knows WHO made it, and leaves only under that person's session.
 *
 * On a device several people use, the queue outlives a sign-out: what one person captured
 * off-network was sent, at the next drain, with the token of whoever signed in after them —
 * recorded by the server as the second person's work. The session reader may now name the
 * holder of the session (`subject`, opaque); a capture is stamped with it, and one stamped
 * for somebody else stays queued.
 *
 * Runs against `fake-indexeddb` with a controlled `fetch`, like `write-auth-drain.test.ts`.
 */

import { describe, test, expect, beforeAll, beforeEach, afterEach, vi } from "vitest";

const DB_NAME = "geoleaf-entry-owner-test";

function feature(title: string) {
    return {
        type: "Feature",
        geometry: { type: "Point", coordinates: [-60.64, -32.94] },
        properties: { title },
    };
}

describe("outbox — a capture leaves under the session that made it", () => {
    // `any`: the engine is loaded by dynamic import AFTER `fake-indexeddb/auto`, as the
    // neighbouring drain suites do — its static types are not what is under test here.
    let IndexedDB: any;
    let StorageContract: any;
    let SessionReaderContract: any;
    let applyEdit: any;
    let pushOutbox: any;
    let fetchSpy: any;
    let subject: string | null | undefined;

    const request = <T>(req: IDBRequest<T>): Promise<T> =>
        new Promise((resolve, reject) => {
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => reject(req.error);
        });
    const readAll = (store: string): Promise<Record<string, unknown>[]> =>
        request(IndexedDB._db.transaction([store], "readonly").objectStore(store).getAll());

    const layer = (id: string, auth: string) => ({
        id,
        edition: { create: true, update: true, delete: true },
        write: {
            enabled: true,
            endpoint: `https://backend.test/${id}`,
            dialect: "collection",
            properties: ["title"],
            auth,
        },
    });

    beforeAll(async () => {
        await import("fake-indexeddb/auto");
        ({ IndexedDB } = await import("../../../src/capabilities/offline/db/indexeddb.js"));
        ({ StorageContract } = await import("../../../src/kernel/shared/storage-contract.js"));
        ({ SessionReaderContract } =
            await import("../../../src/kernel/shared/session-reader-seam.js"));
        ({ applyEdit } = await import("../../../src/capabilities/offline/write/local-edit-api.js"));
        ({ pushOutbox } = await import("../../../src/capabilities/offline/write/push-engine.js"));
    });

    beforeEach(async () => {
        (globalThis as Record<string, unknown>).GeoLeaf = {
            Config: {
                getActiveProfile: () => ({
                    layers: [layer("guarded", "bearer"), layer("open", "none")],
                }),
            },
        };
        fetchSpy = vi.fn(async () => ({ ok: true, status: 201, json: async () => [{ id: 1 }] }));
        globalThis.fetch = fetchSpy;
        SessionReaderContract._reset();
        subject = undefined;
        SessionReaderContract.register(() => ({
            state: "valid",
            expiresAt: null,
            ...(subject !== undefined && { subject }),
        }));
        IndexedDB.close();
        IndexedDB._dbName = DB_NAME;
        await IndexedDB.init();
        StorageContract.init({
            get DB() {
                return IndexedDB;
            },
            isAvailable: () => true,
        });
    });

    afterEach(async () => {
        SessionReaderContract._reset();
        IndexedDB.close();
        delete (globalThis as Record<string, unknown>).GeoLeaf;
        delete (globalThis as Record<string, unknown>).fetch;
        await new Promise<void>((resolve) => {
            const req = globalThis.indexedDB.deleteDatabase(DB_NAME);
            req.onsuccess = req.onerror = req.onblocked = () => resolve();
        });
    });

    const capture = (layerId: string, title = "A") =>
        applyEdit({ layerId, kind: "create", feature: feature(title) });

    test("a capture is stamped with the subject the reader names", async () => {
        subject = "alice";
        await capture("guarded");
        const [entry] = await readAll("outbox");
        expect(entry?.owner).toBe("alice");
    });

    test("no subject named: the capture carries no owner, and leaves as before", async () => {
        await capture("guarded");
        const [entry] = await readAll("outbox");
        expect("owner" in (entry ?? {})).toBe(false);
        subject = "bob";
        const report = await pushOutbox();
        expect(fetchSpy).toHaveBeenCalledTimes(1);
        expect(report.heldForOwner).toBe(0);
    });

    test("🛑 a capture made under another session stays queued: nothing leaves, nothing is spent", async () => {
        subject = "alice";
        await capture("guarded");
        subject = "bob";

        const report = await pushOutbox();

        expect(fetchSpy).not.toHaveBeenCalled();
        expect(report.heldForOwner).toBe(1);
        expect(report.attempted).toBe(0);
        expect(report.haltedBy).toBeNull();
        const [entry] = await readAll("outbox");
        expect(entry?.state).toBe("pending");
        expect(entry?.attempts ?? 0).toBe(0);
    });

    test("it leaves when its own session is back", async () => {
        subject = "alice";
        await capture("guarded");
        subject = "bob";
        await pushOutbox();
        subject = "alice";
        const report = await pushOutbox();
        expect(fetchSpy).toHaveBeenCalledTimes(1);
        expect(report.heldForOwner).toBe(0);
        expect(report.pushed).toBe(1);
    });

    test("the pass walks past it: the current holder's own capture leaves", async () => {
        subject = "alice";
        await capture("guarded", "hers");
        subject = "bob";
        await capture("guarded", "his");

        const report = await pushOutbox();

        expect(report.heldForOwner).toBe(1);
        expect(report.pushed).toBe(1);
        expect(JSON.parse(fetchSpy.mock.calls[0][1].body).title).toBe("his");
    });

    test("a layer that sends no token is not concerned", async () => {
        subject = "alice";
        await capture("open");
        subject = "bob";
        const report = await pushOutbox();
        expect(fetchSpy).toHaveBeenCalledTimes(1);
        expect(report.heldForOwner).toBe(0);
    });

    test("a reader that cannot name the holder now does not strand the capture", async () => {
        subject = "alice";
        await capture("guarded");
        subject = null;
        const report = await pushOutbox();
        expect(fetchSpy).toHaveBeenCalledTimes(1);
        expect(report.heldForOwner).toBe(0);
    });
});
