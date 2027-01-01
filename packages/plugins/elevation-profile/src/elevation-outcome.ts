/*!
 * @geoleaf-plugins/elevation-profile — Elevation contract
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * What a source of altitudes is asked, and what it answers. Types only: the sources and the
 * computation meet here, and neither imports the other.
 */

/** A position, `[longitude, latitude]`. */
export type Position = readonly [number, number];

/** A vertex as GeoJSON writes it: `[longitude, latitude]`, with or without an altitude. */
export type Vertex = readonly number[];

/**
 * Why a source gave no altitude.
 *
 * - `no-source` — nothing to ask: no elevation declared, no fallback.
 * - `tile` — the tiles do not cover the line, or cannot be read.
 * - `network` — the host did not answer, or answered it cannot for now. Worth retrying.
 * - `timeout` — the host was too slow. Worth retrying.
 * - `too-long` — the line would take more tiles than allowed, at the coarsest zoom accepted.
 * - `refused` — the configuration was refused BEFORE any request: an address that is not
 *   `https://`, or elevation declared without its credit.
 * - `aborted` — the caller gave up. Not a fault: nothing is to be shown.
 */
export type ElevationFailure =
    "no-source" | "tile" | "network" | "timeout" | "too-long" | "refused" | "aborted";

/**
 * What a source answers. A failure carries no altitudes, not even empty ones: a caller cannot
 * draw a flat line out of an error.
 */
export type ElevationOutcome =
    | {
          readonly ok: true;
          /** One altitude per position asked, in METRES; `NaN` where the source has none. */
          readonly elevations: Float64Array;
      }
    | { readonly ok: false; readonly reason: ElevationFailure };

/** Where altitudes come from. */
export interface IElevationSource {
    /** `dem`: declared to the plugin; `basemap`: the active basemap's; `fallback`: the last resort. */
    readonly id: "dem" | "basemap" | "fallback";
    /**
     * The credit its data requires — a licence obligation, so never empty: elevation declared
     * without one is refused, or skipped, before it becomes a source.
     *
     * ⚠️ It comes from a profile and may hold HTML. Clean it before it reaches a page.
     */
    readonly attribution: string;
    /** Altitudes of the positions, or why there are none. */
    sample(positions: readonly Position[], signal: AbortSignal): Promise<ElevationOutcome>;
}

/** How a profile is asked for. */
export interface ComputeOptions {
    /** Gives up, requests included. */
    readonly signal?: AbortSignal;
    /**
     * `true` to read the line from its end to its start, for a trail walked against its data.
     *
     * @since 2.1.0
     */
    readonly reverse?: boolean;
}
