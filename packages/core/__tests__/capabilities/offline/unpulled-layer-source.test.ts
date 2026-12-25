/// <reference path="../../types/fake-indexeddb-auto.d.ts" />
/**
 * On a layer no pull ever concluded, the layer's own source speaks — completed by what the
 * device wrote.
 *
 * THE DEFECT: a modification or a deletion of an entity the source serves was stored under the
 * server identity its key names, and a record carrying one was read as the cache of a pull. The
 * store was then served in place of the layer's file: modify one entity, and it was the only one
 * left at the next load; delete it, and the layer was empty. Once sent or abandoned, the record
 * became `synced` and the layer stayed that way for good.
 *
 * Each case replays the whole chain a reload goes through: the device-first read, the source
 * when it answers `null`, then the restore of what the device holds. The source is a FROZEN
 * file: it never learns what was sent, which is where an entity goes missing.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const DB_NAME = "geoleaf-unpulled-layer-source";
const OGC = "https://backend.test/ogc";
const POINT = { type: "Point", coordinates: [55.45, -20.88] };

interface Feature {
    type?: string;
    id?: unknown;
    geometry?: unknown;
    properties?: Record<string, unknown>;
}
interface Collection {
    features: Feature[];
}
interface Db {
    _dbName: string;
    init(): Promise<void>;
    close(): void;
    getLayerFeatureCollection(layerId: string): Promise<Collection | null>;
    putLayerFeatures(records: readonly Record<string, unknown>[]): Promise<unknown>;
    listPendingEdits(): Promise<Array<{ entryId: string; localId: string; state: string }>>;
}

let IndexedDB: Db;
let applyEdit: (input: Record<string, unknown>) => Promise<{ localId: string }>;
let pushOutbox: () => Promise<unknown>;
let discardQuarantined: (id: string, localId: string) => Promise<{ ok: boolean }>;
let pullLayer: (layerId: string) => Promise<{ refused: unknown }>;
let restorePendingPois: (deps: { layers: unknown }) => Promise<unknown>;
let storage: { init(members: unknown): void };
let activeProfile = "profil";

const LAYER = {
    id: "sites",
    edition: { create: true, update: true, delete: true },
    offline: { enabled: true, maxFeatures: 1000, source: { url: OGC } },
    write: {
        enabled: true,
        endpoint: "https://backend.test/sites",
        dialect: "collection",
        geometryProperty: "geom",
        properties: ["title"],
    },
};

/** The layer's file: three entities, as it was published — it never changes. */
const sourceFile = (): Feature[] =>
    ["41", "42", "43"].map((id) => ({
        type: "Feature",
        geometry: { ...POINT },
        properties: { id, title: `Fichier ${id}`, kind: "borne" },
    }));

const idOf = (f: Feature): string => String(f.id ?? f.properties?.["id"]);

/** What the map holds after a reload, as `{ identity: title }`. */
async function reload(): Promise<Record<string, unknown>> {
    return Object.fromEntries((await reloadFeatures()).map((f) => [idOf(f), f.properties?.title]));
}

async function reloadFeatures(): Promise<Feature[]> {
    let held = (await IndexedDB.getLayerFeatureCollection("sites"))?.features ?? sourceFile();
    const layers = {
        hasLayer: () => true,
        getFeatureById: (_layer: string, id: unknown) =>
            held.find((f) => idOf(f) === String(id)) ?? null,
        mergeFeatures: (_layer: string, features: Feature[]) => {
            const next = new Map(held.map((f) => [idOf(f), f]));
            for (const f of features) next.set(idOf(f), f);
            held = [...next.values()];
        },
        removeFeature: (_layer: string, id: unknown) => {
            const before = held.length;
            held = held.filter((f) => idOf(f) !== String(id));
            return held.length < before;
        },
    };
    // Two passes, as at boot: the second must change nothing.
    await restorePendingPois({ layers });
    const once = structuredClone(held);
    await restorePendingPois({ layers });
    expect(held, "la restauration est idempotente").toEqual(once);
    return held;
}

const ALL = { "41": "Fichier 41", "42": "Fichier 42", "43": "Fichier 43" };

const modify = (title: string, localId = "42"): Promise<{ localId: string }> =>
    applyEdit({
        layerId: "sites",
        kind: "update",
        localId,
        feature: { type: "Feature", geometry: POINT, properties: { id: localId, title } },
    });
const remove = (localId = "42"): Promise<{ localId: string }> =>
    applyEdit({ layerId: "sites", kind: "delete", localId });
const create = (title: string): Promise<{ localId: string }> =>
    applyEdit({
        layerId: "sites",
        kind: "create",
        feature: { type: "Feature", geometry: POINT, properties: { title } },
    });

/** The write server's answer to everything the queue sends. */
function answer(status: number, body: unknown = []): void {
    vi.stubGlobal(
        "fetch",
        vi.fn(() =>
            Promise.resolve({
                ok: status < 400,
                status,
                headers: new Headers(),
                json: () => Promise.resolve(body),
            })
        )
    );
}

async function send(row: Record<string, unknown>): Promise<void> {
    answer(200, [row]);
    await pushOutbox();
    expect(await IndexedDB.listPendingEdits(), "prémisse : tout est parti").toEqual([]);
}

async function refuseThenDiscard(): Promise<void> {
    // 501: set aside at once, and not because the entity is gone from the server.
    answer(501);
    await pushOutbox();
    const [entry] = await IndexedDB.listPendingEdits();
    expect(entry?.state, "prémisse : la saisie est refusée").toBe("quarantined");
    if (entry) await discardQuarantined(entry.entryId, entry.localId);
}

beforeAll(async () => {
    await import("fake-indexeddb/auto");
    const load = async <T>(module: Promise<unknown>): Promise<T> => (await module) as T;
    ({ IndexedDB } = await load<{ IndexedDB: Db }>(
        import("../../../src/capabilities/offline/db/indexeddb.js")
    ));
    ({ StorageContract: storage } = await load<{ StorageContract: typeof storage }>(
        import("../../../src/kernel/shared/storage-contract.js")
    ));
    ({ applyEdit } = await load<{ applyEdit: typeof applyEdit }>(
        import("../../../src/capabilities/offline/write/local-edit-api.js")
    ));
    ({ pushOutbox } = await load<{ pushOutbox: typeof pushOutbox }>(
        import("../../../src/capabilities/offline/write/push-engine.js")
    ));
    ({ discardQuarantined } = await load<{ discardQuarantined: typeof discardQuarantined }>(
        import("../../../src/capabilities/offline/write/quarantine-api.js")
    ));
    ({ pullLayer } = await load<{ pullLayer: typeof pullLayer }>(
        import("../../../src/capabilities/offline/pull/layer-pull.js")
    ));
    ({ restorePendingPois } = await load<{ restorePendingPois: typeof restorePendingPois }>(
        import("../../../src/capabilities/offline/poi-restore/poi-restore.js")
    ));
});

beforeEach(async () => {
    activeProfile = "profil";
    vi.stubGlobal("GeoLeaf", {
        Config: {
            getActiveProfile: () => ({ layers: [LAYER] }),
            getActiveProfileId: () => activeProfile,
        },
    });
    IndexedDB.close();
    IndexedDB._dbName = DB_NAME;
    await IndexedDB.init();
    storage.init({
        get DB() {
            return IndexedDB;
        },
        isAvailable: () => true,
    });
});

afterEach(async () => {
    IndexedDB.close();
    vi.unstubAllGlobals();
    storage.init({
        get DB() {
            return null;
        },
        isAvailable: () => false,
    });
    await new Promise<void>((done) => {
        const req = indexedDB.deleteDatabase(DB_NAME);
        req.onsuccess = req.onerror = req.onblocked = () => done();
    });
});

describe("une couche qu'aucun rapatriement n'a conclue reste entière au rechargement", () => {
    it("TARGET — modifier : la couche entière, l'entité dans son état saisi", async () => {
        await modify("Corrigé");
        expect(await reload()).toEqual({ ...ALL, "42": "Corrigé" });
    });

    it("TARGET — supprimer : le reste de la couche, sans l'entité", async () => {
        await remove();
        expect(await reload()).toEqual({ "41": "Fichier 41", "43": "Fichier 43" });
    });

    it("TARGET — envoyer : la modification et la création restent sur la couche", async () => {
        await modify("Corrigé");
        await send({ id: "42" });
        await create("Relevé");
        await send({ id: "7" });
        expect(await reload()).toEqual({ ...ALL, "42": "Corrigé", "7": "Relevé" });
    });

    it("TARGET — envoyer une suppression : l'entité ne revient pas du fichier", async () => {
        await remove();
        await send({ id: "42" });
        expect(await reload()).toEqual({ "41": "Fichier 41", "43": "Fichier 43" });
    });

    it("TARGET — abandonner : l'entité revient à ce que la source en dit", async () => {
        await modify("Refusé");
        await refuseThenDiscard();
        expect(await reload()).toEqual(ALL);

        await remove();
        await refuseThenDiscard();
        expect(await reload()).toEqual(ALL);
    });
});

describe("ce que la source complétée ne doit pas perdre ni inventer", () => {
    it("une saisie partielle garde la géométrie et les attributs que la source porte", async () => {
        await applyEdit({
            layerId: "sites",
            kind: "update",
            localId: "42",
            feature: { type: "Feature", properties: { photo: "https://photos.test/1.jpg" } },
        });
        const drawn = (await reloadFeatures()).find((f) => idOf(f) === "42");
        expect(drawn?.geometry).toEqual(POINT);
        expect(drawn?.properties).toMatchObject({
            title: "Fichier 42",
            kind: "borne",
            photo: "https://photos.test/1.jpg",
        });
    });

    it("une entité envoyée ne porte plus le liseré « en attente »", async () => {
        await modify("Corrigé");
        await send({ id: "42" });
        const drawn = (await reloadFeatures()).find((f) => idOf(f) === "42");
        expect(drawn?.properties?.["_syncStatus"]).toBeUndefined();
    });

    it("abandonner une retouche garde ce que le serveur avait déjà accepté sur l'appareil", async () => {
        await create("Relevé");
        await send({ id: "7" });
        await modify("Refusé", "7");
        await refuseThenDiscard();
        // The source never held it: dropping the record would take the entity off the map.
        expect(Object.keys(await reload()).sort()).toEqual(["41", "42", "43", "7"]);
    });

    it("ce qu'un autre profil a envoyé ne se dessine pas sur la couche homonyme", async () => {
        await create("Relevé sous A");
        await send({ id: "7" });
        activeProfile = "autre";
        expect(await reload()).toEqual(ALL);
    });

    it("après un rapatriement complet, seul ce que la source a servi reste", async () => {
        await create("Relevé");
        await send({ id: "7" });
        await remove("41");
        await send({ id: "41" });
        const rows = [{ type: "Feature", id: 41, geometry: POINT, properties: { title: "Tiré" } }];
        answer(200, {
            type: "FeatureCollection",
            numberMatched: 1,
            numberReturned: 1,
            features: rows,
            links: [],
        });
        expect((await pullLayer("sites")).refused).toBeNull();
        expect(await reload()).toEqual({ "41": "Tiré" });
    });

    it("un hôte qui remplit le magasin sans `sourceKey` reste servi, sa retouche comprise", async () => {
        await IndexedDB.putLayerFeatures(
            ["1", "2"].map((id) => ({
                layerId: "sites",
                localId: `srv:${id}`,
                serverId: id,
                syncState: "synced",
                updatedAt: 1,
                version: null,
                feature: { type: "Feature", id, geometry: POINT, properties: { id, title: id } },
            }))
        );
        for (const id of ["1", "2"]) {
            await applyEdit({
                layerId: "sites",
                kind: "update",
                localId: id,
                feature: { type: "Feature", properties: { title: `${id} bis` } },
            });
        }
        expect(await reload()).toEqual({ "1": "1 bis", "2": "2 bis" });
        await send({ id: "1" });
        expect(await reload()).toEqual({ "1": "1 bis", "2": "2 bis" });
    });

    it("un hôte qui sert à son tour une entité envoyée d'ici en fait son cache", async () => {
        const servedAt = "2026-12-24T10:00:00Z";
        await modify("Corrigé");
        await send({ id: "42", updated_at: servedAt });
        // Under the very marker the send stored: "unchanged" would keep the device's mark.
        await IndexedDB.putLayerFeatures([
            {
                layerId: "sites",
                localId: "srv:42",
                serverId: "42",
                syncState: "synced",
                updatedAt: 1,
                version: { kind: "timestamp", value: servedAt },
                feature: {
                    type: "Feature",
                    id: "42",
                    geometry: POINT,
                    properties: { title: "Hôte" },
                },
            },
        ]);
        expect(await reload()).toEqual({ "42": "Hôte" });
    });
});
