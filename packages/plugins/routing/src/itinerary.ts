/*!
 * @geoleaf-plugins/routing — Controller
 *
 * Holds the itinerary, opens the panel, asks an engine, publishes the geometry, and turns every
 * refusal into a sentence. The one place the parts of this plugin meet.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import { askEngine } from "./ask-engine.js";
import { removeRouteAttribution } from "./ui/attribution.js";
import { isRoutingOffered } from "./offered.js";
import {
    getActiveLang,
    getUINotifications,
    isGeolocationEnabled,
    isGeolocationWatching,
    Log,
    raiseSheet,
    showPane,
    tLabel,
} from "@geoleaf/host-runtime";
import type { RouteOutcome, RouteRequest, RouteResult, TravelProfile, Waypoint } from "./model.js";
import { decodePolyline } from "./polyline.js";
import { createProvider } from "./provider.js";
import { publishRoute, clearRoute } from "./publish.js";
import { originFromUserPosition } from "./origin.js";
import {
    openItineraryPanel,
    PANE_ID,
    type ItineraryPanel,
    type PanelHandlers,
} from "./ui/itinerary-panel.js";
import { panelLabels } from "./panel-labels.js";
import { hikingDifficulty, offeredModes, travelProfile } from "./config.js";
import { computeRoute } from "./compute-route.js";
import { cachedRoute, rememberRoute } from "./route-cache.js";
import { pickWaypointsOnMap, type PickMode } from "./pick-on-map.js";
import { fitRouteIfOutOfView } from "./fit-route.js";
import { isGuidanceReachable, loadGuidance } from "./guidance.js";
import { closeGaps } from "./stop-gap.js";
import { showStopPins } from "./stop-pins.js";
import { exportItinerary } from "./track-export.js";
import { isRoutable, maxWaypoints } from "./composition.js";
import { unawaited } from "./unawaited.js";

/**
 * ## Why the labels are resolved HERE and passed down
 *
 * Neither the panel nor the step list holds a string. They take what they render, which is what
 * makes both of them testable without a host and without a language: a rendering test that has to
 * boot an i18n facade to assert a list order is a test of the wrong thing.
 *
 * ## Why a failure is never a thrown error
 *
 * Every refusal this plugin produces is something the user can be told and, for three of them,
 * something they can act on. A throw would climb out of the click handler into whatever the host
 * does with unhandled rejections, and the panel would sit there with nothing said.
 */

/** The live state of this plugin, for as long as a panel is open. */
let panel: ItineraryPanel | null = null;
let waypoints: readonly Waypoint[] = [];
/**
 * The last route computed, kept so guidance can be started on it.
 *
 * ⚠️ Cleared by `onChange` along with the drawn route: a route computed for a previous list of
 * stops describes an itinerary that no longer exists, and starting guidance on it would follow
 * a line the user has already edited away.
 */
let lastRoute: RouteResult | null = null;
/**
 * Bumped whenever the itinerary stops being the one a recompute was asked for — stops edited,
 * panel rebuilt or destroyed. A recompute answering after a bump describes nothing on screen.
 */
let itineraryEpoch = 0;

/** The stops of the itinerary now, in travel order. */
export function currentItinerary(): readonly Waypoint[] {
    return [...waypoints];
}

/**
 * Replaces the whole itinerary and computes its route, without opening the panel.
 *
 * @param stops The stops, in travel order; an empty list clears the itinerary and its line.
 * @returns Whether a route answers this list; `false` for a list that cannot be routed.
 */
export async function replaceItinerary(stops: readonly Waypoint[]): Promise<boolean> {
    if (!isRoutingOffered()) return false;
    ensurePanel().setWaypoints(stops);
    if (!isRoutable(waypoints)) return false;
    await compute(waypoints);
    return lastRoute !== null;
}

/** The travel mode picked in the panel, `null` while the profile's own stands. */
let pickedMode: TravelProfile | null = null;

/**
 * The live "pick the stops on the map" mode, when there is one.
 *
 * 🛑 Held HERE and not in the panel, because this is what outlives the panel. A mode whose only
 * owner is the panel keeps a click handler on the map after the panel is gone, and every later
 * click on the map adds a stop nobody asked for.
 */
let picking: PickMode | null = null;

/** A position is being sought for « your position »: a second press waits for the first. */
let seekingPosition = false;

/** Leaves the pick mode, if one is running. Idempotent, and safe with no panel. */
export function stopPicking(): void {
    picking?.stop();
}

/** Every click on the map is a stop, until « finish », Escape or the last one the profile allows. */
function startPicking(): void {
    const mode = pickWaypointsOnMap(
        (stop) => {
            panel?.addWaypoint(stop);
            if (waypoints.length < maxWaypoints()) return;
            stopPicking();
            panel?.showFailure("cap-reached");
        },
        () => {
            picking = null;
            panel?.setPicking(false);
        }
    );
    // ⚠️ Reflected from what the mode ANSWERED, never from the intent: with no map the mode is
    // inert, and a button stuck on « finish » would wait for a click that can never come.
    if (!mode.active) return;
    picking = mode;
    panel?.setPicking(true);
    // On a phone the sheet stays, at half: the list grows and « finish » is in it.
    void raiseSheet();
}

/**
 * Says that nothing was calculated, in the panel and as a message of the application: the panel may
 * be scrolled, or lowered under the map.
 */
function fail(reason: Parameters<ItineraryPanel["showFailure"]>[0]): void {
    panel?.showFailure(reason);
    getUINotifications()?.error(panelLabels().failure(reason));
}

/**
 * The precision every geometry in this package is encoded at.
 *
 * ⚠️ **5, and it is not a free choice.** Valhalla encodes at 1e6 and OSRM at 1e5; the
 * normalisers re-encode everything to 5 so that one number is true of every route this package
 * produces. Decoding at the wrong factor puts Réunion at latitude −208 — measured on the
 * captured corpus.
 */
const POLYLINE_PRECISION = 5;

/** The travel mode the next computation uses. */
function currentMode(): TravelProfile {
    return pickedMode ?? travelProfile();
}

/**
 * What is asked of the engine for a list of stops.
 *
 * @param stops The stops, in travel order.
 * @param mode The travel mode.
 * @returns The request, in the interface language.
 */
function requestFor(stops: readonly Waypoint[], mode: TravelProfile): RouteRequest {
    return {
        waypoints: stops,
        profile: mode,
        language: getActiveLang(),
        ...(mode === "hike" ? { maxHikingDifficulty: hikingDifficulty() } : {}),
    };
}

/**
 * Opens the panel, appending whatever stops the caller brought.
 *
 * 🛑 **Appended, never assigned — and that is a behaviour change of 26/08/2026.** This used to
 * call `setWaypoints(initial)` when a panel was already open, which REPLACED the whole list.
 * The everyday consequence: press "your position", then click a POI on the map, and the start
 * point you just set is gone. The two gestures compose, so the code has to.
 *
 * ⚠️ Each stop goes through {@link ItineraryPanel.addWaypoint}, so the cap is honoured and a
 * refused stop says so in the message area. Assigning the array would have silently ignored it.
 *
 * @param initial Waypoints to append — a destination, when the call came from a POI.
 * @param opts `asDestination`: each stop is added as the DESTINATION (`setDestination`) rather
 *   than appended — kept last, so a stop the user adds afterwards is inserted before it.
 * @returns The panel.
 */
export function openPanel(
    initial: readonly Waypoint[] = [],
    opts: { asDestination?: boolean } = {}
): ItineraryPanel {
    // The kernel refuses to show a pane its owner withholds; said here, once per call, so an
    // entry point outside the toolbar (a feature's « itinéraire ») is not silently dead.
    if (!isRoutingOffered()) {
        Log.warn("[routing] not offered by this profile (enabled: false, or no route layer)");
    }
    const live = ensurePanel();
    for (const waypoint of initial) {
        if (opts.asDestination) live.setDestination(waypoint);
        else live.addWaypoint(waypoint);
    }
    showPane(PANE_ID);
    return live;
}

/**
 * Makes a place the arrival, and leaves for it from where the user stands.
 *
 * The position is used only when the application already follows it: asked for « go there », it
 * must not switch the GPS on by itself. Off, that is said, and the start stays to be given — a
 * press on « your position » gives it and computes the route.
 *
 * @param destination The place to go to.
 */
export async function goTo(destination: Waypoint): Promise<void> {
    openPanel([destination], { asDestination: true });
    if (isRoutable(waypoints)) {
        await compute(waypoints);
        return;
    }
    if (!isGeolocationEnabled()) return;
    if (isGeolocationWatching()) await useMyPosition();
    else getUINotifications()?.warning(tLabel("routing.origin.off"));
}

/**
 * Takes the panel down and forgets everything it held.
 *
 * ⚠️ Distinct from {@link ItineraryPanel.close}, which only asks the host to hide it — the
 * itinerary survives a collapsed tab on purpose. This is the teardown: what a `Core.destroy()`
 * needs, and what a test needs between two cases, because `panel` is MODULE state and an open
 * one is reused rather than replaced.
 */
export function destroyPanel(): void {
    stopPicking();
    showStopPins([]);
    // The engine's credit goes with the route: after an `unmount()` it stayed in the map container,
    // crediting a route nobody would see again.
    removeRouteAttribution();
    panel?.destroy();
    panel = null;
    waypoints = [];
    lastRoute = null;
    pickedMode = null;
    itineraryEpoch++;
}

/**
 * The panel, built on first use.
 *
 * ⚠️ Exported for the pane registry's `onOpen` hook, which fires when the KERNEL activates
 * this plugin's tab — a path that never goes through {@link openPanel}. It must NOT call
 * `openPanel` in turn: that asks the kernel to open the pane, and the kernel is what called us.
 *
 * @returns The live panel.
 */
export function ensurePanel(): ItineraryPanel {
    if (panel) return panel;
    waypoints = [];
    // 🛑 A NEW panel carries no route, so neither does `lastRoute`. Letting it
    // survive a closing would start guidance on a line the user no longer
    // sees: the panel re-displays an empty figure list, while the button
    // would leave on the old computation. A guidance following a line not
    // before your eyes is the worst of both worlds — it looks like it works.
    lastRoute = null;
    itineraryEpoch++;
    panel = openItineraryPanel(panelLabels(), {
        onChange: (next, isOriginMissing) => {
            waypoints = next;
            // The drawn route describes an itinerary that no longer exists.
            lastRoute = null;
            itineraryEpoch++;
            clearRoute();
            showStopPins(next, isOriginMissing);
        },
        onCompute: (next) => {
            void compute(next);
        },
        onExport: () => {
            if (lastRoute) exportItinerary(lastRoute, waypoints);
        },
        onUseMyPosition: () => {
            void useMyPosition();
        },
        onClose: () => {
            stopPicking();
        },
        onPickOnMap: () => {
            if (picking) stopPicking();
            else startPicking();
        },
        ...modeHandler(),
        // 🛑 The handler is provided ONLY when guidance is reachable, and
        // its absence is the guard: the panel then creates no button. See `guidanceHandler`.
        ...guidanceHandler(),
    });
    return panel;
}

/**
 * The mode selector, when the profile offers a choice.
 *
 * ⚠️ Omitted below two modes, like the guidance handler: a selector of one changes nothing.
 *
 * @returns An object carrying `modes`, or an empty one.
 */
function modeHandler(): Pick<PanelHandlers, "modes"> {
    const offered = offeredModes();
    if (offered.length < 2) return {};
    return {
        modes: {
            offered,
            selected: currentMode(),
            onSelect: (mode) => {
                pickedMode = mode;
            },
        },
    };
}

/**
 * The guidance handler, when guidance can be reached at all.
 *
 * ⚠️ The handler is OMITTED rather than supplied-and-disabled when guidance is absent. A
 * disabled button says "this exists but not for you", which is false: an integrator who did
 * not install the plugin has no such feature at all, and offering its greyed-out shape invites
 * them to look for a setting that does not exist.
 *
 * @returns An object carrying `onStartGuidance`, or an empty one.
 */
function guidanceHandler(): { onStartGuidance?: () => void } {
    if (!isGuidanceReachable()) return {};
    return {
        onStartGuidance: () =>
            unawaited(startGuidance(), "The guidance", () => panel?.showFailure("refused")),
    };
}

/**
 * Loads guidance if needed, then hands it the computed route.
 *
 * ⚠️ The two functions handed over are CLOSURES over this module's own provider and codec.
 * `navigation` imports only TYPES from this package, so it can obtain neither — and putting
 * them on `GeoLeaf.Routing` would grow the public surface by two exports whose only consumer
 * is one call site.
 *
 * @returns Nothing. Failures are reported through the panel, never thrown: a guidance session
 *          that could not start is an outcome the user must be told about, not an exception
 *          that takes the map with it.
 */
async function startGuidance(): Promise<void> {
    if (!lastRoute) return;
    const nav = await loadGuidance();
    if (!nav) {
        panel?.showFailure("refused");
        return;
    }
    // The mode of the route being followed: one picked in the panel later is for the next route.
    const mode = currentMode();
    nav.start(lastRoute, decodePolyline(lastRoute.geometry, POLYLINE_PRECISION), {
        recompute: async (from, remaining): Promise<RouteOutcome> => {
            // Same call shape as `compute` — a provider created on demand,
            // never captured: the configuration may have changed between the
            // initial computation and a recompute an hour later.
            const provider = createProvider();
            if (!provider) return { ok: false, reason: "refused" };
            const asked = itineraryEpoch;
            const stops = [{ coordinates: from }, ...remaining];
            // ⚠️ The gaps are closed, and a leg without a path is NOT drawn straight, unlike a
            // first computation: the route being followed is better than a line to the arrival.
            let answer: RouteOutcome;
            try {
                answer = await askEngine(provider, requestFor(stops, mode));
            } catch (err) {
                // Same protection as a first computation: guidance does not catch, and a
                // rejection would have it ask again at every position, with nothing said.
                Log.warn("[GeoLeaf.Routing] The recomputation failed:", err);
                answer = { ok: false, reason: "malformed" };
            }
            const outcome: RouteOutcome = answer.ok
                ? { ok: true, route: closeGaps(answer.route, stops) }
                : answer;
            // 🛑 The guidance adopts the new route — and the map must show it: published through
            // the core's seam like the first one. Without it the driver followed a line the map
            // did not draw, under the one they had just left. Neither the panel nor the framing:
            // the panel is closed, and the follow camera holds the view.
            // ⚠️ Not if the itinerary changed while the answer flew: drawn, a line from the old
            // position came back over an edited list, and kept, guidance would restart on it.
            if (outcome.ok && asked === itineraryEpoch) {
                lastRoute = outcome.route;
                publishRoute(outcome.route);
            }
            return outcome;
        },
        decodeGeometry: (geometry) => decodePolyline(geometry, POLYLINE_PRECISION),
    });
    panel?.close();
}

/**
 * Adds the user's position as the ORIGIN of the current itinerary, and computes it when it then
 * leads somewhere.
 *
 * ⚠️ Prepended, not appended: "your position" is where the journey starts. Appending it would
 * make the user their own destination, which is a route of length zero and reads as a bug.
 *
 * ⚠️ NOT exported: the panel button is how this is reached, and nothing has asked for a
 * programmatic entry. Advertising one "in case" is how a surface grows methods nobody calls and
 * nobody can remove later without a major.
 *
 * ⚠️ Asynchronous: the core's GPS is switched on when it is off, and a first fix is waited for.
 * A press while one is awaited is ignored — two requests would add the position twice. The
 * waypoints are read when the fix ARRIVES, not when the button was pressed: the user may have
 * edited the list meanwhile.
 *
 * @returns Whether a position was available.
 */
async function useMyPosition(): Promise<boolean> {
    if (seekingPosition) return false;
    seekingPosition = true;
    try {
        const res = await originFromUserPosition(tLabel("routing.origin.you"));
        if (!res.ok) {
            fail(`origin-${res.reason}` as const);
            return false;
        }
        const next = [res.waypoint, ...waypoints.filter((w) => w.name !== res.waypoint.name)];
        panel?.setWaypoints(next);
        if (isRoutable(next)) void compute(next);
        return true;
    } catch (err) {
        Log.warn("[GeoLeaf.Routing] The position could not be asked for:", err);
        fail("origin-unavailable");
        return false;
    } finally {
        seekingPosition = false;
    }
}

/**
 * The itinerary whose computation is in flight, by its epoch, or `null`.
 *
 * 🛑 **The re-entrance guard.** Editing the list recomputes nothing — `compute()` is reached from
 * the compute button alone. What DOES fire three requests is pressing that button three times: it
 * is disabled on an unroutable itinerary, and while an answer is awaited.
 *
 * ⚠️ The epoch and not a flag: a list edited meanwhile is another itinerary, whose computation
 * must start — the answer in flight is for the previous one and will be dropped.
 *
 * ⚠️ Not a debounce timer either. A timer would DELAY an explicit press, which is the one gesture
 * a user is entitled to see answered immediately.
 */
let computing: number | null = null;

/**
 * Asks the configured engine and publishes what comes back.
 *
 * ⚠️ Never rejects: its callers do not wait for it, so whatever throws on the way is said in the
 * panel and logged.
 *
 * @param next The itinerary to compute.
 */
async function compute(next: readonly Waypoint[]): Promise<void> {
    try {
        await computeAndShow(next);
    } catch (err) {
        Log.warn("[GeoLeaf.Routing] The route could not be shown:", err);
        fail("malformed");
    }
}

/**
 * What {@link compute} does, without its safety net.
 *
 * @param next The itinerary to compute.
 */
async function computeAndShow(next: readonly Waypoint[]): Promise<void> {
    const asked = itineraryEpoch;
    if (computing === asked) return;

    const request = requestFor(next, currentMode());
    // ⚠️ Read BEFORE the guard is set, so a cache hit does not leave it raised on a path that
    // never clears it. A hit costs no request and no quota, which is the whole point.
    const cached = cachedRoute(request);
    if (cached) {
        show(cached);
        return;
    }

    const provider = createProvider();
    // `refused` covers both "no adapter for this id" and "the endpoint was not accepted" —
    // the two the factory answers `null` for, and both a configuration problem.
    if (!provider) {
        fail("refused");
        return;
    }

    computing = asked;
    panel?.setComputing(true);
    let outcome: RouteOutcome;
    try {
        outcome = await computeRoute(provider, request);
    } catch (err) {
        // An adapter that throws answered something it could not read.
        Log.warn("[GeoLeaf.Routing] The route computation failed:", err);
        outcome = { ok: false, reason: "malformed" };
    } finally {
        // `finally`, so a provider that throws does not leave the button dead for the rest of the
        // session. ⚠️ Unless another itinerary is being computed by now: the button is its own.
        if (computing === asked) {
            computing = null;
            panel?.setComputing(false);
        }
    }

    // ⚠️ Only a SUCCESS is remembered. Caching a refusal would make a transient network failure
    // permanent for the rest of the session, with a retry that never leaves the page.
    if (outcome.ok) rememberRoute(request, outcome.route);
    // The list or the mode changed while the answer flew: it describes nothing on screen.
    if (asked !== itineraryEpoch) return;
    if (!outcome.ok) {
        fail(outcome.reason);
        return;
    }
    show(outcome.route);
}

/**
 * Draws a computed route and tells the panel about it.
 *
 * @param route The route.
 */
function show(route: RouteResult): void {
    lastRoute = route;
    panel?.setRoute(route);
    exportItinerary(route, waypoints, true);
    const published = publishRoute(route);
    // 🛑 A route that computed but could not be drawn is NOT a success to stay silent about: the
    // user asked for a line on a map and there is none. The panel says which of the two failed.
    if (!published.ok) {
        panel?.showFailure("no-layer");
        return;
    }
    // ⚠️ Framed only AFTER a successful publication, and only when the route is not already on
    // screen. Moving the map for a line that was not drawn would leave someone looking at an empty
    // frame that just moved to show them nothing.
    fitRouteIfOutOfView(route);
    // Straight from end to end, the engine found no road at all: most often, a place it does not cover.
    const straight = (route.directSections ?? []).filter((section) => section.whole);
    if (isRoutable(route.waypoints) && straight.length === route.legs.length) {
        getUINotifications()?.warning(tLabel("routing.error.notCovered"));
    }
}
