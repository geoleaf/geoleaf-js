/*!
 * @geoleaf-plugins/navigation — Following a circuit
 *
 * What changes when the line is not a computed route but a line of the map: it may close on itself,
 * it is joined wherever the walker stands, and nothing recomputes it.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import bearing from "@turf/bearing";
import { point } from "@turf/helpers";
import type { CircuitProgress } from "../guidance-contract.js";
import { normaliseDegrees } from "./heading.js";
import { haversine, snapToTrack, type Position, type RouteTrack, type SnapResult } from "./snap.js";

/**
 * ## Why a circuit cannot be located like a route
 *
 * A route starts where the user is, so its first projection has one sensible answer. A circuit does
 * not: on a loop, the start and the end are the same place, and the nearest point of the line may
 * be either. Measured 15 m from the start of a 3.8 km loop, it was the END — and reaching the end
 * is terminal, so the guidance was over at its first fix. A trail walked out and back on itself is
 * worse: every point of it is two places, and the nearest one never leaves the way out.
 *
 * So every place of the line within reach is weighed, on three things: how near it is, how far it
 * is along the line from the last place known (the start, when none is), and whether the line
 * runs there the way the walker is going.
 */

/** One metre of line between a place and the last one known weighs this many metres of ground. */
const GAP_WEIGHT = 0.1;

/**
 * What going against the line weighs, in METRES. Enough to pass from the way out to the way back
 * near the turning point; too little to leap to the next leg of a switchback, some metres away.
 */
const AGAINST_WEIGHT = 20;

/** Setting foot on a circuit this near one of its ends is setting off from there. METRES. */
const TRAILHEAD_METRES = 200;

/** A place of the line, and which way the line runs there. */
interface Foot extends SnapResult {
    /** East and north components of the segment, in one unit. */
    readonly run: Position;
}

/** The east and north components from one point to another, in degrees of latitude. */
function runBetween(a: Position, b: Position): Position {
    return [(b[0] - a[0]) * Math.cos((a[1] * Math.PI) / 180), b[1] - a[1]];
}

/** Where a fix falls on the segment ending at vertex `i`, on a plane tangent at its start. */
function footOnSegment(track: RouteTrack, i: number, fix: Position): Foot {
    const a = track.line[i - 1] as Position;
    const b = track.line[i] as Position;
    const run = runBetween(a, b);
    const toFix = runBetween(a, fix);
    const length2 = run[0] ** 2 + run[1] ** 2;
    const along = toFix[0] * run[0] + toFix[1] * run[1];
    const t = length2 > 0 ? Math.min(1, Math.max(0, along / length2)) : 0;
    const position: Position = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    const start = track.cumulative[i - 1] as number;
    const end = track.cumulative[i] as number;
    return {
        position,
        distanceToLine: haversine(fix, position),
        distanceAlong: start + (end - start) * t,
        run,
    };
}

/** What one fix says, once projected and judged. */
interface CircuitFix {
    /** The fix as the platform gave it. */
    readonly raw: Position;
    /** Its projection. */
    readonly snapped: SnapResult;
    /** Whether the walker is confirmed off the circuit. */
    readonly off: boolean;
}

/** Follows one circuit, from the start of a session to its end. */
export class CircuitTracker {
    #track: RouteTrack;
    #onLineMetres: number;
    #arrivalMetres: number;
    /** How far along the walker was last seen ON the circuit. METRES. */
    #reached = 0;
    /** Seen on the circuit, short of its end: from then on, the end is an arrival. */
    #underWay = false;
    /** Seen on the circuit, wherever: which way it is walked is settled, once and for all. */
    #hasSetOff = false;
    /** Where the direction of travel was last read. */
    #mark: Position | null = null;
    /** The direction of travel, or `null` before the walker has covered any ground. */
    #going: Position | null = null;

    /**
     * @param track The line.
     * @param onLineMetres Up to this distance from the line, the walker is on it.
     * @param arrivalMetres Within this distance of the end, the end is reached.
     */
    constructor(track: RouteTrack, onLineMetres: number, arrivalMetres: number) {
        this.#track = track;
        this.#onLineMetres = onLineMetres;
        this.#arrivalMetres = arrivalMetres;
    }

    /**
     * Projects a fix onto the circuit.
     *
     * @param fix Where the walker is.
     * @param anchor Distance along the line at the previous fix, `null` when it was lost.
     * @param elapsedSeconds Seconds since the previous fix, or `null`.
     * @returns Where the fix falls, or `null` on a line too short to project onto.
     */
    locate(fix: Position, anchor: number | null, elapsedSeconds: number | null): SnapResult | null {
        this.#readDirection(fix);
        let best: Foot | null = null;
        let lightest = Infinity;
        for (let i = 1; i < this.#track.line.length; i++) {
            const foot = footOnSegment(this.#track, i, fix);
            if (foot.distanceToLine > this.#onLineMetres) continue;
            const weight = this.#weigh(foot);
            if (weight < lightest) [best, lightest] = [foot, weight];
        }
        return best ?? snapToTrack(this.#track, fix, anchor, elapsedSeconds);
    }

    /**
     * Whether the walker sets off from the far end of the line: it is then walked the other way.
     *
     * A trail is drawn one way in its data and walked either way — from the summit down, for one
     * climbed from the valley. Asked once, when the walker first sets foot on the line. Near its
     * end only: joined midway, nothing says which way they mean to go. On a loop the two ends are
     * one place, and the way of the data is kept.
     *
     * @param fix Where the walker is.
     * @returns `true` once at most, and only at the far end.
     */
    setsOffFromTheEnd(fix: Position): boolean {
        const { line } = this.#track;
        const first = line[0];
        const last = line[line.length - 1];
        if (this.#hasSetOff || !first || !last) return false;
        const snapped = snapToTrack(this.#track, fix, null, null);
        if (!snapped || snapped.distanceToLine > this.#onLineMetres) return false;
        this.#hasSetOff = true;
        return (
            haversine(fix, last) <= TRAILHEAD_METRES &&
            haversine(first, last) > 2 * TRAILHEAD_METRES
        );
    }

    /**
     * Reads the direction of travel, over as much ground as it takes to be off the line: between
     * two fixes a second apart, it would be the noise of the sensor.
     */
    #readDirection(fix: Position): void {
        this.#mark ??= fix;
        if (haversine(this.#mark, fix) < this.#onLineMetres) return;
        this.#going = runBetween(this.#mark, fix);
        this.#mark = fix;
    }

    /** How unlikely a place is, in METRES: the lightest one is where the walker is. */
    #weigh({ distanceToLine, distanceAlong, run }: Foot): number {
        const going = this.#going;
        const against = going !== null && going[0] * run[0] + going[1] * run[1] < 0;
        const gap = Math.abs(distanceAlong - this.#reached);
        return distanceToLine + gap * GAP_WEIGHT + (against ? AGAINST_WEIGHT : 0);
    }

    /**
     * Records a fix, and says whether reaching the end now is an arrival.
     *
     * ⚠️ Someone who has not set foot on the circuit has not walked it, however near its end they
     * stand. `arrived` is left only by stopping, so claiming it early ends the guidance.
     *
     * @param fix The fix.
     * @returns `false` while the end must not be read as an arrival.
     */
    mayArrive({ snapped, off }: CircuitFix): boolean {
        if (off || snapped.distanceToLine > this.#onLineMetres) return false;
        this.#reached = snapped.distanceAlong;
        if (this.#track.length - snapped.distanceAlong > this.#arrivalMetres) this.#underWay = true;
        return this.#underWay;
    }

    /**
     * What the interface shows for a fix.
     *
     * @param fix The fix.
     * @returns The distances along the circuit and, off it, the way back to its nearest point.
     */
    progress({ raw, snapped, off }: CircuitFix): CircuitProgress {
        const { position, distanceAlong, distanceToLine } = snapped;
        return {
            travelled: distanceAlong,
            remaining: Math.max(this.#track.length - distanceAlong, 0),
            wayBack: off
                ? {
                      distance: distanceToLine,
                      bearing: normaliseDegrees(
                          bearing(point([raw[0], raw[1]]), point([position[0], position[1]]))
                      ),
                  }
                : null,
        };
    }
}
