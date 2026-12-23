/// <reference path="../../types/fake-indexeddb-auto.d.ts" />
/**
 * A store that holds only unsent captures does not stand for its layer.
 *
 * THE DEFECT: with the local read enabled on a layer no pull ever reached — a layer bound to no
 * server is the plain case — the first capture filled the layer's store. The store being no
 * longer empty, the device-first read served it: one entity, in place of the file the layer
 * displays. Everything else the layer showed left the map at the next load.
 *
 * What the read owes: `null` — "never pulled" — so the loader takes the layer's own source, and
 * the restore of pending edits puts the captures back on it. The same store after a complete
 * pull IS the layer: a pull that returned nothing, then a capture, reads as that capture alone.
 *
 * A store holding the cache of a pull stays served whatever the last run concluded: a failed
 * pull in the field must not send the layer back to a display file that may be months old.
 *
 * Each case marked TARGET was seen red on the defect; the others are guards, green before and
 * after, whose bite was seen by mutating the fix.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const DB_NAME = "geoleaf-unsent-work-only-store";
const OGC = "https://backend.test/ogc";

interface Collection {
    features: Array<{ id?: unknown; properties?: Record<string, unknown> }>;
}

interface Db {
    _dbName: string;
    init(): Promise<void>;
    close(): void;
    getLayerFeatureCollection(layerId: string): Promise<Collection | null>;
    putLayerFeatures(records: readonly Record<string, unknown>[]): Promise<unknown>;
}

interface PullReport {
    refused: unknown;
    written: number;
}

let IndexedDB: Db;
let applyEdit: (input: Record<string, unknown>) => Promise<{ localId: string }>;
let pullLayer: (layerId: string) => Promise<PullReport>;
let restorePendingPois: (deps: { layers: unknown }) => Promise<{ merged: number }>;
let storage: { init(members: unknown): void };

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

function capture(title: string): Promise<{ localId: string }> {
    return applyEdit({
        layerId: "sites",
        kind: "create",
        feature: {
            type: "Feature",
            geometry: { type: "Point", coordinates: [55.45, -20.88] },
            properties: { title },
        },
    });
}

/** Serves one page of an OGC API Features collection: exactly `features`. */
function serve(features: unknown[]): void {
    vi.stubGlobal(
        "fetch",
        vi.fn(() =>
            Promise.resolve({
                ok: true,
                status: 200,
                json: () =>
                    Promise.resolve({
                        type: "FeatureCollection",
                        numberMatched: features.length,
                        numberReturned: features.length,
                        features,
                        links: [],
                    }),
            })
        )
    );
}

/** A record a pull wrote: the cache of the layer's source. */
function seedCache(): Promise<unknown> {
    return IndexedDB.putLayerFeatures([
        {
            layerId: "sites",
            localId: "srv:1",
            serverId: "1",
            syncState: "synced",
            updatedAt: 1,
            version: null,
            feature: {
                type: "Feature",
                id: "1",
                geometry: { type: "Point", coordinates: [55.4, -20.9] },
                properties: { id: "1", title: "Entité tirée" },
            },
        },
    ]);
}

const titles = (collection: Collection | null): unknown[] =>
    (collection?.features ?? []).map((f) => f.properties?.["title"]);

beforeAll(async () => {
    await import("fake-indexeddb/auto");
    ({ IndexedDB } =
        (await import("../../../src/capabilities/offline/db/indexeddb.js")) as unknown as {
            IndexedDB: Db;
        });
    ({ StorageContract: storage } =
        (await import("../../../src/kernel/shared/storage-contract.js")) as unknown as {
            StorageContract: typeof storage;
        });
    ({ applyEdit } =
        (await import("../../../src/capabilities/offline/write/local-edit-api.js")) as unknown as {
            applyEdit: typeof applyEdit;
        });
    ({ pullLayer } =
        (await import("../../../src/capabilities/offline/pull/layer-pull.js")) as unknown as {
            pullLayer: typeof pullLayer;
        });
    ({ restorePendingPois } =
        (await import("../../../src/capabilities/offline/poi-restore/poi-restore.js")) as unknown as {
            restorePendingPois: typeof restorePendingPois;
        });
});

beforeEach(async () => {
    vi.stubGlobal("GeoLeaf", {
        Config: {
            getActiveProfile: () => ({ layers: [LAYER] }),
            getActiveProfileId: () => "profil",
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

describe("un magasin qui ne porte que des saisies non envoyées", () => {
    it("TARGET — sans rapatriement conclu, la couche se lit comme jamais rapatriée", async () => {
        await capture("Saisie de terrain");

        expect(await IndexedDB.getLayerFeatureCollection("sites")).toBeNull();
    });

    it("la saisie n'est pas perdue : la restauration la remet sur la couche", async () => {
        await capture("Saisie de terrain");
        const layers = { hasLayer: () => true, mergeFeatures: vi.fn(), removeFeature: vi.fn() };

        const result = await restorePendingPois({ layers });

        expect(result.merged).toBe(1);
        const merged = layers.mergeFeatures.mock.calls[0]?.[1] as Collection["features"];
        expect(merged.map((f) => f.properties?.["title"])).toEqual(["Saisie de terrain"]);
    });

    it("après un rapatriement complet et vide, le magasin EST la couche", async () => {
        serve([]);
        const report = await pullLayer("sites");
        expect(report.refused, "prémisse : le rapatriement a conclu").toBeNull();
        await capture("Saisie de terrain");

        expect(titles(await IndexedDB.getLayerFeatureCollection("sites"))).toEqual([
            "Saisie de terrain",
        ]);
    });
});

describe("un magasin qui porte le cache d'un rapatriement", () => {
    it("reste servi sans rapatriement conclu, saisie comprise", async () => {
        await seedCache();
        await capture("Saisie de terrain");

        const read = await IndexedDB.getLayerFeatureCollection("sites");

        expect(titles(read).sort()).toEqual(["Entité tirée", "Saisie de terrain"]);
    });
});
