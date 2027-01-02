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

import { Log } from "../../../src/utils/log/index.js";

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
    let requeueQuarantined: (typeof import("../../../src/capabilities/offline/write/quarantine-api.js"))["requeueQuarantined"];
    let discardQuarantined: (typeof import("../../../src/capabilities/offline/write/quarantine-api.js"))["discardQuarantined"];
    let WriteOriginsContract: (typeof import("../../../src/kernel/shared/write-origins-seam.js"))["WriteOriginsContract"];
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
        ({ requeueQuarantined, discardQuarantined } =
            await import("../../../src/capabilities/offline/write/quarantine-api.js"));
        ({ WriteOriginsContract } =
            await import("../../../src/kernel/shared/write-origins-seam.js"));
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

    /** The server answers `reply`. */
    function answer(reply: (init: RequestInit | undefined, url: string) => object): void {
        fetchSpy.mockImplementation(async (url: string, init?: RequestInit) => reply(init, url));
    }
    const created = { ok: true, status: 201, json: async () => [{ id: 1 }] };

    test("🛑 somebody signs in DURING the pass: what is left of it waits", async () => {
        subject = "alice";
        await capture("guarded", "one");
        await capture("guarded", "two");
        answer(() => {
            subject = "bob";
            return created;
        });
        const report = await pushOutbox();
        expect(fetchSpy).toHaveBeenCalledTimes(1);
        expect(report.pushed).toBe(1);
        expect(report.heldForOwner).toBe(1);
        expect((await readAll("outbox")).map((e) => e.state)).toEqual(["pending"]);
    });

    test("🛑 a conflict met as the session changes hands is not settled under the newcomer", async () => {
        subject = "alice";
        await applyEdit({
            layerId: "guarded",
            kind: "update",
            localId: "42",
            feature: { type: "Feature", properties: { title: "hers" } },
            baseVersion: { kind: "etag", value: "v1" },
        });
        const [entry] = await readAll("outbox");
        expect(entry?.baseVersion).toBeTruthy();
        answer(() => {
            subject = "bob";
            return { ok: true, status: 200, json: async () => [] };
        });
        const report = await pushOutbox();
        expect(fetchSpy).toHaveBeenCalledTimes(1);
        expect(report).toMatchObject({ attempted: 0, conflicts: 0, heldForOwner: 1 });
        const [left] = await readAll("outbox");
        expect(left).toMatchObject({ state: "pending", owner: "alice", inFlightAt: null });
    });

    describe("a redirection", () => {
        const redirectOf = async (): Promise<unknown> => {
            await capture("guarded");
            await pushOutbox();
            return fetchSpy.mock.calls[0][1].redirect;
        };
        afterEach(() => WriteOriginsContract._reset());

        test("🛑 is refused once the host listed the origins it writes to", async () => {
            WriteOriginsContract.set(["https://backend.test"]);
            expect(await redirectOf()).toBe("error");
        });
        test("is followed without a list", async () => {
            expect(await redirectOf()).toBeUndefined();
        });
    });

    describe("two people, one entity", () => {
        const edit = (localId: string, kind: string, properties?: Record<string, unknown>) =>
            applyEdit({
                layerId: "guarded",
                kind,
                localId,
                ...(properties && { feature: { type: "Feature", properties } }),
            });
        const titles = async () =>
            (await readAll("features")).map(
                (r) => (r.feature as { properties: { title: string } }).properties.title
            );

        test("🛑 the second one's edit is refused, and the first one's capture is untouched", async () => {
            subject = "alice";
            const made = await capture("guarded", "hers");
            const heard = vi.fn();
            document.addEventListener("geoleaf:offline:outbox-queued", heard);
            subject = "bob";
            const report = await edit(made.localId, "update", { title: "his" });
            document.removeEventListener("geoleaf:offline:outbox-queued", heard);

            expect(report).toMatchObject({ refused: "heldByAnotherSession", entryId: null });
            expect(heard).not.toHaveBeenCalled();
            expect(await titles()).toEqual(["hers"]);
            expect(await readAll("outbox")).toHaveLength(1);
        });

        test("🛑 the second one's deletion does not cancel the first one's creation", async () => {
            subject = "alice";
            const made = await capture("guarded", "hers");
            subject = "bob";
            expect((await edit(made.localId, "delete")).refused).toBe("heldByAnotherSession");
            expect(await titles()).toEqual(["hers"]);
            expect(await readAll("outbox")).toHaveLength(1);
        });

        /** Rewrites the only queue entry. */
        const patchEntry = async (patch: Record<string, unknown>) => {
            const [entry] = await readAll("outbox");
            const store = IndexedDB._db.transaction(["outbox"], "readwrite").objectStore("outbox");
            await request(store.put({ ...entry, ...patch }));
            return String(entry?.id);
        };
        const sentTitles = () =>
            fetchSpy.mock.calls.map(
                ([, init]: [string, RequestInit]) => JSON.parse(String(init.body)).title
            );

        test("🛑 a capture set aside blocks nobody, and each sends its own author's values", async () => {
            subject = "alice";
            const made = await capture("guarded", "hers");
            const id = await patchEntry({
                state: "quarantined",
                quarantine: "retryBudgetExhausted",
            });
            subject = "bob";
            expect((await edit(made.localId, "update", { title: "his" })).refused).toBeNull();
            expect((await edit(made.localId, "update", { title: "his 2" })).refused).toBeNull();
            expect((await readAll("outbox")).map((e) => e.owner)).toEqual(["alice", "bob"]);
            expect(await titles()).toEqual(["his 2"]);

            subject = "alice";
            expect(await requeueQuarantined(id)).toEqual({ ok: true });
            await pushOutbox();
            expect(sentTitles()).toEqual(["hers"]);
            const [record] = await readAll("features");
            expect(record).toMatchObject({ syncState: "pending", serverId: "1" });
            expect(await titles()).toEqual(["his 2"]);

            subject = "bob";
            await pushOutbox();
            expect(sentTitles()).toEqual(["hers", "his 2"]);
            expect(await readAll("outbox")).toHaveLength(0);
            expect((await readAll("features"))[0]?.syncState).toBe("synced");
        });

        test("🛑 a layer that sends no token holds nobody's edit back", async () => {
            subject = "alice";
            const made = await capture("open", "hers");
            subject = "bob";
            const report = await applyEdit({
                layerId: "open",
                kind: "update",
                localId: made.localId,
                feature: { type: "Feature", properties: { title: "his" } },
            });
            expect(report.refused).toBeNull();
            expect(await readAll("outbox")).toHaveLength(1);
        });

        test("a capture held for somebody else is listed as such, and only then", async () => {
            subject = "alice";
            await capture("guarded", "hers");
            expect((await IndexedDB.listPendingEdits())[0]).not.toHaveProperty("heldForOwner");
            subject = "bob";
            expect((await IndexedDB.listPendingEdits())[0]?.heldForOwner).toBe(true);
            subject = null;
            expect((await IndexedDB.listPendingEdits())[0]).not.toHaveProperty("heldForOwner");
        });

        test("🛑 it can be discarded, on confirmation, and the entity opens again", async () => {
            subject = "alice";
            const made = await capture("guarded", "hers");
            const [entry] = await readAll("outbox");
            const id = String(entry?.id);
            expect(await discardQuarantined(id, made.localId)).toMatchObject({
                refused: "notQuarantined",
            });
            subject = "bob";
            expect(await discardQuarantined(id, "other")).toMatchObject({
                refused: "confirmationMismatch",
            });
            expect(await readAll("outbox")).toHaveLength(1);
            expect(await discardQuarantined(id, made.localId)).toEqual({ ok: true });
            expect(await readAll("outbox")).toHaveLength(0);
        });

        test("one on the wire is not discarded from under its send", async () => {
            subject = "alice";
            const made = await capture("guarded", "hers");
            const id = await patchEntry({ state: "inFlight", inFlightAt: Date.now() });
            subject = "bob";
            expect((await discardQuarantined(id, made.localId)).ok).toBe(false);
        });

        test("once the capture has left, the entity is anybody's", async () => {
            subject = "alice";
            const made = await capture("guarded", "hers");
            await pushOutbox();
            subject = "bob";
            expect((await edit(made.localId, "update", { title: "his" })).refused).toBeNull();
            expect((await readAll("outbox"))[0]?.owner).toBe("bob");
        });

        test("one person's edits still merge, and so do those nobody was named for", async () => {
            subject = "alice";
            const hers = await capture("guarded", "hers");
            expect((await edit(hers.localId, "update", { title: "hers 2" })).refused).toBeNull();
            subject = null;
            const nobodys = await capture("guarded", "nobody");
            subject = "bob";
            expect((await edit(nobodys.localId, "update", { title: "his" })).refused).toBeNull();
            expect(await readAll("outbox")).toHaveLength(2);
        });
    });

    describe("the identity read back after a 409", () => {
        const readBack = async (rows: (localId: string) => unknown): Promise<unknown> => {
            const made = await capture("guarded");
            answer((init) =>
                init?.method === "POST"
                    ? { ok: false, status: 409, json: async () => ({}) }
                    : { ok: true, status: 200, json: async () => rows(made.localId) }
            );
            await pushOutbox();
            return (await readAll("features"))[0]?.serverId;
        };

        test("one row carrying the client identity is believed", async () => {
            expect(await readBack((local_id) => [{ id: 5, local_id }])).toBe("5");
            const asked = String(fetchSpy.mock.calls.at(-1)?.[0]);
            expect(new URL(asked).searchParams.get("select")).toBe("id,local_id");
        });

        test("a single row without the column is believed, and the console says so", async () => {
            const warn = vi.spyOn(Log, "warn");
            expect(await readBack(() => [{ id: 5 }])).toBe("5");
            expect(warn.mock.calls.flat().join(" ")).toContain("does not carry `local_id`");
            warn.mockRestore();
        });

        test.each<[string, (localId: string) => unknown]>([
            ["another row", () => [{ id: 777, local_id: "someone-else" }]],
            ["a row whose identity is empty", () => [{ id: 777, local_id: null }]],
            ["several rows that do not say which they are", () => [{ id: 777 }, { id: 5 }]],
            [
                "a filter the server ignored",
                (local_id) => [
                    { id: 777, local_id: "someone-else" },
                    { id: 5, local_id },
                ],
            ],
        ])("🛑 %s gives no identity, and the capture stays replayable", async (_case, rows) => {
            expect(await readBack(rows)).toBeNull();
            expect((await readAll("outbox"))[0]?.state).toBe("failed");
        });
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
