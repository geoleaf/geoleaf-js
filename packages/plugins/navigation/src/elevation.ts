/*!
 * @geoleaf-plugins/navigation — The altitudes of a circuit
 *
 * Asks the elevation plugin for the profile of the circuit being followed, when there is one.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import { getGeoLeaf, isUnknownRecord, Log } from "@geoleaf/host-runtime";
import { isReadable, type ElevationReading } from "./engine/climb-ahead.js";

/** A position, with its altitude when the data carries one. */
export type ElevatedPosition = readonly [number, number, ...number[]];

/** The one function of `GeoLeaf.ElevationProfile` this calls. */
interface ElevationEntry {
    compute?(
        line: readonly ElevatedPosition[],
        options: { signal: AbortSignal; reverse: boolean }
    ): Promise<
        | {
              readonly ok: true;
              readonly profile: Partial<ElevationReading> & {
                  readonly credits?: readonly string[];
              };
          }
        | { readonly ok: false; readonly reason: string }
    >;
}

/** Whether the plugin is on the page; `compute` itself is checked at the call. */
function isElevationEntry(value: unknown): value is ElevationEntry {
    return isUnknownRecord(value);
}

/** A profile, and what must be credited with it. */
export interface CircuitElevation {
    readonly profile: ElevationReading;
    readonly credits: readonly string[];
}

/** What a successful answer holds, or `null` when it cannot be read. */
function withCredits(
    profile: Partial<ElevationReading> & { readonly credits?: readonly string[] }
): CircuitElevation | null {
    const credits = profile.credits ?? [];
    return isReadable(profile) ? { profile, credits } : null;
}

/**
 * Reads the profile of a circuit.
 *
 * ⚠️ Without that plugin, with it switched off, or when it finds nothing, the guidance is what it
 * was: `null`, and not a word to the user — they asked for a guidance, and have it.
 *
 * @param line The circuit as its data holds it, altitudes included: an offline preparation files the
 *             altitudes under that very line.
 * @param signal Gives up.
 * @param isReversed Whether it is walked from its end to its start.
 * @returns The profile, or `null`. Never rejects.
 */
export async function readElevation(
    line: readonly ElevatedPosition[],
    signal: AbortSignal,
    isReversed = false
): Promise<CircuitElevation | null> {
    const entry: unknown = getGeoLeaf()?.["ElevationProfile"];
    if (!isElevationEntry(entry)) return null;
    try {
        const outcome = await entry.compute?.(line, { signal, reverse: isReversed });
        if (!outcome || signal.aborted) return null;
        if (!outcome.ok) {
            Log.debug(`[navigation] no elevation along this circuit: ${outcome.reason}`);
            return null;
        }
        return withCredits(outcome.profile);
    } catch (error) {
        Log.debug("[navigation] no elevation along this circuit:", error);
        return null;
    }
}
