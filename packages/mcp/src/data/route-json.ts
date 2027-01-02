/*!
 * @geoleaf/mcp — the answer of a Valhalla routing engine, read as a table
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Valhalla answers a trip of several stops in one document: its locations, then one leg between
 * each stop and the next, whose line is an encoded polyline of six decimals. Read here as one line
 * feature per leg, so that a trip of nine days costs one request.
 *
 * A leg has no name of its own. A location may carry one, which the engine hands back: the leg
 * takes that of the stop it reaches, or its rank. That name is what a `join` step ties a text to.
 * Lengths and times are given in kilometres and minutes, rounded to what a card shows.
 *
 * Nothing in the document says how many decimals its lines were encoded with. Five read as six
 * gives plausible places ten times too close to the origin, so every line is held to the box its
 * own summary states.
 */

import {
    MAX_CELLS,
    PrepareError,
    bounded,
    cellOf,
    type Cell,
    type Row,
    type Table,
} from "./data-table.js";

/** The decimals of an encoded polyline, as the engine writes them by default. */
const SCALE = 1e6;

/** Degrees a line may leave the box its summary states: the rounding of the box, no more. */
const BOX_SLACK = 0.001;

const KM_PER_MILE = 1.609344;

const COLUMNS: readonly string[] = ["name", "from", "leg", "km", "minutes"];

function isRecord(value: unknown): value is Record<string, unknown> {
    return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** A leg, its line and its summary checked to be what they are read as. */
interface Leg {
    readonly shape: string;
    readonly summary: Record<string, unknown>;
}

/** The legs of a trip, or `null` when one of them has no encoded line. */
function legsOf(trip: Record<string, unknown>): Leg[] | null {
    const legs = trip["legs"];
    if (!Array.isArray(legs) || legs.length === 0) return null;
    const out: Leg[] = [];
    for (const leg of legs) {
        if (!isRecord(leg) || typeof leg["shape"] !== "string") return null;
        out.push({ shape: leg["shape"], summary: isRecord(leg["summary"]) ? leg["summary"] : {} });
    }
    return out;
}

const refused = (): PrepareError =>
    new PrepareError(
        "bad-route",
        "the lines of this route could not be read: ask the engine for its default shape (an encoded polyline of six decimals)"
    );

/** The signed number a polyline folds into an even or an odd one. */
function signed(value: number): number {
    return value % 2 === 1 ? -(value + 1) / 2 : value / 2;
}

/** The positions of an encoded polyline, `[longitude, latitude]`. */
function decoded(shape: string): Array<[number, number]> {
    const out: Array<[number, number]> = [];
    let lat = 0;
    let lon = 0;
    let isLatitude = true;
    let value = 0;
    let factor = 1;
    for (let i = 0; i < shape.length; i++) {
        const chunk = shape.charCodeAt(i) - 63;
        // Multiplied, not shifted: a crafted run of continuations would wrap a 32-bit integer.
        if (chunk < 0 || chunk > 63 || factor > 2 ** 35) throw refused();
        value += (chunk % 32) * factor;
        factor *= 32;
        if (chunk >= 32) continue;
        const delta = signed(value);
        if (isLatitude) {
            lat += delta;
        } else {
            lon += delta;
            out.push([lon / SCALE, lat / SCALE]);
        }
        isLatitude = !isLatitude;
        value = 0;
        factor = 1;
    }
    if (!isLatitude || factor !== 1 || out.length < 2) throw refused();
    return out;
}

/** Refuses a line that leaves the box its summary states, or a summary that states none. */
function heldToBox(line: ReadonlyArray<[number, number]>, summary: Record<string, unknown>): void {
    const edge = (key: string): number => {
        const value = summary[key];
        return typeof value === "number" ? value : Number.NaN;
    };
    const [west, south] = [edge("min_lon") - BOX_SLACK, edge("min_lat") - BOX_SLACK];
    const [east, north] = [edge("max_lon") + BOX_SLACK, edge("max_lat") + BOX_SLACK];
    const isInside = line.every(
        ([lon, lat]) => lon >= west && lon <= east && lat >= south && lat <= north
    );
    if (!isInside) throw refused();
}

/** A number of a summary, scaled and rounded; empty when it holds none. */
function measure(value: unknown, scale: number, decimals: number): number | null {
    if (typeof value !== "number" || !Number.isFinite(value)) return null;
    return Number((value * scale).toFixed(decimals));
}

/** The names of the stops, in order: a leg ends at a break, a place only passed by makes none. */
function stopNames(trip: Record<string, unknown>): Cell[] {
    const places = Array.isArray(trip["locations"]) ? trip["locations"].filter(isRecord) : [];
    return places
        .filter(
            ({ type }) => type == null || (typeof type === "string" && type.startsWith("break"))
        )
        .map((place) => cellOf(place["name"]));
}

/**
 * Reads a trip as a table of line features, one per leg.
 *
 * @param doc - A parsed document.
 * @returns One row per leg: `name` (that of the stop reached, or the rank of the leg), `from`,
 *   `leg`, `km`, `minutes`, and its line; `null` for a document that is no trip of Valhalla
 *   (`trip.legs`, each with an encoded `shape`).
 * @throws {PrepareError} `bad-route` for a line that does not decode, or leaves the box its summary
 *   states; `too-many-rows` and `too-many-cells` past the ceilings of a table.
 */
export function readRoute(doc: unknown): Table | null {
    const trip = isRecord(doc) ? doc["trip"] : undefined;
    if (!isRecord(trip)) return null;
    const legs = legsOf(trip);
    if (legs === null) return null;
    bounded(legs.length);
    // Two characters at least make a position.
    if (legs.reduce((n, leg) => n + leg.shape.length, 0) > 2 * MAX_CELLS) {
        throw new PrepareError("too-many-cells", "the lines of this route hold too many positions");
    }
    const names = stopNames(trip);
    const toKm = trip["units"] === "miles" ? KM_PER_MILE : 1;
    const rows = legs.map(({ shape, summary }, i): Row => {
        const coordinates = decoded(shape);
        heldToBox(coordinates, summary);
        return {
            cells: new Map<string, Cell>([
                ["name", names[i + 1] ?? String(i + 1)],
                ["from", names[i] ?? null],
                ["leg", i + 1],
                ["km", measure(summary["length"], toKm, 1)],
                ["minutes", measure(summary["time"], 1 / 60, 0)],
            ]),
            geometry: { type: "LineString", coordinates },
        };
    });
    return { columns: COLUMNS, rows };
}
