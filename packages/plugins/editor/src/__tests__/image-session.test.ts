/**
 * image-session.test.ts — a photo kept on a shared device, from the session that took it to the
 * server.
 *
 * The real image store of this plugin, the real offline engine and `forgetDevice` of the core, over
 * `fake-indexeddb`; only the network and the session are doubled. What is judged is which photo
 * left, under whom, how many times — and what the device still holds.
 */
import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const BASE = "https://backend.test";
const PHOTOS = `${BASE}/photos`;
const DELIVERED = `${BASE}/files/p.jpg`;

/** Each upload the server received, with the session open as it arrived. */
let uploads: (string | null)[];
/** Each entity write the server received. */
let writes: { who: string | null; photo: unknown }[];
let subject: string | null;
let photoStatus: number;
let isOnline: boolean;
/** Runs as the server receives a photo. */
let onUpload: () => void;

async function load() {
    vi.resetModules();
    const { IndexedDB } = await import("../../../../core/src/capabilities/offline/db/indexeddb.js");
    const { StorageContract } =
        await import("../../../../core/src/kernel/shared/storage-contract.js");
    const { SessionReaderContract } =
        await import("../../../../core/src/kernel/shared/session-reader-seam.js");
    const { DrainHooksContract } =
        await import("../../../../core/src/kernel/shared/drain-hooks-seam.js");
    const { applyEdit } =
        await import("../../../../core/src/capabilities/offline/write/local-edit-api.js");
    const { pushOutbox } =
        await import("../../../../core/src/capabilities/offline/write/push-engine.js");
    const { forgetDevice } = await import("../../../../core/src/kernel/storage/forget-device.js");
    await IndexedDB.init();
    StorageContract.init({
        get DB() {
            return IndexedDB;
        },
        isAvailable: () => true,
    } as unknown as Parameters<typeof StorageContract.init>[0]);
    SessionReaderContract.register(() => ({
        state: subject === null ? "absent" : "valid",
        expiresAt: null,
        ...(subject !== null && { subject }),
    }));
    const layer = {
        id: "sites",
        edition: { create: true, update: true, delete: true },
        write: {
            enabled: true,
            endpoint: `${BASE}/sites`,
            dialect: "collection",
            properties: ["photo", "note"],
            auth: "bearer",
        },
    };
    vi.stubGlobal("GeoLeaf", {
        Config: { getActiveProfile: () => ({ layers: [layer] }) },
        Storage: {
            DB: IndexedDB,
            applyEdit,
        },
    });
    const images = await import("../persistence/image-store.js");
    DrainHooksContract.register("editor:images", images.retryPendingImages);
    return { IndexedDB, applyEdit, pushOutbox, forgetDevice, images };
}
let app: Awaited<ReturnType<typeof load>>;

beforeEach(async () => {
    uploads = [];
    writes = [];
    subject = "alice";
    photoStatus = 200;
    isOnline = true;
    onUpload = () => undefined;
    localStorage.clear();
    Object.defineProperty(navigator, "onLine", { configurable: true, get: () => isOnline });
    vi.stubGlobal(
        "fetch",
        vi.fn(async (input: string, init: RequestInit = {}) => {
            const json = (status: number, body: unknown): Response =>
                new Response(JSON.stringify(body), { status });
            if (String(input) === PHOTOS) {
                uploads.push(subject);
                onUpload();
                return json(photoStatus, { url: DELIVERED });
            }
            const body = JSON.parse(String(init.body ?? "{}")) as Record<string, unknown>;
            writes.push({ who: subject, photo: body.photo });
            return json(201, [{ id: 1 }]);
        })
    );
    app = await load();
});

afterEach(async () => {
    app.IndexedDB.close();
    await new Promise<void>((resolve) => {
        const request = indexedDB.deleteDatabase("geoleaf-db");
        request.onsuccess = request.onerror = request.onblocked = () => resolve();
    });
    vi.unstubAllGlobals();
});

/** Captures an entity and its photo off-network, as the editor does. */
async function captureOffline(): Promise<{ imageId: string; localId: string }> {
    isOnline = false;
    const file = new File([new Uint8Array([1, 2, 3])], "p.jpg", { type: "image/jpeg" });
    const token = await app.images.uploadImage(file, PHOTOS, "photo");
    expect(token).toMatch(/^gl-img:/);
    const properties = { photo: token };
    const geometry = { type: "Point", coordinates: [1, 2] };
    const { localId } = await app.applyEdit({
        layerId: "sites",
        kind: "create",
        feature: { type: "Feature", geometry, properties },
    });
    await app.images.claimImages(properties, "sites", localId);
    isOnline = true;
    return { imageId: token.slice("gl-img:".length), localId };
}

describe("une photo part sous la session qui l'a prise", () => {
    it("🛑 elle attend, comme sa saisie, quand une autre personne est connectée", async () => {
        const { imageId } = await captureOffline();
        subject = "bob";
        const report = await app.pushOutbox();
        expect(report.heldForOwner).toBe(1);
        expect(uploads).toEqual([]);
        expect(await app.IndexedDB.getLocalImage(imageId)).toMatchObject({
            uploaded: 0,
            url: null,
        });

        subject = "alice";
        await app.pushOutbox();
        expect(uploads).toEqual(["alice"]);
        expect(writes).toEqual([{ who: "alice", photo: DELIVERED }]);
    });

    it("elle attend aussi sans session", async () => {
        await captureOffline();
        subject = null;
        await expect(app.images.retryPendingImages()).resolves.toMatchObject({
            attempted: 0,
            held: 1,
        });
        expect(uploads).toEqual([]);
    });

    it("🛑 la session change pendant l'envoi : l'adresse est gardée, et le fichier ne repart pas", async () => {
        const { imageId } = await captureOffline();
        onUpload = () => (subject = "bob");
        await expect(app.images.retryPendingImages()).resolves.toMatchObject({
            uploaded: 0,
            held: 1,
        });
        expect(await app.IndexedDB.getLocalImage(imageId)).toMatchObject({
            uploaded: 0,
            url: DELIVERED,
        });

        subject = "alice";
        await app.pushOutbox();
        expect(uploads).toEqual(["alice"]);
        expect(writes).toEqual([{ who: "alice", photo: DELIVERED }]);
    });

    it("🛑 une photo sans cachet ne réécrit pas la saisie d'une autre personne", async () => {
        const { imageId, localId } = await captureOffline();
        // As an earlier version kept it: nobody's.
        await new Promise<void>((resolve) => {
            const store = (app.IndexedDB._db as IDBDatabase)
                .transaction("local_images", "readwrite")
                .objectStore("local_images");
            const read = store.get(imageId);
            read.onsuccess = () => {
                const { owner: _owner, ...record } = read.result as Record<string, unknown>;
                store.put(record).onsuccess = () => resolve();
            };
        });
        subject = "bob";
        await app.images.retryPendingImages();
        expect(uploads).toEqual(["bob"]);
        expect(await app.IndexedDB.getLocalImage(imageId)).toMatchObject({
            uploaded: 0,
            url: DELIVERED,
        });
        const { readStoredEntity } = await import("../persistence/storage-seam.js");
        const entity = await readStoredEntity("sites", localId);
        expect(entity?.feature?.properties?.photo).toBe(`gl-img:${imageId}`);

        subject = "alice";
        await app.pushOutbox();
        expect(uploads).toEqual(["bob"]);
        expect(writes).toEqual([{ who: "alice", photo: DELIVERED }]);
    });
});

describe("« oublier cet appareil » compte les photos", () => {
    it("🛑 la saisie est partie, pas sa photo : refus, et la photo reste", async () => {
        const { imageId } = await captureOffline();
        photoStatus = 503;
        expect((await app.pushOutbox()).pushed).toBe(1);

        const report = await app.forgetDevice();
        expect(report).toMatchObject({ forgotten: false, unsent: 0, unsentImages: 1 });
        expect(await app.IndexedDB.getLocalImage(imageId)).not.toBeNull();

        photoStatus = 200;
        await app.pushOutbox();
        await app.pushOutbox();
        expect(await app.forgetDevice()).toMatchObject({ forgotten: true, unsentImages: 0 });
    });
});
