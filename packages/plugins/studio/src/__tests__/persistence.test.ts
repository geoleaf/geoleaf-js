// @vitest-environment node
/*!
 * @geoleaf-plugins/studio — saving the draft and offering it back
 * © 2026 Mattieu Pottier — MIT License
 */
import "fake-indexeddb/auto";

import { afterEach, describe, expect, it, vi } from "vitest";

import {
    canKeepBytes,
    createIndexedDbAssetStore,
    createIndexedDbStore,
} from "../adapters/indexeddb-store.js";
import { addLayer } from "../domain/commands/structure.js";
import { createEmptyDraft } from "../domain/draft.js";
import { type DraftSnapshot, toSnapshot } from "../domain/snapshot.js";
import {
    createAutosave,
    createMemoryAssetStore,
    restoreDraft,
    type DraftStore,
} from "../services/persistence.js";

/** A store in memory, which counts its writes. */
function memory(): DraftStore & { writes: DraftSnapshot[]; value: unknown } {
    const store = {
        writes: [] as DraftSnapshot[],
        value: undefined as unknown,
        read: () => Promise.resolve(store.value),
        write: (s: DraftSnapshot) => {
            store.writes.push(s);
            store.value = s;
            return Promise.resolve();
        },
        clear: () => {
            store.value = undefined;
            return Promise.resolve();
        },
    };
    return store;
}

afterEach(() => {
    vi.useRealTimers();
});

describe("autosave", () => {
    it("writes once after a burst of changes", async () => {
        vi.useFakeTimers();
        const store = memory();
        const autosave = createAutosave(store, () => undefined, 100);
        const a = createEmptyDraft("a");
        autosave.schedule(a);
        autosave.schedule(addLayer("x").apply(a));
        expect(store.writes).toHaveLength(0);
        await vi.advanceTimersByTimeAsync(100);
        expect(store.writes).toHaveLength(1);
        expect(store.writes[0]?.files.some((f) => f.path === "layers/x/x_config.json")).toBe(true);
    });

    it("writes the pending draft at once on flush, and nothing when none is pending", async () => {
        const store = memory();
        const autosave = createAutosave(store, () => undefined, 10_000);
        await autosave.flush();
        expect(store.writes).toHaveLength(0);
        autosave.schedule(createEmptyDraft("a"));
        await autosave.flush();
        expect(store.writes).toHaveLength(1);
        await autosave.flush();
        expect(store.writes).toHaveLength(1);
    });

    it("reports a failed write and keeps the draft pending", async () => {
        const errors: unknown[] = [];
        const failing = { ...memory(), write: () => Promise.reject(new Error("quota")) };
        const autosave = createAutosave(failing, (e) => errors.push(e), 10_000);
        autosave.schedule(createEmptyDraft("a"));
        await autosave.flush();
        expect(errors).toHaveLength(1);
        await autosave.flush();
        expect(errors).toHaveLength(2);
    });

    it("forgets: no pending write, stored draft erased", async () => {
        vi.useFakeTimers();
        const store = memory();
        store.value = toSnapshot(createEmptyDraft("old"));
        const autosave = createAutosave(store, () => undefined, 100);
        autosave.schedule(createEmptyDraft("a"));
        await autosave.forget();
        await vi.advanceTimersByTimeAsync(200);
        expect(store.writes).toHaveLength(0);
        expect(store.value).toBeUndefined();
    });

    it("holds: neither the delay nor a flush overwrites the stored draft until released", async () => {
        vi.useFakeTimers();
        const store = memory();
        store.value = toSnapshot(createEmptyDraft("offered"));
        const autosave = createAutosave(store, () => undefined, 100);
        autosave.hold();
        autosave.schedule(createEmptyDraft("edited"));
        await vi.advanceTimersByTimeAsync(200);
        await autosave.flush();
        expect(store.writes).toHaveLength(0);
        expect((store.value as DraftSnapshot | undefined)?.id).toBe("offered");
        // Released keeping the change: written after the delay.
        autosave.release(true);
        await vi.advanceTimersByTimeAsync(200);
        expect((store.value as DraftSnapshot | undefined)?.id).toBe("edited");
    });

    it("releases dropping the change: the stored draft stays as it was", async () => {
        vi.useFakeTimers();
        const store = memory();
        store.value = toSnapshot(createEmptyDraft("offered"));
        const autosave = createAutosave(store, () => undefined, 100);
        autosave.hold();
        autosave.schedule(createEmptyDraft("edited"));
        autosave.release(false);
        await vi.advanceTimersByTimeAsync(200);
        await autosave.flush();
        expect(store.writes).toHaveLength(0);
        expect((store.value as DraftSnapshot | undefined)?.id).toBe("offered");
    });
});

describe("restoreDraft", () => {
    it("gives the stored draft back, or null for none, a bad one or a failing store", async () => {
        const store = memory();
        expect(await restoreDraft(store)).toBeNull();
        store.value = toSnapshot(createEmptyDraft("kept"));
        expect((await restoreDraft(store))?.id).toBe("kept");
        store.value = { version: 1, id: "../x", files: [] };
        expect(await restoreDraft(store)).toBeNull();
        const broken = { ...memory(), read: () => Promise.reject(new Error("blocked")) };
        expect(await restoreDraft(broken)).toBeNull();
    });
});

describe("the IndexedDB store", () => {
    it("writes, reads back after reopening, and clears — in a database of its own", async () => {
        const store = createIndexedDbStore(indexedDB);
        expect(await store.read()).toBeUndefined();
        await store.write(toSnapshot(addLayer("sites").apply(createEmptyDraft("demo"))));
        const reopened = createIndexedDbStore(indexedDB);
        expect((await restoreDraft(reopened))?.files.has("layers/sites/sites_config.json")).toBe(
            true
        );
        const names = (await indexedDB.databases()).map((d) => d.name);
        expect(names).toContain("geoleaf-studio");
        await reopened.clear();
        expect(await store.read()).toBeUndefined();
    });

    it("holds no secret: only the snapshot of the draft is stored", async () => {
        const store = createIndexedDbStore(indexedDB);
        const snapshot = toSnapshot(createEmptyDraft("demo"));
        await store.write(snapshot);
        expect(Object.keys((await store.read()) as object).sort()).toEqual([
            "assets",
            "files",
            "id",
            "version",
        ]);
        await store.clear();
    });
});

describe("whether IndexedDB keeps bytes", () => {
    it("says yes where a Blob is written and read back, and leaves nothing behind", async () => {
        expect(await canKeepBytes(indexedDB)).toBe(true);
        const bytes = createIndexedDbAssetStore(indexedDB);
        expect(await bytes.get("probe")).toBeUndefined();
    });

    it("says no, without throwing, where the store fails — a private window's IndexedDB", async () => {
        // Opens, then fails on the write: what WebKit's ephemeral storage does with a Blob.
        const failing = {
            open: () => {
                const request: { onsuccess?: () => void; onerror?: () => void; error: Error } = {
                    error: new Error("IndexedDB transaction failed"),
                };
                setTimeout(() => request.onerror?.());
                return request;
            },
        } as unknown as IDBFactory;
        expect(await canKeepBytes(failing)).toBe(false);
    });
});

describe("the byte stores of the data files", () => {
    const KEY_A = "a".repeat(64);
    const KEY_B = "b".repeat(64);

    it.each([
        ["IndexedDB", () => createIndexedDbAssetStore(indexedDB)],
        ["memory", () => createMemoryAssetStore()],
    ])("%s: keeps bytes by key, and prunes what no draft refers to", async (_name, make) => {
        const bytes = make();
        await bytes.put(KEY_A, new Blob(["{}"], { type: "application/geo+json" }));
        await bytes.put(KEY_B, new Blob(["<svg/>"]));
        expect(await (await bytes.get(KEY_A))?.text()).toBe("{}");
        await bytes.prune(new Set([KEY_B]));
        expect(await bytes.get(KEY_A)).toBeUndefined();
        expect(await (await bytes.get(KEY_B))?.text()).toBe("<svg/>");
        await bytes.prune(new Set());
    });

    it("reads anything but bytes under a key as absent — the store is shared with the origin", async () => {
        const db = await new Promise<IDBDatabase>((resolve, reject) => {
            const request = indexedDB.open("geoleaf-studio", 1);
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
        const tx = db.transaction("assets", "readwrite");
        tx.objectStore("assets").put({ planted: true }, KEY_A);
        await new Promise((resolve) => (tx.oncomplete = resolve));
        db.close();
        const bytes = createIndexedDbAssetStore(indexedDB);
        expect(await bytes.get(KEY_A)).toBeUndefined();
        await bytes.prune(new Set());
    });
});
