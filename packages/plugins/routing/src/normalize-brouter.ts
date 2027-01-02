/*!
 * @geoleaf-plugins/routing — BRouter response normaliser
 *
 * Turns a BRouter GeoJSON track into a `RouteResult`. Pure: no network, no globals.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import { metresBetween } from "@geoleaf/host-runtime";
import { BROUTER_ATTRIBUTION } from "./providers/http.js";
import type { RouteLeg, RouteResult, RouteStep, Waypoint } from "./model.js";
import { objectEntries, objectOr } from "./engine-answer.js";
import { encodePolyline } from "./polyline.js";
import { metresAlong } from "./stop-gap.js";

/**
 * ## What this engine answers, and what is rebuilt here
 *
 * One line, whatever the number of stops: no legs. Its turns are `[vertex, command, exit,
 * distance, angle]`, without a street name nor a sentence, and without a departure nor an
 * arrival. A list of times gives when each vertex is reached.
 *
 * So a leg is the part of the line between the vertices nearest to its two stops, and a
 * manoeuvre takes its position, its distance and its time from the line. Nothing is written that
 * the engine did not measure: a street keeps the empty name of an unnamed way.
 */

/** A position, `[longitude, latitude]`. */
type Position = readonly [number, number];

/**
 * BRouter command → OSRM `[maneuver, modifier?]`, by the rank of the command.
 *
 * Commands 12 (off route) and 16 (straight line between two points) are no manoeuvre, and are
 * empty on purpose. ⚠️ The fixtures exercise 2, 4, 5, 6 and 15; the rest comes from the engine's
 * source.
 */
const COMMANDS: readonly (readonly [string?, string?])[] = [
    [],
    ["continue", "straight"],
    ["turn", "left"],
    ["turn", "slight left"],
    ["turn", "sharp left"],
    ["turn", "right"],
    ["turn", "slight right"],
    ["turn", "sharp right"],
    ["fork", "left"],
    ["fork", "right"],
    ["continue", "uturn"],
    ["continue", "uturn"],
    [],
    ["roundabout"],
    ["roundabout"],
    ["continue", "uturn"],
    [],
    ["off ramp", "left"],
    ["off ramp", "right"],
];

/** Minimal shape this normaliser reads. */
interface BrouterResponse {
    features?:
        | ({
              geometry?: { coordinates?: unknown } | null;
              properties?: {
                  "track-length"?: unknown;
                  "total-time"?: unknown;
                  voicehints?: unknown;
                  times?: unknown;
              } | null;
          } | null)[]
        | null;
}

/** One vertex of the line, and how far and how late it is. */
interface Vertex {
    /** Its rank on the line, which is how a turn names it. */
    readonly rank: number;
    readonly at: Position;
    /** METRES from the start. */
    readonly metres: number;
    /** SECONDS from the start. */
    readonly seconds: number;
}

/** A way to place the stops up to one of them, and what it costs. */
interface Placement {
    /** Sum of the distances between the stops and their vertices, in METRES. */
    readonly cost: number;
    readonly vertex: Vertex;
    /** The placement of the stop before, `null` on the first one. */
    readonly before: Placement | null;
}

/**
 * Normalises a BRouter response.
 *
 * @param raw The parsed response body.
 * @param stops The stops as asked: the answer does not say where the line reaches them.
 * @returns The route, or `null` when the response carries none that can be read whole.
 */
export function normalizeBrouter(raw: unknown, stops: readonly Waypoint[]): RouteResult | null {
    const feature = objectEntries(objectOr(raw as BrouterResponse | null).features)[0];
    const line = readLine(objectOr(feature?.geometry).coordinates);
    const { voicehints, times, ...totals } = objectOr(feature?.properties);
    const distance = readNumber(totals["track-length"]);
    const duration = readNumber(totals["total-time"]);
    if (!line || distance === null || duration === null || stops.length < 2) return null;

    const track = measure(line, { distance, duration }, times);
    const [start, ...others] = placeStops(track, stops);
    if (!start) return null;
    const turns = readTurns(track, voicehints);
    let from = start;
    const legs = others.map((to) => {
        const leg = toLeg(turns, from, to);
        from = to;
        return leg;
    });

    return {
        distance,
        duration,
        legs,
        geometry: encodePolyline(line, 5),
        waypoints: [start, ...others].map(({ at }) => ({ coordinates: at })),
        provider: "brouter",
        attribution: BROUTER_ATTRIBUTION,
    };
}

/**
 * Reads the line, whose positions carry an altitude.
 *
 * @param coordinates The raw list.
 * @returns The line, or `null` when a position is unreadable.
 */
function readLine(coordinates: unknown): Position[] | null {
    if (!Array.isArray(coordinates) || coordinates.length < 2) return null;
    const line: Position[] = [];
    for (const position of coordinates) {
        const parts: unknown[] = Array.isArray(position) ? position : [];
        const [lon, lat] = parts;
        if (typeof lon !== "number" || typeof lat !== "number") return null;
        if (!Number.isFinite(lon) || !Number.isFinite(lat)) return null;
        line.push([lon, lat]);
    }
    return line;
}

/**
 * Reads a measure, which the engine writes as a text.
 *
 * @param value The raw value.
 * @returns The number, or `null` when there is none.
 */
function readNumber(value: unknown): number | null {
    if (typeof value !== "number" && (typeof value !== "string" || value.trim() === ""))
        return null;
    const read = Number(value);
    return Number.isFinite(read) && read >= 0 ? read : null;
}

/**
 * Measures the line, so that its end agrees with the totals the engine announced.
 *
 * @param line The line.
 * @param total Announced length, in METRES, and time, in SECONDS.
 * @param times When each vertex is reached, as answered.
 * @returns The vertices, in order.
 */
function measure(
    line: readonly Position[],
    total: { readonly distance: number; readonly duration: number },
    times: unknown
): Vertex[] {
    const along = metresAlong(line);
    // Without a usable time per vertex, the time follows the distance.
    const clock = growingNumbers(times, line.length) ?? along;
    const toMetres = total.distance / (along.at(-1) || 1);
    const toSeconds = total.duration / (clock.at(-1) || 1);
    return line.map((at, rank) => ({
        rank,
        at,
        metres: (along[rank] ?? 0) * toMetres,
        seconds: (clock[rank] ?? 0) * toSeconds,
    }));
}

/**
 * Reads a list of numbers that never go down.
 *
 * @param list The raw list.
 * @param count How many it must hold.
 * @returns The list, or `null` when it is anything else.
 */
function growingNumbers(list: unknown, count: number): number[] | null {
    if (!Array.isArray(list) || list.length !== count) return null;
    const kept: number[] = [];
    const values: unknown[] = list;
    for (const value of values) {
        if (typeof value !== "number" || !(value >= (kept.at(-1) ?? 0))) return null;
        kept.push(value);
    }
    return kept;
}

/**
 * Finds the vertex where the line reaches each stop.
 *
 * ⚠️ All the middle stops are placed together, for the smallest sum of distances with the stops
 * in order. Placed one by one, a stop visited on the way back could take the passage of the way
 * out, before the stop that precedes it.
 *
 * @param track The measured line.
 * @param stops The stops as asked.
 * @returns One vertex per stop, in order: the first and the last are the line's ends.
 */
function placeStops(track: readonly Vertex[], stops: readonly Waypoint[]): Vertex[] {
    const start = track[0];
    const end = track.at(-1);
    if (!start || !end) return [];

    // For each vertex, the best placement of the stops seen so far that goes no further than it.
    const first: Placement = { cost: 0, vertex: start, before: null };
    let upTo = track.map((vertex) => ({ vertex, best: first }));
    for (const stop of stops.slice(1, -1)) {
        let best: Placement | null = null;
        upTo = upTo.map(({ vertex, best: before }) => {
            const cost = before.cost + metresBetween(vertex.at, stop.coordinates);
            // Strictly smaller, so that of two equal passages the first one is kept.
            if (best === null || cost < best.cost) best = { cost, vertex, before };
            return { vertex, best };
        });
    }

    const placed = [end];
    let placement = upTo.at(-1)?.best ?? null;
    while (placement) {
        placed.unshift(placement.vertex);
        placement = placement.before;
    }
    return placed;
}

/** A manoeuvre, and where the line makes it. */
interface Turn {
    readonly vertex: Vertex;
    readonly maneuver: string;
    readonly modifier?: string;
}

/**
 * Reads the turns of the whole line.
 *
 * @param track The measured line.
 * @param hints The raw list, absent when the line has no turn.
 * @returns The manoeuvres, in travel order.
 */
function readTurns(track: readonly Vertex[], hints: unknown): Turn[] {
    const turns: Turn[] = [];
    for (const hint of Array.isArray(hints) ? hints : []) {
        if (!Array.isArray(hint)) continue;
        const [rank, command] = hint as unknown[];
        if (typeof rank !== "number" || typeof command !== "number") continue;
        const vertex = track[rank];
        const [maneuver, modifier] = COMMANDS[command] ?? [];
        if (maneuver && vertex) turns.push({ vertex, maneuver, ...(modifier ? { modifier } : {}) });
    }
    return turns.sort((a, b) => a.vertex.rank - b.vertex.rank);
}

/**
 * One leg.
 *
 * @param turns The manoeuvres of the whole line.
 * @param start Where the leg starts.
 * @param end Where it ends.
 * @returns The leg, from its departure to its arrival.
 */
function toLeg(turns: readonly Turn[], start: Vertex, end: Vertex): RouteLeg {
    const all = [
        { vertex: start, maneuver: "depart" },
        // A turn placed on a stop is the U-turn of a way back: the departure says it.
        ...turns.filter(({ vertex }) => vertex.rank > start.rank && vertex.rank < end.rank),
        { vertex: end, maneuver: "arrive" },
    ];
    const steps = all.map(({ vertex, ...what }, i): RouteStep => {
        const until = all[i + 1]?.vertex ?? vertex;
        return {
            distance: until.metres - vertex.metres,
            duration: until.seconds - vertex.seconds,
            name: "",
            ...what,
            location: vertex.at,
        };
    });
    return {
        distance: end.metres - start.metres,
        duration: end.seconds - start.seconds,
        steps,
    };
}
