/// <reference path="../../types/fake-indexeddb-auto.d.ts" />
/**
 * A join table follows its layer's offline regime: kept by the pull with the same snapshot as
 * the features, read from the device first by a layer read from the offline store.
 *
 * 🛑 THE DEFECT: on a cold reload off the network, the join asked the network for its table, got
 * nothing, and every joined field of a layer otherwise fully available offline went to `null` —
 * the outlines drawn, the values gone, the style by classes all grey.
 *
 * The real IndexedDB engine runs on `fake-indexeddb`: a cold reload is the database closed and
 * opened again, and the join's chunk imported afresh, so nothing survives but what the device
 * holds. `fetch` is routed by URL — the OGC source of the pull, the join table.
 */

import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";

import type { JoinDeclaration, JoinReport } from "../../../src/contracts/join.contract.js";

const DB_NAME = "geoleaf-join-offline-table";
const OGC = "https://backend.test/ogc";
const TABLE = "https://example.test/rates.csv";
const ONLINE_CSV = "GEO,VAL\n01001,12.5\n01002,3\n";

let IndexedDB: any;
let StorageContract: any;
let pullLayer: any;
let provideLayerDataEnricher: any;
let keepLayerDataOffline: any;
let entry: typeof import("../../../src/capabilities/join/join-engine-entry.js");

let layer: Record<string, unknown>;
const reports: JoinReport[] = [];
const onReport = (e: Event) => reports.push((e as CustomEvent<JoinReport>).detail);

const decl = (limits?: JoinDeclaration["table"]["limits"]): JoinDeclaration => ({
    table: { url: TABLE, format: "csv", ...(limits && { limits }) },
    on: { feature: "code", table: "GEO" },
    fields: { rate: { column: "VAL", type: "number" } },
});

function feature(code: string) {
    return {
        type: "Feature",
        id: code,
        geometry: { type: "Point", coordinates: [5, 45] },
        properties: { code, updated_at: "2026-12-01T08:00:00Z" },
    };
}

const collection = () => ({
    type: "FeatureCollection",
    features: [feature("01001"), feature("01002")],
});
const rates = (data: { features: unknown[] }) =>
    data.features.map((f) => (f as { properties: Record<string, unknown> }).properties["rate"]);

/** The network as it is: the OGC page for the pull, `csv` for the join table. */
function online(csv = ONLINE_CSV) {
    const fetchMock = vi.fn(async (input: unknown) => {
        if (String(input).startsWith(TABLE)) return new Response(csv);
        const features = collection().features;
        return {
            ok: true,
            status: 200,
            json: async () => ({
                type: "FeatureCollection",
                numberMatched: features.length,
                numberReturned: features.length,
                features,
                links: [],
            }),
        };
    });
    vi.stubGlobal("fetch", fetchMock);
    return fetchMock;
}

/** No network at all. */
function offline() {
    const fetchMock = vi.fn(async () => {
        throw new TypeError("Failed to fetch");
    });
    vi.stubGlobal("fetch", fetchMock);
    return fetchMock;
}

async function openDevice() {
    IndexedDB._dbName = DB_NAME;
    await IndexedDB.init();
    StorageContract.init({
        get DB() {
            return IndexedDB;
        },
        isAvailable: () => true,
    });
}

/** The join wired into the kernel slot, as its installer does — without the capability registry. */
function wireJoin() {
    provideLayerDataEnricher({
        enrich: (data: never, def: never, id: string, reason: never) =>
            entry.enrichWithJoin(data, def, id, reason),
        keep: (def: Record<string, unknown>, id: string) => entry.keepJoinTableOffline(def, id),
    });
}

/** Every module the cases drive, imported from the current module graph. */
async function loadModules() {
    ({ IndexedDB } = await import("../../../src/capabilities/offline/db/indexeddb.js"));
    ({ StorageContract, provideLayerDataEnricher, keepLayerDataOffline } =
        await import("../../../src/kernel/shared/index.js"));
    ({ pullLayer } = await import("../../../src/capabilities/offline/pull/layer-pull.js"));
    entry = await import("../../../src/capabilities/join/join-engine-entry.js");
}

/**
 * A cold reload: the database closed and opened again, every module imported afresh — nothing
 * survives in memory, only what the (fake) device holds.
 */
async function coldReload() {
    IndexedDB.close();
    vi.resetModules();
    await loadModules();
    wireJoin();
    await openDevice();
}

beforeAll(async () => {
    await import("fake-indexeddb/auto");
    await loadModules();
});

beforeEach(async () => {
    layer = {
        id: "communes",
        join: decl(),
        offline: { enabled: true, maxFeatures: 1000, source: { url: OGC } },
    };
    vi.stubGlobal("GeoLeaf", { Config: { getActiveProfile: () => ({ layers: [layer] }) } });
    wireJoin();
    IndexedDB.close();
    await openDevice();
    reports.length = 0;
    document.addEventListener("geoleaf:join:report", onReport);
});

afterEach(async () => {
    document.removeEventListener("geoleaf:join:report", onReport);
    provideLayerDataEnricher(null);
    IndexedDB.close();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    StorageContract.init({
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

describe("la table suit le régime hors ligne de sa couche", () => {
    test("🛑 un rechargement à froid hors ligne garde les champs joints du premier chargement", async () => {
        online();
        const first = collection();
        await entry.enrichWithJoin(first, layer, "communes", "load");
        const report = await pullLayer("communes");
        expect(report.refused).toBeNull();

        await coldReload();
        const net = offline();
        const stored = await IndexedDB.getLayerFeatureCollection("communes");
        await entry.enrichWithJoin(stored, layer, "communes", "load");

        expect(rates(stored)).toEqual(rates(first));
        expect(rates(stored)).toEqual([12.5, 3]);
        expect(net, "the kept table answers, the network is not asked").not.toHaveBeenCalled();
        expect(reports.at(-1)?.status).toBe("complete");
    });

    test("la couche lue depuis son magasin lit la table rangée avant le réseau : même instantané", async () => {
        online();
        await pullLayer("communes");
        await coldReload();
        // The server's table changed since the pull; the features shown are the pull's.
        const net = online("GEO,VAL\n01001,99\n01002,99\n");

        const data = collection();
        await entry.enrichWithJoin(data, layer, "communes", "load");

        expect(rates(data)).toEqual([12.5, 3]);
        expect(net).not.toHaveBeenCalled();
    });

    test("une couche qui n'est pas lue depuis son magasin ignore la table rangée", async () => {
        online();
        await pullLayer("communes");
        await coldReload();
        online("GEO,VAL\n01001,7\n01002,8\n");

        const data = collection();
        await entry.enrichWithJoin(data, { join: decl() }, "communes", "load");

        expect(rates(data)).toEqual([7, 8]);
    });

    test("une couche jamais rapatriée lit sa table sur le réseau, comme ses entités", async () => {
        const net = online();
        const data = collection();
        await entry.enrichWithJoin(data, layer, "communes", "load");

        expect(rates(data)).toEqual([12.5, 3]);
        expect(net).toHaveBeenCalledTimes(1);
    });

    test("un rapatriement qui échoue ne range pas de table", async () => {
        offline();
        const report = await pullLayer("communes");
        expect(report.refused).toBe("sourceUnreachable");

        expect(await IndexedDB.getPreference(`offline.joinTable:${TABLE}`, null)).toBeNull();
    });

    test("la relecture qui suit un rapatriement joint la table qu'il vient de ranger", async () => {
        online();
        const data = collection();
        await entry.enrichWithJoin(data, layer, "communes", "load");
        online("GEO,VAL\n01001,1\n01002,2\n");
        await pullLayer("communes");

        const reread = collection();
        await entry.enrichWithJoin(reread, layer, "communes", "reread");

        expect(rates(reread), "the table held in memory was dropped by the pull").toEqual([1, 2]);
    });
});

describe("une table rangée n'est pas crue sur parole", () => {
    async function keep(text: unknown) {
        await IndexedDB.setPreference(`offline.joinTable:${TABLE}`, { text, keptAt: 0 });
    }

    test("au-delà du plafond de lignes, elle est refusée comme une table du réseau", async () => {
        layer.join = decl({ maxRows: 2 });
        await keep("GEO,VAL\n01001,1\n01002,2\n01003,3\n");
        offline();

        const data = collection();
        await entry.enrichWithJoin(data, layer, "communes", "load");

        expect(reports.at(-1)).toMatchObject({ status: "table-unavailable", cause: "limit" });
        expect(rates(data)).toEqual([null, null]);
    });

    test("au-delà du plafond d'octets, elle est refusée", async () => {
        layer.join = decl({ maxBytes: 16 });
        await keep("GEO,VAL\n01001,12.5\n01002,3\n");
        offline();

        await entry.enrichWithJoin(collection(), layer, "communes", "load");

        expect(reports.at(-1)).toMatchObject({ status: "table-unavailable", cause: "limit" });
    });

    test("une cellule trop longue est refusée", async () => {
        layer.join = decl({ maxCellLength: 4 });
        await keep("GEO,VAL\n01001,12.5\n");
        offline();

        await entry.enrichWithJoin(collection(), layer, "communes", "load");

        expect(reports.at(-1)).toMatchObject({ status: "table-unavailable", cause: "limit" });
    });

    test("un enregistrement qui n'est pas du texte n'est pas une table : le réseau répond", async () => {
        await keep({ rows: [{ GEO: "01001", VAL: 666 }] });
        online();

        const data = collection();
        await entry.enrichWithJoin(data, layer, "communes", "load");

        expect(rates(data)).toEqual([12.5, 3]);
    });
});

describe("ce que le rapatriement range", () => {
    test("une table à qui manque une colonne déclarée n'écrase pas celle qui joignait", async () => {
        online();
        await pullLayer("communes");
        online("GEO,AUTRE\n01001,1\n");
        const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

        expect(await entry.keepJoinTableOffline(layer, "communes")).toBe(false);

        const kept = (await IndexedDB.getPreference(`offline.joinTable:${TABLE}`, null)) as {
            text: string;
        };
        expect(kept.text).toBe(ONLINE_CSV);
        warn.mockRestore();
    });

    test("une couche sans jointure ne range rien", async () => {
        expect(await entry.keepJoinTableOffline({ id: "x" }, "x")).toBe(false);
    });

    test("l'emplacement vide, ou un enrichisseur qui lève, ne change pas le verdict du rapatriement", async () => {
        provideLayerDataEnricher(null);
        expect(await keepLayerDataOffline(layer, "communes")).toBe(false);

        provideLayerDataEnricher({
            enrich: async () => {},
            keep: async () => {
                throw new Error("boom");
            },
        });
        expect(await keepLayerDataOffline(layer, "communes")).toBe(false);
    });
});

describe("la table de correspondance suit la table", () => {
    const RECODE = "https://example.test/recode.csv";

    /** The table of the new vintage, the features of the old one, and the table between them. */
    function onlineWithRecode(recode: () => Response) {
        const fetchMock = online("GEO,VAL\nB1,12.5\nB2,3\n");
        const base = fetchMock.getMockImplementation()!;
        fetchMock.mockImplementation(async (input: unknown) =>
            String(input).startsWith(RECODE) ? recode() : base(input)
        );
        return fetchMock;
    }

    beforeEach(() => {
        layer.join = {
            ...decl(),
            recode: { table: { url: RECODE, format: "csv" }, from: "OLD", to: "NEW" },
        };
    });

    test("🛑 rangée au rapatriement, relue à froid hors ligne : les clés restent recodées", async () => {
        onlineWithRecode(() => new Response("OLD,NEW\n01001,B1\n01002,B2\n"));
        await pullLayer("communes");

        await coldReload();
        const net = offline();
        const stored = await IndexedDB.getLayerFeatureCollection("communes");
        await entry.enrichWithJoin(stored, layer, "communes", "load");

        expect(rates(stored)).toEqual([12.5, 3]);
        expect(net, "both kept tables answer, the network is not asked").not.toHaveBeenCalled();
        expect(reports.at(-1)).toMatchObject({
            status: "complete",
            recode: { status: "applied", recoded: 2 },
        });
    });

    test("une table de correspondance illisible au rapatriement n'empêche pas de ranger la table", async () => {
        onlineWithRecode(() => new Response("", { status: 503 }));
        expect(await keepLayerDataOffline(layer, "communes")).toBe(true);

        await coldReload();
        offline();
        const data = collection();
        await entry.enrichWithJoin(data, layer, "communes", "load");

        expect(rates(data)).toEqual([null, null]);
        expect(reports.at(-1)).toMatchObject({
            status: "empty",
            recode: { status: "unavailable", cause: "network" },
        });
    });
});
