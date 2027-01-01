/*!
 * @geoleaf-plugins/elevation-profile — What is fetched on first use
 *
 * The page loads this plugin before it boots, or the button of a card would not show; the
 * computation and the panel are separate files, fetched when someone asks for a profile — and what
 * keeps profiles for offline use, when someone prepares it.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import { Log } from "@geoleaf/host-runtime";
import type { ComputeOptions, Vertex } from "./elevation-outcome.js";
import type { ProfileOutcome } from "./line-profile.js";
import type { PreparationDetail } from "./offline-preparation.js";

/** The module that draws the panel. */
export type PanelModule = typeof import("./profile-panel.js");

/**
 * Computes a profile, fetching the computation the first time.
 *
 * @param line The coordinates of a GeoJSON `LineString`.
 * @param options `signal` gives up, requests included; `reverse` reads the line from its end.
 * @returns The profile, or the reason there is none — `network` when the computation itself cannot
 *   be fetched. Never rejects.
 */
export async function computeOnDemand(
    line: readonly Vertex[],
    options: ComputeOptions
): Promise<ProfileOutcome> {
    let module: typeof import("./line-profile.js");
    try {
        module = await import("./line-profile.js");
    } catch {
        return { ok: false, reason: "network" };
    }
    const outcome = await module.computeProfile(line, options.signal);
    if (!outcome.ok || options.reverse !== true) return outcome;
    return { ok: true, profile: module.turnedRound(outcome.profile) };
}

/**
 * Fetches the panel.
 *
 * @returns The module, or `null` when it cannot be fetched.
 */
export async function loadPanel(): Promise<PanelModule | null> {
    try {
        return await import("./profile-panel.js");
    } catch {
        return null;
    }
}

type PreparationModule = typeof import("./offline-preparation.js");

/** What keeps the profiles, once fetched. */
let preparation: PreparationModule | null = null;

/** Hands an event of the core's offline cache over, fetching what handles it the first time. */
async function onCacheEvent<T>(
    event: Event,
    handle: (module: PreparationModule, detail: T) => Promise<void>
): Promise<void> {
    const { detail } = event as CustomEvent<T | undefined>;
    if (!detail) return;
    try {
        preparation ??= await import("./offline-preparation.js");
        await handle(preparation, detail);
    } catch (error) {
        Log.warn(
            "[elevation-profile] the profiles kept for offline use are not up to date.",
            error
        );
    }
}

/**
 * Follows the core's offline cache: the profiles of the circuits it has just stored are kept too,
 * and leave when it is cleared.
 */
export function followOfflineCache(): void {
    document.addEventListener("geoleaf:cache:completed", (event) => {
        void onCacheEvent<PreparationDetail>(event, (m, detail) => m.keepPreparedProfiles(detail));
    });
    document.addEventListener("geoleaf:cache:cleared", (event) => {
        void onCacheEvent<{ profileId?: string }>(event, async (m, { profileId }) => {
            if (profileId) await m.forgetPreparedProfiles(profileId);
        });
    });
}

/** Gives up a preparation under way, with the application it was for. */
export function stopFollowing(): void {
    preparation?.stopPreparation();
}
