/*!
 * @geoleaf-plugins/studio — the class bounds the core computes
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * A graduated style is classified by the join capability's own computation, borrowed rather
 * than rewritten: the bounds the studio freezes into rules are then the ones the map would have
 * drawn from the `classes` block. The capability is present only where the host's preset loads
 * it — absent, the studio says so and freezes nothing.
 */

import { getGeoLeaf } from "@geoleaf/host-runtime";

/** What a classification gives, as far as the studio reads it. */
interface ClassBreaks {
    /** Ascending bounds, one more than the classes given. */
    readonly breaks: readonly number[];
    /** Whether fewer classes were given than asked. */
    readonly merged: boolean;
}

/**
 * `GeoLeaf.Join`, as far as the studio calls it. The core's published namespace types do not
 * declare the capability's namespace — it exists only where the capability is installed — so it
 * is read through the untyped tail of the host and typed here, for this file alone.
 */
interface JoinApi {
    classify(
        values: readonly unknown[],
        options: { method: string; count: number }
    ): Promise<ClassBreaks | null>;
}

function joinApi(): JoinApi | undefined {
    const api = getGeoLeaf()?.Join as Partial<JoinApi> | undefined;
    return typeof api?.classify === "function" ? (api as JoinApi) : undefined;
}

/**
 * Whether the host draws a `classes` block — whether the join capability is installed.
 *
 * @returns `true` when `GeoLeaf.Join.classify` exists.
 */
export function hasClassification(): boolean {
    return joinApi() !== undefined;
}

/**
 * Classifies values as a `classes` block would.
 *
 * @param values - The values; only finite numbers are classified.
 * @param method - `quantile`, `jenks` or `equal`.
 * @param count - Classes asked for, 2 to 9.
 * @returns The bounds and whether classes were merged; `null` when no value is a number or the
 *   capability is absent.
 */
export async function classify(
    values: readonly unknown[],
    method: string,
    count: number
): Promise<ClassBreaks | null> {
    const api = joinApi();
    return api ? api.classify(values, { method, count }) : null;
}
