/*!
 * @geoleaf-plugins/elevation-profile — The profile of a line
 *
 * A line in, a profile out, or the reason there is none.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import { isUnknownArray } from "@geoleaf/host-runtime";

import { climbsOf, type Climb, slopeClassesOf, slopesOf } from "./climb-stats.js";
import { getPluginConfig, type PluginConfig } from "./config.js";
import { createTileReader, type TileReader } from "./dem-tiles.js";
import type { ElevationFailure, IElevationSource, Position, Vertex } from "./elevation-outcome.js";
import { elevationSources } from "./elevation-sources.js";
import { valueAt, vertexElevations } from "./geometry-elevation.js";
import { keyOf, readKept, writeKept } from "./kept-elevations.js";
import { resampleLine, type SampledLine } from "./resample-line.js";
import { walkingSeconds } from "./walking-time.js";

/**
 * Longest hole bridged between two known altitudes, in METRES. Past it, the profile would draw a
 * slope nobody measured. On a line so long that its points stand farther apart than that, a
 * single missing point is still bridged.
 */
const BRIDGE_M = 200;

/** The elevation profile of a line. Every array holds one value per point. */
export interface ElevationProfile {
    /** The points, evenly spaced, the line's own ends included. */
    readonly positions: readonly Position[];
    /** Distance from the start, in METRES. */
    readonly distances: Float64Array;
    /** Altitude, in METRES. */
    readonly elevations: Float64Array;
    /** Slope, in PERCENT, positive uphill. */
    readonly slopes: Float64Array;
    /** Slope class, from `0` (gentlest) to `4`, up or down alike. */
    readonly slopeClasses: Uint8Array;
    /** Length of the line, in METRES. */
    readonly length: number;
    /** Total climb, in METRES. */
    readonly ascent: number;
    /** Total descent, in METRES, positive. */
    readonly descent: number;
    /**
     * Climb from the start to each point, in METRES: never decreases, ends at `ascent`. What is left
     * to climb from a point is `ascent` minus its value.
     *
     * @since 2.1.0
     */
    readonly climbed: Float64Array;
    /**
     * The climbs in order, each from its foot to its top. Their ascents add up to `ascent`.
     *
     * @since 2.1.0
     */
    readonly climbs: readonly Climb[];
    readonly minElevation: number;
    readonly maxElevation: number;
    /** Walking time, pauses excluded, in SECONDS (DIN 33466). */
    readonly walkingSeconds: number;
    /**
     * Credits of the elevation data, each to be SHOWN with the profile — a licence obligation.
     * Empty when every altitude came with the line. ⚠️ From the profile, and may hold HTML: clean
     * them before they reach a page.
     */
    readonly credits: readonly string[];
}

/**
 * Why there is no profile: `disabled` — the profile switched the plugin off; `not-a-line` — fewer
 * than two distinct positions, or something that is not one; the rest is `ElevationFailure`.
 */
export type ProfileFailure = ElevationFailure | "disabled" | "not-a-line";

/** A profile, or the reason there is none. */
export type ProfileOutcome =
    | { readonly ok: true; readonly profile: ElevationProfile }
    | { readonly ok: false; readonly reason: ProfileFailure };

/** Whether this is a list of positions — what a page hands over is not typed. */
function isLine(line: unknown): line is readonly Vertex[] {
    return (
        isUnknownArray(line) &&
        line.length > 1 &&
        // A latitude past the pole is a projected coordinate: read as degrees, it would give the
        // altitudes of somewhere else.
        line.every(
            (v) =>
                isUnknownArray(v) &&
                typeof v[0] === "number" &&
                Number.isFinite(v[0]) &&
                typeof v[1] === "number" &&
                Math.abs(v[1]) <= 90
        )
    );
}

/**
 * Asks each source in turn for the altitudes still missing.
 *
 * The next source is asked only when one does not COVER the line. A host that is down or slow
 * ends it: switching to another elevation model on a passing fault would give two profiles of
 * the same circuit that disagree.
 *
 * @param line The points; their altitudes are completed in place.
 * @param sources The sources, in order.
 * @param signal Gives up.
 * @returns The credits of those that answered, or why the line stays incomplete.
 */
async function complete(
    line: SampledLine,
    sources: readonly IElevationSource[],
    signal: AbortSignal
): Promise<{ ok: true; credits: string[] } | { ok: false; reason: ElevationFailure }> {
    const credits: string[] = [];
    for (const source of sources) {
        const missing = holesOf(line.elevations);
        if (missing.length === 0) break;
        const outcome = await source.sample(
            line.positions.filter((_, i) => Number.isNaN(line.elevations[i])),
            signal
        );
        if (!outcome.ok) return outcome;
        const found = missing.filter((i, k) => {
            line.elevations[i] = valueAt(outcome.elevations, k);
            return !Number.isNaN(line.elevations[i]);
        });
        if (found.length > 0 && !credits.includes(source.attribution)) {
            credits.push(source.attribution);
        }
    }
    if (bridge(line.distances, line.elevations)) return { ok: true, credits };
    return { ok: false, reason: sources.length > 0 ? "tile" : "no-source" };
}

/** Indices of the points without an altitude. */
function holesOf(elevations: Float64Array): number[] {
    const out: number[] = [];
    elevations.forEach((h, i) => {
        if (Number.isNaN(h)) out.push(i);
    });
    return out;
}

/**
 * Fills the short holes: a straight line between two known altitudes, the nearest one at an end.
 *
 * @returns `false` when a hole is too long to be filled.
 */
function bridge(distances: Float64Array, elevations: Float64Array): boolean {
    const n = elevations.length;
    for (let i = 0; i < n; i++) {
        if (!Number.isNaN(elevations[i])) continue;
        let end = i;
        while (end < n && Number.isNaN(elevations[end])) end++;
        const before = i > 0 ? i - 1 : end;
        const after = end < n ? end : i - 1;
        if (before >= n || after < 0) return false;
        const from = valueAt(distances, i > 0 ? before : 0);
        const to = valueAt(distances, end < n ? after : n - 1);
        if (to - from > BRIDGE_M && end - i > 1) return false;
        const a = valueAt(elevations, before);
        const b = valueAt(elevations, after);
        for (let j = i; j < end; j++) {
            elevations[j] = a + ((b - a) * (valueAt(distances, j) - from)) / (to - from);
        }
        i = end;
    }
    return true;
}

/** The page's reader: its cache serves every profile of the session. */
const pageReader = createTileReader();

/** A line cut into points, or why it cannot be. */
function cut(
    line: unknown,
    config: PluginConfig,
    signal: AbortSignal
):
    | { ok: true; line: readonly Vertex[]; sampled: SampledLine }
    | { ok: false; reason: ProfileFailure } {
    if (!config.enabled) return { ok: false, reason: "disabled" };
    if (signal.aborted) return { ok: false, reason: "aborted" };
    if (!isLine(line)) return { ok: false, reason: "not-a-line" };
    const sampled = resampleLine(line, vertexElevations(line), config.sampling);
    return sampled ? { ok: true, line, sampled } : { ok: false, reason: "not-a-line" };
}

/** Altitudes of a line completed: by those kept on the device, else by the sources. */
type Completed =
    | { readonly ok: true; readonly credits: readonly string[]; readonly key: string | null }
    | { readonly ok: false; readonly reason: ElevationFailure };

/**
 * Completes the altitudes a line lacks, in place.
 *
 * Those an offline preparation kept come before any request, with or without a network: the same
 * circuit shows the same profile at every opening.
 */
async function elevate(
    line: readonly Vertex[],
    sampled: SampledLine,
    config: PluginConfig,
    signal: AbortSignal,
    reader: TileReader
): Promise<Completed> {
    const key = await keyOf(line, config);
    const kept = key && (await readKept(key, sampled.elevations.length));
    if (signal.aborted) return { ok: false, reason: "aborted" };
    if (kept) {
        sampled.elevations.set(kept.elevations);
        return { ok: true, credits: kept.credits, key };
    }
    const sources = elevationSources(config, reader);
    if (!sources) return { ok: false, reason: "refused" };
    const completed = await complete(sampled, sources, signal);
    return completed.ok ? { ...completed, key } : completed;
}

/**
 * Keeps on the device what the profile of a line needs without a network.
 *
 * @param line The positions of a GeoJSON `LineString`.
 * @param profileId The map profile being prepared.
 * @param signal Gives up, requests included.
 * @param reader What reads the tiles.
 * @returns `kept`; `needless` when the line carries every altitude itself; `unkept` when the device
 *   refused; or why there is no profile to keep. Never throws.
 */
export async function keepProfile(
    line: unknown,
    profileId: string,
    signal: AbortSignal,
    reader: TileReader
): Promise<"kept" | "needless" | "unkept" | ProfileFailure> {
    const config = getPluginConfig();
    const ready = cut(line, config, signal);
    if (!ready.ok) return ready.reason;
    const { elevations } = ready.sampled;
    if (holesOf(elevations).length === 0) return "needless";
    const completed = await elevate(ready.line, ready.sampled, config, signal, reader);
    if (!completed.ok) return completed.reason;
    const { key, credits } = completed;
    // Cleared meanwhile: written now, it would outlive the clearing.
    if (signal.aborted) return "aborted";
    // Written again when it was there already: prepared anew, it is no longer the oldest.
    return key && (await writeKept(key, profileId, { elevations, credits })) ? "kept" : "unkept";
}

/**
 * Computes the elevation profile of a line.
 *
 * The line's own altitudes come first; the points without one take those an offline preparation
 * kept for this very line, else they are asked of elevation tiles. Nothing but tile addresses
 * leaves the page.
 *
 * @param line The positions of a GeoJSON `LineString`.
 * @param signal Gives up, requests included.
 * @param reader What reads the tiles.
 * @returns The profile, or the reason there is none. Never throws.
 */
export async function computeProfile(
    line: unknown,
    signal: AbortSignal = new AbortController().signal,
    reader: TileReader = pageReader
): Promise<ProfileOutcome> {
    const config = getPluginConfig();
    const ready = cut(line, config, signal);
    if (!ready.ok) return ready;
    const { sampled } = ready;

    let credits: readonly string[] = [];
    if (holesOf(sampled.elevations).length > 0) {
        const completed = await elevate(ready.line, sampled, config, signal, reader);
        if (!completed.ok) return completed;
        credits = completed.credits;
    }

    return { ok: true, profile: profileOf(sampled, credits, config) };
}

/** What the altitudes of a line say, once they are all known. */
function profileOf(
    { positions, distances, elevations, length }: SampledLine,
    credits: readonly string[],
    config: PluginConfig
): ElevationProfile {
    const { ascent, descent, climbed, climbs } = climbsOf(distances, elevations);
    const slopes = slopesOf(distances, elevations);
    return {
        positions,
        distances,
        elevations,
        slopes,
        slopeClasses: slopeClassesOf(slopes, config.slopeClasses),
        length,
        ascent,
        descent,
        climbed,
        climbs,
        minElevation: elevations.reduce((a, b) => Math.min(a, b)),
        maxElevation: elevations.reduce((a, b) => Math.max(a, b)),
        walkingSeconds: walkingSeconds(length, ascent, descent),
        credits,
    };
}

/**
 * The same line walked the other way: its climbs are the descents of the first.
 *
 * Turned round after the altitudes are known, and not before: those an offline preparation kept are
 * filed under the line as its data draws it.
 *
 * @param profile The profile of the line, as drawn.
 * @returns Its profile from its end to its start.
 */
export function turnedRound(profile: ElevationProfile): ElevationProfile {
    const { positions, distances, elevations, length, credits } = profile;
    const sampled = {
        positions: [...positions].reverse(),
        distances: distances.map((d) => length - d).reverse(),
        elevations: elevations.slice().reverse(),
        length,
    };
    return profileOf(sampled, credits, getPluginConfig());
}
