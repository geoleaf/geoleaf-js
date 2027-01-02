/// <reference path="../../types/fake-indexeddb-auto.d.ts" />
/**
 * A photo kept on the device knows who took it, and may leave only under that session — the rule
 * its capture already follows (`outbox-entry-owner.test.ts`), on the same engine.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { SessionReaderContract } from "../../../src/kernel/shared/session-reader-seam.js";

const DB_NAME = "geoleaf-images-owner-test";

describe("a stored photo leaves under the session that took it", () => {
    let IndexedDB: typeof import("../../../src/capabilities/offline/db/indexeddb.js").IndexedDB;
    let subject: string | null;
    let state: "valid" | "absent";

    beforeAll(async () => {
        await import("fake-indexeddb/auto");
        ({ IndexedDB } = await import("../../../src/capabilities/offline/db/indexeddb.js"));
    });

    beforeEach(async () => {
        state = "valid";
        const layer = (id: string, auth: string) => ({
            id,
            write: { enabled: true, endpoint: "https://backend.test/w", auth },
        });
        vi.stubGlobal("GeoLeaf", {
            Config: {
                getActiveProfile: () => ({
                    layers: [layer("guarded", "bearer"), layer("open", "none")],
                }),
            },
        });
        SessionReaderContract._reset();
        SessionReaderContract.register(() => ({
            state,
            expiresAt: null,
            ...(subject !== null && { subject }),
        }));
        IndexedDB.close();
        IndexedDB._dbName = DB_NAME;
        await IndexedDB.init();
    });

    afterEach(async () => {
        SessionReaderContract._reset();
        vi.unstubAllGlobals();
        IndexedDB.close();
        await new Promise<void>((resolve) => {
            const req = globalThis.indexedDB.deleteDatabase(DB_NAME);
            req.onsuccess = req.onerror = req.onblocked = () => resolve();
        });
    });

    const keep = (id: string): Promise<unknown> =>
        IndexedDB.storeImageLocally({
            id,
            blob: new Blob(["x"]),
            filename: "p.jpg",
            type: "image/jpeg",
            size: 1,
            endpoint: "https://backend.test/photos",
        });

    const bind = (id: string, layerId: string): Promise<unknown> =>
        IndexedDB.bindLocalImage(id, { layerId, localId: "loc:1" });

    it.each([
        ["bound to a layer that sends the token", "guarded"],
        ["not bound yet", null],
        ["bound to a layer the profile does not know", "gone"],
    ])("🛑 %s, it waits for its own session, as its capture does", async (_case, layerId) => {
        subject = "alice";
        await keep("hers");
        if (layerId) await bind("hers", layerId);
        expect(await IndexedDB.mayUploadImage("hers")).toBe(true);
        subject = "bob";
        expect(await IndexedDB.mayUploadImage("hers")).toBe(false);
        // A session whose reader names nobody: its capture leaves, and so does the photo.
        subject = null;
        expect(await IndexedDB.mayUploadImage("hers")).toBe(true);
        state = "absent";
        expect(await IndexedDB.mayUploadImage("hers")).toBe(false);
    });

    it("🛑 on a layer that sends no token, it leaves as its capture does", async () => {
        subject = "alice";
        await keep("hers");
        await bind("hers", "open");
        subject = "bob";
        expect(await IndexedDB.mayUploadImage("hers")).toBe(true);
    });

    it("nobody's photo of a guarded layer waits for a session, whoever's it is", async () => {
        subject = null;
        await keep("nobodys");
        await bind("nobodys", "guarded");
        expect(await IndexedDB.mayUploadImage("nobodys")).toBe(true);
        state = "absent";
        expect(await IndexedDB.mayUploadImage("nobodys")).toBe(false);
    });

    it("binding it to its entity keeps its owner", async () => {
        subject = "alice";
        await keep("hers");
        subject = "bob";
        await IndexedDB.bindLocalImage("hers", { layerId: "sites", localId: "loc:1" });
        expect(await IndexedDB.getLocalImage("hers")).toMatchObject({ owner: "alice" });
    });

    it("one nobody was named for carries no owner, and may leave", async () => {
        subject = null;
        await keep("nobodys");
        expect(await IndexedDB.getLocalImage("nobodys")).not.toHaveProperty("owner");
        subject = "bob";
        expect(await IndexedDB.mayUploadImage("nobodys")).toBe(true);
    });

    it("one the store does not hold may not", async () => {
        subject = null;
        expect(await IndexedDB.mayUploadImage("absent")).toBe(false);
    });
});
