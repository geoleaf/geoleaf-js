/**
 * The index of a profile's objects, written at build time and read by the search of the page.
 *
 * Two programs state the same facts — the build in Node, the core in the browser — so what they
 * must agree on is compared here rather than described twice: where an object is, what a searched
 * field says, and the format. The rest is what the build leaves out, and that it says so.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { geometryBounds, representativePoint } from "../../src/utils/geo/geometry-bounds.js";

type Row = [string[], string | null, number, number, number[]?];
interface Built {
    index: { version: number; layers: Record<string, { label: string; rows: Row[] }> } | null;
    skipped: string[];
}
type Resolve = (rel: string) => string;
type ReadFgb = (bytes: Uint8Array) => { features: unknown[] } | null;

const require_ = createRequire(import.meta.url);
const { buildSearchIndex, writeSearchIndex, loadFgbReader } = require_(
    "../../../../scripts/lib/search-index.cjs"
) as {
    buildSearchIndex: (bundle: unknown, resolve: Resolve, readFgb: ReadFgb) => Built;
    writeSearchIndex: (
        dir: string,
        bundle: unknown,
        resolve: Resolve,
        readFgb: ReadFgb
    ) => { file: string | null; objects: number; skipped: string[] };
    loadFgbReader: (
        dir: string,
        deserialize: (bytes: Uint8Array) => AsyncIterable<unknown>
    ) => Promise<ReadFgb>;
};

const noFgb: ReadFgb = () => null;
let dir: string;
const inProfile: Resolve = (rel) => path.join(dir, rel);

beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "gl-search-index-"));
});
afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true });
});

/** Writes a layer's data file and returns its configuration. */
function layer(id: string, features: unknown[], more: Record<string, unknown> = {}): unknown {
    const file = path.join(dir, "layers", id, "data", `${id}.json`);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify({ type: "FeatureCollection", features }), "utf-8");
    return {
        id,
        label: `Label ${id}`,
        data: { directory: "data", file: `${id}.json` },
        searchable: { fields: ["name"] },
        ...more,
    };
}

const named = (name: string, geometry: unknown, more: Record<string, unknown> = {}): unknown => ({
    type: "Feature",
    properties: { name, ...more },
    geometry,
});
const point = { type: "Point", coordinates: [5.5, 45.25] };

/** A bundle whose single theme shows the given layers. */
function bundleOf(configs: Record<string, unknown>, hidden: string[] = []): unknown {
    return {
        layerConfigs: configs,
        themes: {
            themes: [
                {
                    id: "t",
                    layers: Object.keys(configs).map((id) => ({
                        id,
                        visible: !hidden.includes(id),
                    })),
                },
            ],
        },
    };
}

describe("where an object is — the build and the core agree", () => {
    const GEOMETRIES = {
        point,
        multipoint: {
            type: "MultiPoint",
            coordinates: [
                [1, 2],
                [3, 6],
            ],
        },
        line: {
            type: "LineString",
            coordinates: [
                [0, 0],
                [1, 5],
                [2, 0],
                [9, 9],
            ],
        },
        multiline: {
            type: "MultiLineString",
            coordinates: [
                [
                    [0, 0],
                    [1, 1],
                    [2, 4],
                ],
                [
                    [7, 7],
                    [8, 8],
                ],
            ],
        },
        polygon: {
            type: "Polygon",
            coordinates: [
                [
                    [0, 0],
                    [4, 0],
                    [4, 2],
                    [0, 0],
                ],
            ],
        },
        collection: {
            type: "GeometryCollection",
            geometries: [
                point,
                {
                    type: "LineString",
                    coordinates: [
                        [0, 0],
                        [2, 2],
                    ],
                },
            ],
        },
    };

    for (const [kind, geometry] of Object.entries(GEOMETRIES)) {
        it(`a ${kind}`, () => {
            const built = buildSearchIndex(
                bundleOf({ a: layer("a", [named("x", geometry)]) }),
                inProfile,
                noFgb
            );
            const [, , lng, lat, box] = built.index?.layers["a"]?.rows[0] ?? [];
            expect({ lng, lat }).toEqual(representativePoint(geometry));
            const bounds = geometryBounds(geometry);
            expect(box).toEqual(
                kind === "point" || !bounds
                    ? undefined
                    : [bounds.west, bounds.south, bounds.east, bounds.north]
            );
        });
    }
});

describe("what a row says", () => {
    it("every searched field that has a value, then the id as the page writes it", () => {
        const features = [
            named("Rennes", point, { id: 12, town: "" }),
            { type: "Feature", id: "f", properties: { town: "Brest" }, geometry: point },
        ];
        const config = layer("a", features, {
            searchable: { fields: ["properties.name", "town"] },
        });
        const { index } = buildSearchIndex(bundleOf({ a: config }), inProfile, noFgb);
        expect(index).toEqual({
            version: 1,
            layers: {
                a: {
                    label: "Label a",
                    rows: [
                        [["Rennes"], "12", 5.5, 45.25],
                        [["Brest"], "f", 5.5, 45.25],
                    ],
                },
            },
        });
    });

    it("has none for an object without a name nor an id, or without a position", () => {
        const features = [named("", point), named("Nulle part", null)];
        const built = buildSearchIndex(bundleOf({ a: layer("a", features) }), inProfile, noFgb);
        expect(built).toEqual({ index: null, skipped: [] });
    });
});

describe("what is left out", () => {
    it("a layer not searched, one that opts out, and one no theme shows", () => {
        const some = [named("x", point)];
        const bundle = bundleOf(
            {
                silent: layer("silent", some, { searchable: undefined }),
                out: layer("out", some, { searchable: { fields: ["name"], otherMaps: false } }),
                unseen: layer("unseen", some),
                kept: layer("kept", some),
            },
            ["unseen"]
        );
        const { index, skipped } = buildSearchIndex(bundle, inProfile, noFgb);
        expect(Object.keys(index?.layers ?? {})).toEqual(["kept"]);
        expect(skipped).toEqual([]);
    });

    it("and NAMES the searched layers it cannot read: an address, a mapping, a missing file", () => {
        const searchable = { fields: ["name"] };
        const bundle = bundleOf({
            remote: { searchable, data: { url: "https://example.org/a.json" } },
            relative: { searchable, data: { url: "//example.org/a.json" } },
            mapped: layer("mapped", [named("x", point)], {
                data: { directory: "data", file: "mapped.json", mapping: "m" },
            }),
            missing: { searchable, data: { file: "none.json" } },
            tiles: { searchable },
        });
        const { index, skipped } = buildSearchIndex(bundle, inProfile, noFgb);
        expect(index).toBeNull();
        expect(skipped).toEqual(["remote", "relative", "mapped", "missing", "tiles"]);
    });
});

describe("the file", () => {
    it("is written, then removed once nothing is searched any more", () => {
        const file = path.join(dir, "search-index.json");
        const config = layer("a", [named("x", point)]);
        expect(writeSearchIndex(dir, bundleOf({ a: config }), inProfile, noFgb)).toEqual({
            file: "search-index.json",
            objects: 1,
            skipped: [],
        });
        expect(fs.existsSync(file)).toBe(true);
        expect(writeSearchIndex(dir, bundleOf({}), inProfile, noFgb).file).toBeNull();
        expect(fs.existsSync(file)).toBe(false);
    });

    it("carries the objects of a binary layer, read ahead and found by content", async () => {
        const file = path.join(dir, "layers", "b", "data", "b.fgb");
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, "binary");
        const readFgb = await loadFgbReader(dir, async function* () {
            yield await Promise.resolve(named("Lac", point));
        });
        const config = { searchable: { fields: ["name"] }, data: { file: "b.fgb" } };
        const { index } = buildSearchIndex(bundleOf({ b: config }), inProfile, readFgb);
        expect(index?.layers["b"]?.rows).toEqual([[["Lac"], null, 5.5, 45.25]]);
        expect(readFgb(new Uint8Array([1]))).toBeNull();
    });
});
