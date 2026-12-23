import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { geojson } from "flatgeobuf";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { type Cell, PrepareError, type Row, type Table, readGeoJson } from "../data/data-table.js";
import { clip, simplify, track } from "../data/steps-geometry.js";
import { flatGeobufColumns, writeFlatGeobuf } from "../data/write-fgb.js";
import { addLayerTo } from "../tools/add-layer.js";
import { prepareData } from "../tools/prepare-data.js";
import { fakeFetcher, tempRoot } from "./helpers.js";

/** The prepare error a call throws, so that its code can be read. */
function thrown(call: () => unknown): PrepareError {
    try {
        call();
    } catch (err) {
        if (err instanceof PrepareError) return err;
        throw err;
    }
    throw new Error("expected a PrepareError");
}

type Ring = number[][];

/**
 * A wiggly border from (lon, 0) to (lon, 0.01): `n` vertices, each a metre or so off the line —
 * the noise a simplification must remove, the same for both towns that share it.
 */
function border(lon: number, n: number): Ring {
    return Array.from({ length: n }, (_, i) => [
        lon + (i % 2 === 0 ? 0.00001 : -0.00001) * (i === 0 || i === n - 1 ? 0 : 1),
        (0.01 * i) / (n - 1),
    ]);
}

/** Two towns side by side, sharing {@link border}; each ring closed, counter-clockwise. */
function twoTowns(): string {
    const b = border(0.01, 400);
    const down = [...b].reverse();
    const west: Ring = [[0, 0], ...b, [0, 0.01], [0, 0]];
    const eastRing: Ring = [...down, [0.02, 0], [0.02, 0.01], down[0] ?? [0.01, 0.01]];
    const f = (name: string, ring: Ring) => ({
        type: "Feature",
        properties: { name },
        geometry: { type: "Polygon", coordinates: [ring] },
    });
    return JSON.stringify({
        type: "FeatureCollection",
        features: [f("west", west), f("east", eastRing)],
    });
}

/**
 * Two towns whose border leaves the west town's southern edge almost straight on: alone, the west
 * town would drop the junction as a vertex of a near-straight line, while the east town keeps it
 * as a corner — a gap. Shared, the junction ends an arc and stays on both sides.
 */
function slantedTowns(): string {
    const n = 300;
    const b: Ring = Array.from({ length: n }, (_, i) => {
        const t = i / (n - 1);
        const wiggle = i === 0 || i === n - 1 ? 0 : (i % 3) * 0.000001;
        return [0.01 + 0.02 * t, 0.00004 * t + wiggle];
    });
    const down = [...b].reverse();
    const west: Ring = [[0, 0], ...b, [0.03, 0.01], [0, 0.01], [0, 0]];
    const east: Ring = [...down, [0.01, -0.01], [0.03, -0.01], down[0] ?? [0.03, 0.00004]];
    const f = (name: string, ring: Ring) => ({
        type: "Feature",
        properties: { name },
        geometry: { type: "Polygon", coordinates: [ring] },
    });
    return JSON.stringify({
        type: "FeatureCollection",
        features: [f("west", west), f("east", east)],
    });
}

/** The vertices of a feature's outer ring, as text. */
function ringOf(row: Row | undefined): Set<string> {
    const ring = (row?.geometry as { coordinates: Ring[] }).coordinates[0] ?? [];
    return new Set(ring.map((p) => p.join(",")));
}

/** The vertices of a feature's outer ring that lie on the shared border, as text, sorted. */
function onBorder(row: Row | undefined): string[] {
    const ring = (row?.geometry as { coordinates: Ring[] }).coordinates[0] ?? [];
    return ring
        .filter(([x]) => Math.abs((x ?? 0) - 0.01) < 0.0001)
        .map((p) => p.join(","))
        .filter((v, i, all) => all.indexOf(v) === i)
        .sort();
}

describe("simplify", () => {
    it("lightens the shared border once, so that two neighbours still meet", () => {
        const { table, report } = simplify(readGeoJson(twoTowns()), {
            op: "simplify",
            tolerance: 50,
        });
        expect(Number(report["verticesAfter"])).toBeLessThan(Number(report["verticesBefore"]) / 10);
        expect(report["vanished"]).toBe(0);
        const [west, east] = table.rows;
        // The same vertices on both sides of the border: no gap, no overlap.
        expect(onBorder(west).length).toBeGreaterThanOrEqual(2);
        expect(onBorder(west)).toEqual(onBorder(east));
        // The columns travel with their feature.
        expect(table.rows.map((r) => r.cells.get("name"))).toEqual(["west", "east"]);
    });

    it("keeps the junction of two neighbours where one alone would drop it", () => {
        const { table } = simplify(readGeoJson(slantedTowns()), { op: "simplify", tolerance: 60 });
        const west = ringOf(table.rows[0]);
        const east = ringOf(table.rows[1]);
        // Every vertex of the east town but its own two southern corners lies on the west town.
        const shared = [...east].filter((v) => v !== "0.01,-0.01" && v !== "0.03,-0.01");
        expect(shared).toContain("0.01,0");
        for (const v of shared) expect(west.has(v), v).toBe(true);
    });

    it("drops a ring smaller than the tolerance, and says so", () => {
        const speck = {
            type: "Feature",
            properties: { name: "speck" },
            geometry: {
                type: "Polygon",
                coordinates: [
                    [
                        [1, 1],
                        [1.000001, 1],
                        [1.000001, 1.000001],
                        [1, 1],
                    ],
                ],
            },
        };
        const towns = JSON.parse(twoTowns()) as { features: unknown[] };
        towns.features.push(speck);
        const { table, report } = simplify(readGeoJson(JSON.stringify(towns)), {
            op: "simplify",
            tolerance: 20,
        });
        expect(report["vanished"]).toBe(1);
        expect(table.rows.map((r) => r.cells.get("name"))).toEqual(["west", "east"]);
    });

    it("keeps each feature's columns with its own geometry when one before it vanishes", () => {
        const speck = {
            type: "Feature",
            properties: { name: "speck" },
            geometry: {
                type: "Polygon",
                coordinates: [
                    [
                        [1, 1],
                        [1.000001, 1],
                        [1.000001, 1.000001],
                        [1, 1],
                    ],
                ],
            },
        };
        const towns = JSON.parse(twoTowns()) as { features: unknown[] };
        towns.features.unshift(speck);
        const { table, report } = simplify(readGeoJson(JSON.stringify(towns)), {
            op: "simplify",
            tolerance: 20,
        });
        expect(report["vanished"]).toBe(1);
        // The west town reaches longitude 0, the east one 0.02: each name on its own contour.
        const west = (row: Row | undefined) =>
            Math.min(...[...ringOf(row)].map((v) => Number(v.split(",")[0])));
        expect(table.rows.map((r) => r.cells.get("name"))).toEqual(["west", "east"]);
        expect(west(table.rows[0])).toBe(0);
        expect(west(table.rows[1])).toBeGreaterThan(0.009);
    });

    it("answers an empty table when every feature vanishes", () => {
        const speck = JSON.stringify({
            type: "FeatureCollection",
            features: [
                {
                    type: "Feature",
                    properties: { name: "speck" },
                    geometry: {
                        type: "Polygon",
                        coordinates: [
                            [
                                [1, 1],
                                [1.000001, 1],
                                [1.000001, 1.000001],
                                [1, 1],
                            ],
                        ],
                    },
                },
            ],
        });
        const { table, report } = simplify(readGeoJson(speck), { op: "simplify", tolerance: 20 });
        expect(table.rows).toEqual([]);
        expect(report["vanished"]).toBe(1);
    });

    it("refuses points, and a position out of range", () => {
        const pts = readGeoJson(
            '{"type":"FeatureCollection","features":[{"type":"Feature","properties":{},"geometry":{"type":"Point","coordinates":[1,2]}}]}'
        );
        expect(thrown(() => simplify(pts, { op: "simplify", tolerance: 10 })).code).toBe(
            "bad-step"
        );
        const bad = readGeoJson(
            '{"type":"FeatureCollection","features":[{"type":"Feature","properties":{},"geometry":{"type":"LineString","coordinates":[[1,2],[1,200]]}}]}'
        );
        expect(thrown(() => simplify(bad, { op: "simplify", tolerance: 10 })).code).toBe(
            "bad-geometry"
        );
    });
});

/** Point features from `[id, order, lon, lat]` rows. */
function pointsOf(rows: Array<[string, string, number, number]>): Table {
    return {
        columns: ["id", "t"],
        rows: rows.map(([id, t, lon, lat]) => ({
            cells: new Map([
                ["id", id],
                ["t", t],
            ]),
            geometry: { type: "Point", coordinates: [lon, lat] },
        })),
    };
}

describe("track", () => {
    it("joins each storm's points in time order, and drops a storm of one point", () => {
        const { table, report } = track(
            pointsOf([
                ["A", "2024-01-10 06:00:00", 2, 2],
                ["A", "2024-01-10 00:00:00", 1, 1],
                ["B", "2024-02-01 00:00:00", 9, 9],
                ["A", "2024-01-10 12:00:00", 3, 3],
            ]),
            { op: "track", by: "id", order: "t" }
        );
        expect(report).toEqual({ lines: 1, singlePoint: 1 });
        expect(table.rows[0]?.geometry).toEqual({
            type: "LineString",
            coordinates: [
                [1, 1],
                [2, 2],
                [3, 3],
            ],
        });
    });

    it("orders a sequence number as a number: 10 comes after 9", () => {
        const { table } = track(
            pointsOf([
                ["s", "10", 10, 0],
                ["s", "9", 9, 0],
                ["s", "1", 1, 0],
            ]),
            { op: "track", by: "id", order: "t" }
        );
        const line = table.rows[0]?.geometry as { coordinates: number[][] };
        expect(line.coordinates.map((c) => c[0])).toEqual([1, 9, 10]);
    });

    it("refuses lines: track joins points", () => {
        const lines = readGeoJson(
            '{"type":"FeatureCollection","features":[{"type":"Feature","properties":{"id":"a","t":"1"},"geometry":{"type":"LineString","coordinates":[[1,2],[1,3]]}}]}'
        );
        expect(thrown(() => track(lines, { op: "track", by: "id", order: "t" })).code).toBe(
            "bad-step"
        );
    });
});

describe("clip", () => {
    it("keeps what meets the box, whole, and drops the rest", () => {
        const { table, report } = clip(readGeoJson(twoTowns()), {
            op: "clip",
            bbox: [0.015, 0, 0.03, 0.01],
        });
        expect(report).toEqual({ kept: 1, dropped: 1 });
        // The east town crosses nothing but is kept with all its vertices.
        expect(table.rows[0]?.cells.get("name")).toBe("east");
    });

    it("refuses a box upside down", () => {
        expect(
            thrown(() => clip(readGeoJson(twoTowns()), { op: "clip", bbox: [1, 0, 0, 1] })).code
        ).toBe("bad-step");
    });
});

describe("FlatGeobuf", () => {
    it("types a column from all its values, a null in the first row included", async () => {
        const table: Table = {
            columns: ["name", "pop"],
            rows: [
                {
                    cells: new Map<string, Cell>([
                        ["name", "a"],
                        ["pop", null],
                    ]),
                    geometry: { type: "Point", coordinates: [1, 2] },
                },
                {
                    cells: new Map<string, Cell>([
                        ["name", "b"],
                        ["pop", 1200],
                    ]),
                    geometry: { type: "Point", coordinates: [3, 4] },
                },
            ] as Row[],
        };
        const bytes = writeFlatGeobuf(table);
        const read: Array<{ properties: Record<string, unknown>; geometry: unknown }> = [];
        for await (const f of geojson.deserialize(bytes) as AsyncGenerator<never>) read.push(f);
        expect(read.map((f) => f.properties)).toEqual([{ name: "a" }, { name: "b", pop: 1200 }]);
        expect(read[1]?.geometry).toEqual({ type: "Point", coordinates: [3, 4] });
        await expect(flatGeobufColumns(bytes)).resolves.toEqual(["name", "pop"]);
        await expect(flatGeobufColumns(new Uint8Array([1, 2, 3]))).resolves.toBeNull();
    });
});

describe("prepare_data to FlatGeobuf, then add_layer", () => {
    let root: string;
    let cleanup: () => Promise<void>;
    beforeEach(async () => {
        ({ root, cleanup } = await tempRoot());
    });
    afterEach(() => cleanup());

    it("simplifies contours into a .fgb that a layer embeds, its fields listed", async () => {
        const url = "https://data.test/communes.geojson";
        const out = await prepareData(
            root,
            { url, steps: [{ op: "simplify", tolerance: 50 }], output: "communes.fgb" },
            fakeFetcher({ [url]: { body: twoTowns() } })
        );
        expect(out, JSON.stringify(out)).toMatchObject({ ok: true, data: { rows: 2 } });
        const bytes = await readFile(join(root, "_prepared", "communes.fgb"));
        expect(bytes.byteLength).toBeLessThan(twoTowns().length / 5);
        const added = await addLayerTo(root, {
            profile: "reunion",
            layer: "communes",
            label: "Communes",
            licence: "Licence Ouverte 2.0",
            attribution: "IGN",
            source: { kind: "prepared", file: "communes.fgb" },
        });
        expect(added, JSON.stringify(added)).toMatchObject({
            ok: true,
            data: { embedded: true, dataFields: expect.arrayContaining(["name"]) },
        });
        const config = JSON.parse(
            await readFile(
                join(root, "reunion", "layers", "communes", "communes_config.json"),
                "utf8"
            )
        );
        expect(config).toMatchObject({
            plugin: "flatgeobuf",
            data: { url: "layers/communes/data/communes.fgb" },
        });
    });

    it("refuses a .csv as a layer", async () => {
        const out = await addLayerTo(root, {
            profile: "reunion",
            layer: "t",
            label: "T",
            licence: "x",
            attribution: "x",
            source: { kind: "prepared", file: "table.csv" },
        });
        expect(out).toMatchObject({ ok: false, code: "not-geojson" });
    });
});
