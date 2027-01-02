/*!
 * @geoleaf-plugins/navigation — Guidance runtime
 *
 * Ties the position watch, the projection, the progress, the off-route detector and the state
 * machine into one object that follows a route.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import { Log } from "@geoleaf/host-runtime";
import type { RouteFailure, RouteResult, Waypoint } from "@geoleaf-plugins/routing";
import type {
    GuidanceRuntime,
    GuidanceListener,
    PositionFailure,
    PositionFailureListener,
    GuidanceViewListener,
} from "../guidance-contract.js";
import { snapToTrack, type Position, type RouteTrack, type SnapResult } from "./snap.js";
import {
    adopt,
    continueToNextLeg,
    emptySession,
    followTheirWay,
    noteHeldStop,
    releaseAnchor,
    releaseLeftStop,
    type GuidanceDeps,
    type GuidanceOptions,
    type GuidanceSession,
} from "./guidance-session.js";
import { computeProgress } from "./progress.js";
import { nextManeuver } from "./maneuver.js";
import { resolveHeading } from "./heading.js";
import { OffRouteDetector } from "./off-route.js";
import { GuidanceMachine } from "./state-machine.js";
import { startGeoWatch, type GeoFix } from "../platform/geo.js";
import { onNetworkReturn } from "../platform/network.js";

export type { GuidanceConfig } from "./guidance-session.js";

/**
 * ## 🛑 Why "out of coverage" is discovered by TRYING, not by asking
 *
 * The requirement says a recomputation happens "in network coverage". The obvious reading is
 * to consult `navigator.onLine` and skip the attempt when it says no. That reading is wrong
 * twice over.
 *
 * First, `onLine` reports whether a link exists, not whether anything answers: a captive
 * portal, a dead provider and a phone showing one bar all read as online. Second, the routing
 * model already names `network` and `timeout` among its six failure reasons — the answer is
 * a normal, expected outcome, not an exception to be predicted.
 *
 * So the runtime attempts the recomputation and **backs off when it fails**, doubling the wait
 * so a long tunnel costs a handful of attempts rather than one per fix. That also covers the
 * case coverage detection cannot: a provider that is reachable and broken.
 *
 * ⚠️ And when the recomputation fails, **guidance continues on the route it already has.**
 * That is not a fallback invented here: the offline-computation module was withdrawn at v1.0.0
 * of the specification, and what replaced it is exactly "guide out of coverage along a route
 * prepared in coverage". A runtime that stopped guiding when it could not re-route would
 * discard the one thing the design says to keep.
 *
 * ## Why the caller supplies both `recompute` and `decodeGeometry`
 *
 * Both need `@geoleaf-plugins/routing` as a VALUE — a provider to call, a polyline decoder to
 * run. This package imports only types from it, which is what keeps the first plugin-to-plugin
 * edge in the repository inert. Injecting them moves the dependency to the caller, which
 * already holds both.
 */

/**
 * The position watch's failures, announced on a change only: a sensor that keeps refusing reports
 * at every attempt, and a status line rewritten each time would be read out again and again.
 *
 * @returns What announces a reason (or `null`, its end), and what subscribes to it.
 */
function positionFailureChannel(): {
    announce(reason: PositionFailure | null): void;
    subscribe(listener: PositionFailureListener): () => void;
} {
    const listeners = new Set<PositionFailureListener>();
    const fan = fanOut(listeners);
    let current: PositionFailure | null = null;
    return {
        announce(reason) {
            if (reason === current) return;
            current = reason;
            fan(reason);
        },
        subscribe(listener) {
            listeners.add(listener);
            return () => listeners.delete(listener);
        },
    };
}

/**
 * A one-way emitter over a set of listeners.
 *
 * 🛑 **A listener that throws must not take the others down, nor the next fix with them.** These
 * listeners are an integrator's progress handler, a banner and a camera — the last two being
 * exactly what throws on a map torn down underneath a running session. Letting one of them turn
 * a rendering bug into a guidance outage is the wrong trade in a moving car.
 *
 * ⚠️ The failure is swallowed rather than reported, and that is a real cost: a handler that
 * throws on every sample does so silently. It is accepted because the alternative — logging on
 * each fix — writes a line per second for the length of a journey, which is how a log stops
 * being read at all.
 *
 * @param listeners The set to fan out to. Held by reference, so subscriptions taken after this
 *                  call are seen.
 * @returns The emit function.
 */
function fanOut<T>(listeners: ReadonlySet<(value: T) => void>): (value: T) => void {
    return (value: T): void => {
        for (const listener of listeners) {
            try {
                listener(value);
            } catch {
                // See the note above: containment is the point.
            }
        }
    };
}

/** A new route and its line, or why there is none. */
type Recomputed =
    | { readonly ok: true; readonly route: RouteResult; readonly line: readonly Position[] }
    | { readonly ok: false; readonly reason: RouteFailure };

/** Whether a position exists; a longitude may run past ±180, up to a full turn. */
function isPlace([lon, lat]: Position): boolean {
    return Math.abs(lon) <= 360 && Math.abs(lat) <= 90;
}

/**
 * Asks for a new route and reads its line. Never rejects: nobody waits for it, and a failure that
 * went unnoted would have it asked again at every position.
 *
 * @param session  The session.
 * @param deps     The pipeline's collaborators.
 * @param at       Where the user is now, and the leg being travelled.
 * @returns `null` when the guidance it was for is over; otherwise the route, or the failure — `malformed` for an engine that throws, and for a line with
 *          a position off the Earth, which nobody could be guided along.
 */
async function askAgain(
    session: GuidanceSession,
    deps: GuidanceDeps,
    { from, legIndex }: { readonly from: Position; readonly legIndex: number }
): Promise<Recomputed | null> {
    const route = session.route;
    if (!route) return null;
    try {
        const outcome = await deps.options.recompute(from, remainingWaypoints(route, legIndex));
        // 🛑 Stopped — or restarted on another route — while the answer flew: what it brings is
        // about a guidance that is over. Adopted, it called `machine.start()` after `stop()`, and
        // guidance ran again with nothing on screen to stop it.
        if (session.route !== route) return null;
        if (!outcome.ok) return outcome;
        const line = deps.options.decodeGeometry(outcome.route.geometry);
        if (line.every(isPlace)) return { ok: true, route: outcome.route, line };
    } catch (err) {
        Log.warn("[GeoLeaf.Navigation] The recomputation failed:", err);
        if (session.route !== route) return null;
    }
    return { ok: false, reason: "malformed" };
}

/**
 * Asks for a new route, once, and adopts it if one comes back.
 *
 * @param session  The session.
 * @param deps     The pipeline's collaborators.
 * @param from     Where the user is now — the recomputation starts here, not at the origin,
 *                 which is the whole point of an automatic re-route.
 * @param legIndex The leg being travelled, which decides what still remains.
 * @returns Whether a new route was adopted.
 */
async function attemptRecompute(
    session: GuidanceSession,
    deps: GuidanceDeps,
    from: Position,
    legIndex: number
): Promise<boolean> {
    if (session.recomputing || !session.route) return false;
    session.recomputing = true;
    try {
        const outcome = await askAgain(session, deps, { from, legIndex });
        if (!outcome) return false;
        if (outcome.ok) {
            adopt(session, deps, outcome.route, outcome.line);
            deps.machine.start();
            session.backoff = deps.options.config.retryAfterFixes;
            session.lastFailure = null;
            return true;
        } else {
            // Out of coverage, provider down, or nothing routable from here. Guidance keeps
            // following the route it has — see the note at the top of this file.
            //
            // ⚠️ The reason is KEPT and emitted: "off route" and "off route,
            // and I cannot recompute for lack of network" are the same state
            // on screen without it — and they call for opposite moves from the
            // driver: wait, or turn around.
            session.lastFailure = outcome.reason;
            session.cooldown = session.backoff;
            session.backoff = Math.min(session.backoff * 2, deps.options.config.maxRetryFixes);
            return false;
        }
    } finally {
        session.recomputing = false;
    }
}

/**
 * Projects a fix onto the line being followed.
 *
 * @param session The session.
 * @param track   Its line.
 * @param fix     Where the user is.
 * @param elapsed Seconds since the previous fix, or `null`.
 * @returns Where the fix falls, or `null` on a line too short to project onto.
 */
function project(
    session: GuidanceSession,
    track: RouteTrack,
    fix: Position,
    elapsed: number | null
): SnapResult | null {
    return session.circuit
        ? session.circuit.locate(fix, session.anchor, elapsed)
        : snapToTrack(track, fix, session.anchor, elapsed);
}

/**
 * The heading to show for a fix.
 *
 * @param session The session, before this fix is recorded in it.
 * @param fix     The fix.
 * @param snapped Its projection.
 * @param strayed Whether the user is off a circuit.
 * @returns Degrees clockwise from north, or `null`.
 */
function headingOf(
    session: GuidanceSession,
    fix: GeoFix,
    snapped: SnapResult,
    strayed: boolean
): number | null {
    // The heading is resolved from the PROJECTED positions, and `travelled` is measured ALONG
    // the line rather than as the straight-line gap: on a bend the two differ, and the one that
    // says whether a fallback bearing is meaningful is the distance actually covered.
    // ⚠️ `session.anchor` cannot serve here — it was overwritten with THIS fix eight lines
    // above, so the difference would be zero on every sample and the fallback would never fire.
    const travelled =
        session.lastAlong === null ? 0 : Math.abs(snapped.distanceAlong - session.lastAlong);
    // Off a circuit, the projection slides along the circuit, not the way the walker goes.
    const previous = strayed ? null : session.lastProjected;
    return resolveHeading(fix.heading, previous, snapped.position, travelled);
}

/**
 * Beyond this distance, a user who never reached the line is not on their way along it. METRES.
 *
 * A device that is still — a computer, a route planned from another country — gives one fix and no
 * more: projected onto the line, it put the arrow on a road the user is not on, for good.
 */
const FAR_METRES = 5000;

/**
 * Whether a fix is too far from a line never reached yet. It is then said, and drawn nowhere; an
 * engine is asked for a way from there, and the same fix is followed if one comes.
 */
function isOutOfReach(
    session: GuidanceSession,
    deps: GuidanceDeps,
    { fix, metres }: { readonly fix: GeoFix; readonly metres: number }
): boolean {
    if (session.hasJoined || metres <= FAR_METRES) {
        session.hasJoined = true;
        return false;
    }
    deps.positionFailure("far");
    if (session.cooldown > 0) session.cooldown -= 1;
    else if (!session.circuit) {
        void attemptRecompute(session, deps, fix.position, 0).then((isAdopted) => {
            if (!isAdopted) return;
            // Once: a route that still starts far away would be asked for again, without end.
            session.hasJoined = true;
            processFix(session, deps, fix);
        });
    }
    return true;
}

/**
 * One measured fix, all the way through.
 *
 * @param session The session.
 * @param deps    The pipeline's collaborators.
 * @param fix     What the platform reported.
 */
function processFix(session: GuidanceSession, deps: GuidanceDeps, fix: GeoFix): void {
    followTheirWay(session, deps, fix.position);
    const { route, track, circuit } = session;
    if (!route || !track) return;
    const elapsed =
        session.lastTimestamp === null ? null : (fix.timestamp - session.lastTimestamp) / 1000;
    const snapped = project(session, track, fix.position, elapsed);
    if (!snapped || isOutOfReach(session, deps, { fix, metres: snapped.distanceToLine })) return;
    // A fix that can be followed is the end of any failure of the position.
    deps.positionFailure(null);
    session.lastTimestamp = fix.timestamp;

    const verdict = deps.detector.accept(snapped.distanceToLine);
    // The anchor is kept only while the user is on the line: off it the projection is
    // meaningless, and freezing the anchor would leave it behind for the whole excursion.
    session.anchor = verdict.off ? null : snapped.distanceAlong;

    const progress = computeProgress(route, snapped.distanceAlong, track.length);
    releaseLeftStop(session, deps, fix.position);
    const circuitFix = { raw: fix.position, snapped, off: verdict.off };
    const mayArrive = circuit?.mayArrive(circuitFix) ?? true;
    const state = deps.machine.accept({
        off: verdict.off,
        legIndex: progress.legIndex,
        legDistanceRemaining: mayArrive ? progress.legDistanceRemaining : Infinity,
        isFinalLeg: progress.legIndex === route.legs.length - 1,
    });
    noteHeldStop(session, state, snapped.position, progress.legIndex);

    // ⚠️ `stepIndex` was a literal `0` here until the interface was wired, at both emit sites.
    // A field that is always zero is indistinguishable from a field nobody reads — right up to
    // the moment something does.
    const ahead = nextManeuver(
        route.legs[progress.legIndex],
        progress.legDistanceTravelled,
        progress.legDistanceTravelled + progress.legDistanceRemaining
    );

    deps.emit({
        state,
        legIndex: progress.legIndex,
        stepIndex: ahead.stepIndex,
        distanceRemaining: progress.distanceRemaining,
        durationRemaining: progress.durationRemaining,
        offRouteDistance: snapped.distanceToLine,
        // ⚠️ Omitted rather than `null` when there is nothing to report: the
        // field is optional, and `rerouteFailure: null` in a sample reads
        // "there was a failure, with no cause" — which is not the state of a
        // guidance following its route.
        ...(session.lastFailure ? { rerouteFailure: session.lastFailure } : {}),
    });

    const strayed = circuit !== null && verdict.off;
    deps.emitView({
        step: ahead.step,
        distanceToManeuver: ahead.distanceToManeuver,
        position: strayed ? fix.position : snapped.position,
        heading: headingOf(session, fix, snapped, strayed),
        elapsedSeconds: elapsed,
        state,
        finalLeg: progress.legIndex === route.legs.length - 1,
        ...(circuit ? { circuit: circuit.progress(circuitFix) } : {}),
        ...(session.lastFailure ? { rerouteFailure: session.lastFailure } : {}),
    });

    // Recorded AFTER both emissions, so a listener that throws cannot leave the session with a
    // previous position from a fix it never saw.
    session.lastProjected = snapped.position;
    session.lastAlong = snapped.distanceAlong;

    if (session.cooldown > 0) session.cooldown -= 1;
    // Off a circuit, the way back is the circuit: no engine is asked.
    if (!circuit && state === "rerouting" && session.cooldown === 0) {
        const leg = Math.max(progress.legIndex, session.nextLeg);
        void attemptRecompute(session, deps, fix.position, leg);
    }
}

/**
 * Creates a guidance runtime.
 *
 * @param options Thresholds and the two functions this package cannot supply itself.
 * @returns The runtime.
 */
export function createGuidanceRuntime(options: GuidanceOptions): GuidanceRuntime {
    const cfg = options.config;
    const doc = options.doc ?? globalThis.document;
    const listeners = new Set<GuidanceListener>();
    const viewListeners = new Set<GuidanceViewListener>();
    const failure = positionFailureChannel();

    const session = emptySession(cfg.retryAfterFixes);
    const deps: GuidanceDeps = {
        options,
        detector: new OffRouteDetector({
            thresholdMetres: cfg.offRouteThresholdMetres,
            confirmExit: cfg.confirmExit,
            confirmReturn: cfg.confirmReturn,
        }),
        machine: new GuidanceMachine({ arrivalRadiusMetres: cfg.arrivalRadiusMetres }),
        emit: fanOut(listeners),
        emitView: fanOut(viewListeners),
        positionFailure: failure.announce,
    };

    let stopWatch: (() => void) | null = null;
    let stopNetwork: (() => void) | null = null;

    /**
     * The network is back: retry at the NEXT fix, not later.
     *
     * 🛑 It is a HINT, not a predicate. The runtime never asks
     * `navigator.onLine` whether to try — it tries and reads the answer. What
     * the event brings is "something just changed", hence shorten the wait. A
     * false positive costs one request that will fail; a false negative would
     * have cost a whole wait while the network was back — and it is the only
     * one of the two the user feels, sitting at a junction waiting for a route.
     *
     * ⚠️ The backoff is NOT reset to its floor: if the network flaps,
     * resetting at each toggle would give back exactly the bursts the backoff
     * exists to avoid. Only the CURRENT wait is cancelled.
     */
    const onBackOnline = (): void => {
        session.cooldown = 0;
    };

    /** Drops to `idle` and forgets, so the next fix re-projects. The resume rule. */
    const onVisibility = (): void => {
        if (doc?.visibilityState === "hidden") {
            deps.machine.suspend();
            releaseAnchor(session);
        }
    };

    return {
        get state() {
            return deps.machine.state;
        },

        start(route: RouteResult, line: readonly (readonly [number, number])[]): void {
            this.stop();
            adopt(session, deps, route, line);
            deps.machine.start();
            session.backoff = cfg.retryAfterFixes;
            session.cooldown = 0;
            doc?.addEventListener("visibilitychange", onVisibility);
            stopNetwork = onNetworkReturn(onBackOnline);
            stopWatch = startGeoWatch({
                onFix: (fix) => processFix(session, deps, fix),
                onFailure: (reason) => {
                    // 🛑 SAID, and not only sampled: the zeros below are indistinguishable from
                    // a fix, and the reason the platform gave reached no screen.
                    deps.positionFailure(reason);
                    // A refused or unavailable sensor is reported through the samples, not
                    // thrown: the interface must be able to say "waiting for a position"
                    // rather than lose the panel it was drawing.
                    deps.emit({
                        state: deps.machine.state,
                        legIndex: 0,
                        // Zero here is a FACT, not the placeholder the fix path used to carry:
                        // no position was measured, so no step is known. The interface reads
                        // the state, not the indices, on this sample.
                        stepIndex: 0,
                        distanceRemaining: 0,
                        durationRemaining: 0,
                        offRouteDistance: 0,
                    });
                },
            });
        },

        stop(): void {
            stopWatch?.();
            stopWatch = null;
            stopNetwork?.();
            stopNetwork = null;
            doc?.removeEventListener("visibilitychange", onVisibility);
            deps.machine.stop();
            deps.detector.reset();
            releaseAnchor(session);
            session.route = null;
            session.track = null;
            session.circuit = null;
            session.lastFailure = null;
            session.hasJoined = false;
            session.heldAt = null;
            session.nextLeg = 0;
            deps.positionFailure(null);
        },

        continueToNextLeg(): void {
            continueToNextLeg(session, deps);
        },

        onProgress(listener: GuidanceListener): () => void {
            listeners.add(listener);
            return () => listeners.delete(listener);
        },

        onView(listener: GuidanceViewListener): () => void {
            viewListeners.add(listener);
            return () => viewListeners.delete(listener);
        },

        onPositionFailure: failure.subscribe,
    };
}

/**
 * The stops not yet reached.
 *
 * ⚠️ Derived from the LEG INDEX, never stored — same reason as the step number in
 * `composition.ts`: a stored "next stop" survives a recomputation that changed how many stops
 * there are, and then points at the wrong one with nothing to explain it.
 *
 * 🛑 And it must be the leg index, not a constant offset. Leg *i* runs from waypoint *i* to
 * waypoint *i + 1*, so what remains from leg *i* is `waypoints[i + 1…]`. Slicing from 1 —
 * "everything but the origin" — is right only on the first leg, and silently re-routes a
 * driver on their third stop back through the second.
 *
 * @param route    The route being followed.
 * @param legIndex The leg currently being travelled.
 * @returns The remaining stops, in travel order. Never empty: a recomputation with no
 *          destination is not a request a provider can answer, so the last stop is kept even
 *          if the index has run past it.
 */
function remainingWaypoints(route: RouteResult, legIndex: number): readonly Waypoint[] {
    const rest = route.waypoints.slice(legIndex + 1);
    return rest.length > 0 ? rest : route.waypoints.slice(-1);
}
