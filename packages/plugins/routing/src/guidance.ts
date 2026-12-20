/*!
 * @geoleaf-plugins/routing — The way into guidance
 *
 * Whether `navigation` can be reached, and how it is loaded. Shared by the two gestures that start
 * a guidance: along a computed route, and along a line the map already holds.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import { coreConfigGet, getGeoLeaf, isCapabilityOn } from "@geoleaf/host-runtime";
import type { RouteOutcome, RouteResult, Waypoint } from "./model.js";

/** A position, `[longitude, latitude]`. */
type Position = readonly [number, number];

/**
 * What `GeoLeaf.Navigation` is called with. Redeclared and not imported: `navigation` depends on
 * this package, and the reverse edge would close a cycle.
 */
interface GuidanceEntry {
    /** Starts guiding along a route, whose geometry is given already decoded. */
    start(
        route: RouteResult,
        line: readonly Position[],
        deps: {
            /** What the line is: a computed route, or a line of the map. Absent, a route. */
            kind?: "route" | "circuit";
            recompute(from: Position, remaining: readonly Waypoint[]): Promise<RouteOutcome>;
            decodeGeometry(geometry: string): readonly Position[];
        }
    ): void;
}

/**
 * The plugin registry, with the two lazy-loading members the namespace does not declare.
 *
 * ⚠️ `isLazyAvailable` and `load` EXIST on the registry — `kernel/api/plugin-registry.ts`
 * and `:220`, measured — but `GeoLeafGlobal.plugins` declares neither, so both fall into its
 * `[key: string]: unknown` tail and are not callable through the typed surface.
 *
 * 🛑 The right repair is to DECLARE them, which narrows that tail — the direction the
 * namespace-typing ratchet moves, and never back towards `any`. It is not done here: adding a
 * member to the published namespace changes `packages/core/`'s public surface, which this package does not own.
 *
 * @returns The registry, typed for what this file calls.
 */
function lazyRegistry():
    | {
          isLoaded?(name: string): boolean;
          isLazyAvailable?(name: string): boolean;
          load?(name: string): Promise<void>;
      }
    | undefined {
    return getGeoLeaf()?.plugins as
        | {
              isLoaded?(name: string): boolean;
              isLazyAvailable?(name: string): boolean;
              load?(name: string): Promise<void>;
          }
        | undefined;
}

/**
 * Whether a guidance can be started here.
 *
 * 🛑 **`isLazyAvailable`, never `isLoaded`.** `navigation` is registered lazily, so `isLoaded`
 * answers `false` until something loads it — and the only thing that ever would is this
 * button. Gating on `isLoaded` would hide the entry point behind the condition it exists to
 * satisfy. This is the same trap that forces `routing` itself to stay eager, met from the
 * other side.
 *
 * @returns `false` when the plugin is absent, switched off, or has no position to follow.
 */
export function isGuidanceReachable(): boolean {
    const plugins = lazyRegistry();
    const reachable =
        plugins?.isLoaded?.("navigation") === true ||
        plugins?.isLazyAvailable?.("navigation") === true;
    if (!reachable) return false;
    // `modules.navigation.enabled: false` switches guidance off, as when the plugin is not
    // installed. It used to start a session anyway.
    if (coreConfigGet<boolean>("modules.navigation.enabled", true) === false) return false;
    // No position to guide from: the guidance follows the GPS, and without the capability the
    // session could only wait for a fix that never comes.
    return isCapabilityOn("geolocation");
}

/**
 * Loads guidance if it is not there yet.
 *
 * @returns Its entry, or `null` when it did not load or does not have the expected surface — a
 *          version on one side not matching the other. The caller says it: a button that does
 *          nothing is the worse answer.
 */
export async function loadGuidance(): Promise<GuidanceEntry | null> {
    try {
        await lazyRegistry()?.load?.("navigation");
    } catch {
        return null;
    }
    const nav = getGeoLeaf()?.Navigation as Partial<GuidanceEntry> | undefined;
    return typeof nav?.start === "function" ? (nav as GuidanceEntry) : null;
}
