/*!
 * @geoleaf/mcp — prepare_data steps on geometries: simplify, clip, track
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The steps that change geometries.
 *
 * - `simplify` — contours made lighter, neighbours kept joined: the shapes are cut into arcs, one
 *   per border (`topojson-server`), each arc is simplified once (Visvalingam, `topojson-simplify`)
 *   and handed back to both sides, so two towns that touched still touch. A vertex goes when the
 *   triangle it makes with its neighbours is smaller than `tolerance²` m², measured on the sphere;
 *   a ring smaller than that goes too.
 * - `clip` — the features of a box kept, the others dropped; a feature that crosses the edge is
 *   kept whole, since cutting it would open the borders `simplify` just kept closed.
 * - `track` — points ordered by a column and joined into one line per identifier: a cyclone's
 *   positions, a bus route's `shapes.txt`.
 *
 * Geometries are a third party's: their size is counted, their coordinates checked finite and in
 * range, before any work that grows with them.
 */

import type { Feature, FeatureCollection, Geometry, LineString, Position } from "geojson";
import { feature } from "topojson-client";
import { topology } from "topojson-server";
import {
    filter as filterRings,
    filterWeight,
    presimplify,
    simplify as dropVertices,
    sphericalRingArea,
    sphericalTriangleArea,
} from "topojson-simplify";
import type { GeometryCollection, Topology } from "topojson-specification";

import {
    type Cell,
    MAX_CELLS,
    PrepareError,
    type Row,
    type Table,
    column,
    numberOf,
} from "./data-table.js";
import type { Step, StepReport } from "./steps.js";

/** The mean radius of the Earth, in metres: turns a tolerance into the area the weights use. */
const EARTH_RADIUS = 6_371_008.8;

/** Decimals kept once simplified: 1e-6 degree is about 0.1 m, finer than any tolerance taken. */
const DECIMALS = 1e6;

/** The geometry types `simplify` works on; a point has nothing to simplify. */
const LINEAL = new Set(["LineString", "MultiLineString", "Polygon", "MultiPolygon"]);

/** Whether a value is a position: two or three finite numbers, a longitude and a latitude in range. */
function isPosition(value: unknown): value is Position {
    if (!Array.isArray(value) || value.length < 2 || value.length > 3) return false;
    const [lon, lat] = value as unknown[];
    return (
        typeof lon === "number" &&
        typeof lat === "number" &&
        Number.isFinite(lon) &&
        Number.isFinite(lat) &&
        Math.abs(lon) <= 180 &&
        Math.abs(lat) <= 90
    );
}

/**
 * Counts the positions of a geometry's coordinates, checking each, iteratively: a third party's
 * nesting never reaches the call stack.
 *
 * @returns The count, or -1 when a leaf is not a valid position.
 */
function positions(coordinates: unknown, budget: number): number {
    let count = 0;
    const stack: unknown[] = [coordinates];
    while (stack.length > 0) {
        const item = stack.pop();
        if (!Array.isArray(item)) return -1;
        if (typeof item[0] === "number") {
            if (!isPosition(item)) return -1;
            if (++count > budget) return count;
        } else {
            for (const child of item) stack.push(child);
        }
    }
    return count;
}

/**
 * The geometry of a row, checked: a known type, valid positions, and the running total of
 * vertices under {@link MAX_CELLS}.
 */
function checkedGeometry(row: Row, spent: { vertices: number }): Geometry {
    const g = row.geometry as { type?: unknown; coordinates?: unknown } | undefined;
    if (g === undefined || g === null) {
        throw new PrepareError("no-geometry", "a row has no geometry: this step needs features");
    }
    const n = positions(g.coordinates, MAX_CELLS - spent.vertices);
    if (n < 0) {
        throw new PrepareError(
            "bad-geometry",
            "a geometry holds a position that is not a longitude and a latitude in range"
        );
    }
    spent.vertices += n;
    if (spent.vertices > MAX_CELLS) {
        throw new PrepareError("too-many-vertices", `more than ${MAX_CELLS} vertices`);
    }
    return g as Geometry;
}

/**
 * The spherical area of a ring, as topojson's filter calls it: with the ring, then whether it is
 * a hole — an argument its typings leave out.
 */
function ringArea(ring: Array<[number, number]>, ...rest: unknown[]): number {
    return sphericalRingArea(ring, rest[0] === true);
}

/** Rounds every position of a geometry to {@link DECIMALS}. */
function rounded(coordinates: unknown): unknown {
    if (!Array.isArray(coordinates)) return coordinates;
    if (typeof coordinates[0] === "number") {
        return (coordinates as number[]).map((c) => Math.round(c * DECIMALS) / DECIMALS);
    }
    return coordinates.map(rounded);
}

/**
 * Simplifies lines and polygons, keeping neighbours joined.
 *
 * @param table - Features: lines or polygons.
 * @param step - `tolerance`, in metres: a vertex whose triangle with its neighbours is smaller
 *   than `tolerance²` m² goes, and so does a ring smaller than that.
 * @returns The features simplified, and how many vertices there were and are, and how many
 *   features vanished (a ring smaller than the tolerance).
 * @throws {PrepareError} `no-geometry`, `bad-geometry`, `too-many-vertices`; `bad-step` when a
 *   geometry is a point or of another type.
 * @example
 * simplify(communes, { op: "simplify", tolerance: 50 }); // a department's towns, ~10× lighter
 */
export function simplify(
    table: Table,
    step: Extract<Step, { op: "simplify" }>
): { table: Table; report: StepReport } {
    const spent = { vertices: 0 };
    const features: Feature[] = table.rows.map((row, i) => {
        const geometry = checkedGeometry(row, spent);
        if (!LINEAL.has(geometry.type)) {
            throw new PrepareError("bad-step", "simplify takes lines and polygons, not points");
        }
        return { type: "Feature", id: i, properties: null, geometry };
    });
    const minWeight = (step.tolerance / EARTH_RADIUS) ** 2;
    const collection: FeatureCollection = { type: "FeatureCollection", features };
    // topojson-server types its output with properties that may be null, topojson-simplify wants
    // `{}`: the same object, typed by two packages. The features carry no properties at all.
    const topo = topology({ rows: collection }) as Topology<{ rows: GeometryCollection }>;
    const simplified = dropVertices(presimplify(topo, sphericalTriangleArea), minWeight);
    const kept = filterRings(simplified, filterWeight(simplified, minWeight, ringArea));
    const rowsObject = kept.objects["rows"];
    if (rowsObject === undefined) throw new PrepareError("bad-geometry", "no geometry to simplify");
    const out: FeatureCollection | Feature = feature(kept, rowsObject);
    // The filter takes a vanished geometry OUT of the collection, and an emptied collection
    // becomes a null geometry: a feature finds its row by the id it was given, never by its rank.
    const simplifiedFeatures = out.type === "FeatureCollection" ? out.features : [];
    const rows: Row[] = [];
    let after = 0;
    simplifiedFeatures.forEach((f) => {
        const source = typeof f.id === "number" ? table.rows[f.id] : undefined;
        if (f.geometry === null || source === undefined) return;
        const geometry = {
            ...f.geometry,
            coordinates: rounded((f.geometry as LineString).coordinates),
        };
        after += positions((geometry as LineString).coordinates, MAX_CELLS);
        rows.push({ cells: source.cells, geometry });
    });
    return {
        table: { columns: table.columns, rows },
        report: {
            verticesBefore: spent.vertices,
            verticesAfter: after,
            vanished: table.rows.length - rows.length,
        },
    };
}

/** The bounding box of a geometry's positions: west, south, east, north. */
function boxOf(coordinates: unknown): [number, number, number, number] {
    const box: [number, number, number, number] = [Infinity, Infinity, -Infinity, -Infinity];
    const stack: unknown[] = [coordinates];
    while (stack.length > 0) {
        const item = stack.pop() as unknown[];
        if (typeof item[0] === "number") {
            const [x, y] = item as number[];
            box[0] = Math.min(box[0], x ?? Infinity);
            box[1] = Math.min(box[1], y ?? Infinity);
            box[2] = Math.max(box[2], x ?? -Infinity);
            box[3] = Math.max(box[3], y ?? -Infinity);
        } else for (const child of item) stack.push(child);
    }
    return box;
}

/**
 * Keeps the features that meet a box; one that crosses its edge is kept whole.
 *
 * @param table - Features.
 * @param step - `bbox`: west, south, east, north, in degrees.
 * @returns The features kept, and how many were dropped.
 * @throws {PrepareError} `bad-step` when west > east or south > north; the geometry refusals of
 *   {@link simplify}.
 * @example
 * clip(table, { op: "clip", bbox: [55.2, -21.4, 55.9, -20.8] }); // Réunion
 */
export function clip(
    table: Table,
    step: Extract<Step, { op: "clip" }>
): { table: Table; report: StepReport } {
    const [west, south, east, north] = step.bbox;
    if (west > east || south > north) {
        throw new PrepareError(
            "bad-step",
            "a clip box is west, south, east, north, west ≤ east and south ≤ north"
        );
    }
    const spent = { vertices: 0 };
    const rows = table.rows.filter((row) => {
        const [w, s, e, n] = boxOf(
            (checkedGeometry(row, spent) as { coordinates?: unknown }).coordinates
        );
        return w <= east && e >= west && s <= north && n >= south;
    });
    return {
        table: { columns: table.columns, rows },
        report: { kept: rows.length, dropped: table.rows.length - rows.length },
    };
}

/** Orders cells: as numbers when both read as numbers, as text otherwise (ISO dates sort so). */
function compareCells(a: Cell | undefined, b: Cell | undefined): number {
    const x = numberOf(a ?? null);
    const y = numberOf(b ?? null);
    if (x !== null && y !== null) return x - y;
    const s = String(a ?? "");
    const t = String(b ?? "");
    return s < t ? -1 : s > t ? 1 : 0;
}

/**
 * Joins points into lines: one per value of `by`, its points ordered by `order`. A line keeps the
 * columns of its first point; a group of one point makes no line.
 *
 * @param table - Point features (after `points`).
 * @param step - `by`, the identifier; `order`, a date or a sequence number.
 * @returns The lines, and how many groups were dropped for having a single point.
 * @throws {PrepareError} `unknown-column`; `bad-step` when a geometry is not a point; the
 *   geometry refusals of {@link simplify}.
 * @example
 * // IBTrACS: SID, ISO_TIME → one line per cyclone
 * track(points, { op: "track", by: "SID", order: "ISO_TIME" });
 */
export function track(
    table: Table,
    step: Extract<Step, { op: "track" }>
): { table: Table; report: StepReport } {
    column(table, step.by);
    column(table, step.order);
    const spent = { vertices: 0 };
    const groups = new Map<string, Row[]>();
    for (const row of table.rows) {
        if (checkedGeometry(row, spent).type !== "Point") {
            throw new PrepareError("bad-step", "track joins points: add a points step first");
        }
        const key = String(row.cells.get(step.by) ?? "").trim();
        if (key === "") continue;
        const group = groups.get(key);
        if (group === undefined) groups.set(key, [row]);
        else group.push(row);
    }
    const rows: Row[] = [];
    let single = 0;
    for (const group of groups.values()) {
        if (group.length < 2) {
            single++;
            continue;
        }
        const sorted = [...group].sort((a, b) =>
            compareCells(a.cells.get(step.order), b.cells.get(step.order))
        );
        const coordinates = sorted.map(
            (r) => (r.geometry as { coordinates: Position }).coordinates
        );
        rows.push({
            cells: sorted[0]?.cells ?? new Map(),
            geometry: { type: "LineString", coordinates },
        });
    }
    return {
        table: { columns: table.columns, rows },
        report: { lines: rows.length, singlePoint: single },
    };
}

/**
 * Rings in degrees from the first vertex of the outer one. A building spans a few 1e-5 degree:
 * products of whole longitudes and latitudes lose it in their last digits, and the centroid drawn
 * from them falls hundreds of metres away.
 */
function fromFirstVertex(rings: readonly (readonly Position[])[]): Position[][] {
    const [ox = 0, oy = 0] = rings[0]?.[0] ?? [];
    return rings.map((ring) => ring.map(([x = 0, y = 0]) => [x - ox, y - oy]));
}

/**
 * A ring's planar centroid and area, in degrees: enough to place a point, not to measure. The ring
 * is given by {@link fromFirstVertex}.
 */
function ringCentre(ring: readonly Position[]): { x: number; y: number; area: number } {
    let area = 0;
    let x = 0;
    let y = 0;
    for (let i = 0; i + 1 < ring.length; i++) {
        const [ax = 0, ay = 0] = ring[i] ?? [];
        const [bx = 0, by = 0] = ring[i + 1] ?? [];
        const cross = ax * by - bx * ay;
        area += cross;
        x += (ax + bx) * cross;
        y += (ay + by) * cross;
    }
    if (area === 0) return { x: 0, y: 0, area: 0 };
    return { x: x / (3 * area), y: y / (3 * area), area: Math.abs(area / 2) };
}

/** The finest decimals a point is written with, where six would put it outside: about 0.1 mm. */
const FINEST = 1e9;

/** Where the rings of a polygon cross the horizontal line at `y`, sorted west to east. */
function crossings(rings: readonly (readonly Position[])[], y: number): number[] {
    const found: number[] = [];
    for (const ring of rings) {
        for (let i = 0; i + 1 < ring.length; i++) {
            const [ax = 0, ay = 0] = ring[i] ?? [];
            const [bx = 0, by = 0] = ring[i + 1] ?? [];
            if (ay > y !== by > y) found.push(ax + ((y - ay) / (by - ay)) * (bx - ax));
        }
    }
    return found.sort((a, b) => a - b);
}

/**
 * The stretches of a polygon at the latitude `y`, west and east ends: between an odd and an even
 * crossing the line is inside it. A stretch too narrow to name a point in is none: where a hole
 * meets the outline, the two edges are apart by the last digit of a longitude.
 */
function stretches(rings: readonly (readonly Position[])[], y: number): [number, number][] {
    const xs = crossings(rings, y);
    const found: [number, number][] = [];
    for (let i = 0; i + 1 < xs.length; i += 2) {
        const west = xs[i] ?? 0;
        const east = xs[i + 1] ?? 0;
        if (east - west > 1 / FINEST) found.push([west, east]);
    }
    return found;
}

/** How many latitudes are tried for a polygon that has no stretch at its centroid's. */
const LATITUDES_TRIED = 16;

/** The latitudes a point is looked for at: the centroid's, then some spread over the outline. */
function* latitudes(outline: readonly Position[], centre: number): Generator<number> {
    yield centre;
    const [, south, , north] = boxOf(outline);
    for (let i = 0; i < LATITUDES_TRIED; i++) {
        yield south + ((north - south) * (i + 0.5)) / LATITUDES_TRIED;
    }
}

/**
 * The place of a point on a latitude: the centroid's own when it lies in one of the stretches,
 * else the middle of the widest. `null` when there is none.
 */
function onLatitude(
    open: readonly (readonly [number, number])[],
    centre: number | null
): number | null {
    let widest: readonly [number, number] | undefined;
    for (const [west, east] of open) {
        if (centre !== null && centre > west && centre < east) return centre;
        if (widest === undefined || east - west > widest[1] - widest[0]) widest = [west, east];
    }
    return widest === undefined ? null : (widest[0] + widest[1]) / 2;
}

/**
 * A point inside a polygon: its outer ring's centroid when that lies inside, else the middle of
 * the widest stretch of the polygon at the centroid's latitude — or, when it has none there (a
 * hole across it, an outline that crosses itself), at another latitude. A polygon without an
 * inside gives its first vertex.
 */
function insidePolygon(rings: readonly (readonly Position[])[]): Position {
    const local = fromFirstVertex(rings);
    const outline = local[0] ?? [];
    const centre = ringCentre(outline);
    const [ox = 0, oy = 0] = rings[0]?.[0] ?? [];
    for (const y of latitudes(outline, centre.y)) {
        const x = onLatitude(stretches(local, y), y === centre.y ? centre.x : null);
        if (x !== null) return shortestInside(local, [ox, oy], [x, y]);
    }
    return [ox, oy];
}

/**
 * A point found inside a polygon, written with as few decimals as keep it inside: six, or nine
 * where the polygon is thinner than what six can name.
 */
function shortestInside(
    local: readonly (readonly Position[])[],
    [ox, oy]: readonly [number, number],
    [x, y]: readonly [number, number]
): Position {
    for (const scale of [DECIMALS, FINEST]) {
        const lon = Math.round((ox + x) * scale) / scale;
        const lat = Math.round((oy + y) * scale) / scale;
        const at = lon - ox;
        if (stretches(local, lat - oy).some(([west, east]) => at > west && at < east)) {
            return [lon, lat];
        }
    }
    return [ox + x, oy + y];
}

/** The longest of several lines, by its vertices. */
function longest(lines: readonly (readonly Position[])[]): readonly Position[] {
    let found: readonly Position[] = [];
    for (const line of lines) if (line.length > found.length) found = line;
    return found;
}

/** The point that stands for a geometry, or `null` when it has none. */
function pointOf(geometry: Geometry): Position | null {
    switch (geometry.type) {
        case "Point":
            return geometry.coordinates;
        case "MultiPoint":
            return geometry.coordinates[0] ?? null;
        case "LineString":
        case "MultiLineString": {
            const line =
                geometry.type === "LineString"
                    ? geometry.coordinates
                    : longest(geometry.coordinates);
            return line[Math.floor((line.length - 1) / 2)] ?? null;
        }
        case "Polygon":
            return geometry.coordinates.length > 0 ? insidePolygon(geometry.coordinates) : null;
        case "MultiPolygon": {
            let largest: Position[][] | undefined;
            let area = -1;
            for (const polygon of geometry.coordinates) {
                const a = ringCentre(fromFirstVertex(polygon)[0] ?? []).area;
                if (a > area) {
                    area = a;
                    largest = polygon;
                }
            }
            return largest === undefined ? null : insidePolygon(largest);
        }
        default:
            return null;
    }
}

/**
 * Turns each feature into one point inside it: a surface gives its centroid — moved to the middle
 * of the surface's widest stretch at that latitude when the centroid falls outside it, holes
 * counted as outside — or that of its largest part; a line, the middle vertex of its longest part;
 * a point stays. The step that draws campsites or buildings, published as surfaces, as markers.
 *
 * The centroid is computed on the degrees as on a plane: good to place a marker, not to measure.
 *
 * @param table - Features.
 * @returns The table, every geometry a point, and how many rows were dropped for having no
 *   geometry a point can stand for (none, a geometry collection, an empty one). Refused, by a
 *   {@link PrepareError}: the geometry refusals of {@link simplify}.
 */
export function centroid(table: Table): { table: Table; report: StepReport } {
    const spent = { vertices: 0 };
    const rows: Row[] = [];
    for (const row of table.rows) {
        if (row.geometry === undefined || row.geometry === null) continue;
        const point = pointOf(checkedGeometry(row, spent));
        if (point === null) continue;
        const [lon = 0, lat = 0] = point;
        rows.push({ cells: row.cells, geometry: { type: "Point", coordinates: [lon, lat] } });
    }
    return {
        table: { columns: table.columns, rows },
        report: { dropped: table.rows.length - rows.length },
    };
}
