/*!
 * @geoleaf-plugins/navigation — Guidance session
 *
 * What one guidance session holds, and the transitions that touch nothing else: adopting a
 * route, forgetting the anchor, holding a stop and leaving it. The runtime reads the fixes and
 * drives these; nothing here reads a sensor or asks for a route.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import type {
    RouteResult,
    RouteOutcome,
    RouteFailure,
    Waypoint,
    NavProgress,
    NavState,
} from "@geoleaf-plugins/routing";
import type { GuidanceView, PositionFailure } from "../guidance-contract.js";
import { buildTrack, haversine, type Position, type RouteTrack } from "./snap.js";
import { CircuitTracker } from "./circuit.js";
import type { OffRouteDetector } from "./off-route.js";
import type { GuidanceMachine } from "./state-machine.js";

/** Every threshold the runtime reads. No value is defaulted here — see the note below. */
export interface GuidanceConfig {
    /** Within this distance of a stop, the stop counts as reached. METRES. */
    readonly arrivalRadiusMetres: number;
    /** Beyond this distance from the line, a reading counts as off-route. METRES. */
    readonly offRouteThresholdMetres: number;
    /** Consecutive off readings needed to confirm a departure. */
    readonly confirmExit: number;
    /** Consecutive on readings needed to confirm a return. */
    readonly confirmReturn: number;
    /** Fixes to wait before the first retry after a failed recomputation. */
    readonly retryAfterFixes: number;
    /** Ceiling on the backoff, in fixes. */
    readonly maxRetryFixes: number;
}

/**
 * ⚠️ The defaults live in the profile schema, not here.
 *
 * A value written both in a schema and in code diverges from the schema without anything
 * turning red — the exact family of defect this project keeps finding. These are the values
 * the schema declares, repeated nowhere: the runtime refuses to run without being told.
 */
export interface GuidanceOptions {
    /** `circuit` for a line of the map, never recomputed. Absent, a computed route. */
    readonly kind?: "route" | "circuit";
    /** The thresholds. */
    readonly config: GuidanceConfig;
    /**
     * Recomputes a route from `from` through the remaining stops.
     *
     * @param from      Where the user is now.
     * @param remaining The stops not yet reached, in travel order.
     * @returns What the provider answered — including the named refusals.
     */
    recompute(from: Position, remaining: readonly Waypoint[]): Promise<RouteOutcome>;
    /**
     * Decodes a route geometry.
     *
     * @param geometry The encoded polyline a provider returned.
     * @returns The positions, in `[longitude, latitude]`.
     */
    decodeGeometry(geometry: string): readonly Position[];
    /** Told that a circuit is being walked from the end of its line to its start. */
    onTurnedRound?(): void;
    /** The document whose visibility drives the resume rule. Injected so a test can drive it. */
    readonly doc?: Document;
}

/**
 * Everything one guidance session holds.
 *
 * ⚠️ An explicit object rather than closure variables, and not only to keep the factory under
 * the line limit: it makes the per-fix pipeline a plain function of `(state, deps, fix)`, so
 * each step can be exercised without standing up a runtime — and so nothing can quietly read a
 * variable it was never handed.
 */
export interface GuidanceSession {
    route: RouteResult | null;
    track: RouteTrack | null;
    /** What following a circuit adds, or `null` on a computed route. */
    circuit: CircuitTracker | null;
    /** Distance along the line at the last accepted fix, or `null` when re-acquiring. */
    anchor: number | null;
    lastTimestamp: number | null;
    /**
     * The previously PROJECTED position, kept for the fallback bearing.
     *
     * ⚠️ The projected one and not the raw fix: two consecutive raw fixes on a straight road
     * can sit either side of the line, and the bearing between them points across the road
     * rather than along it. Projections lie on the line by construction, so the bearing
     * between two of them is the direction of travel.
     */
    lastProjected: Position | null;
    /** Distance along the line at the previous accepted fix, in METRES. */
    lastAlong: number | null;
    /** Fixes still to wait before another recomputation is attempted. */
    cooldown: number;
    /** How long the next wait will be, doubling on each failure. */
    backoff: number;
    recomputing: boolean;
    /** Whether a fix ever fell near the line. Until one does, a far one is not drawn on it. */
    hasJoined: boolean;
    /**
     * Why the last recomputation was refused, or `null`.
     *
     * ⚠️ Cleared as soon as a recompute succeeds. A reason outliving its cause
     * would leave a permanent warning under a guidance working again for twenty minutes.
     */
    lastFailure: RouteFailure | null;
    /** Where the user stood when the current stop was reached, or `null` when none is held. */
    heldAt: Position | null;
    /**
     * The leg in progress once a stop has been left, or `0`.
     *
     * ⚠️ The projection does not say it alone: someone leaving a stop off the line stays
     * projected on the leg they finished, and a recomputation from there would send them back to
     * the stop they have just served.
     */
    nextLeg: number;
}

/** What the pipeline needs besides the session. */
export interface GuidanceDeps {
    readonly options: GuidanceOptions;
    readonly detector: OffRouteDetector;
    readonly machine: GuidanceMachine;
    emit(progress: NavProgress): void;
    emitView(view: GuidanceView): void;
    /** Announces the position watch's failure, or its end (`null`). Only on a change. */
    positionFailure(reason: PositionFailure | null): void;
}

/**
 * A session with nothing to follow yet.
 *
 * @param backoff How many fixes a refused recomputation first waits.
 * @returns The session.
 */
export function emptySession(backoff: number): GuidanceSession {
    return {
        route: null,
        track: null,
        circuit: null,
        anchor: null,
        lastTimestamp: null,
        cooldown: 0,
        backoff,
        recomputing: false,
        hasJoined: false,
        lastFailure: null,
        lastProjected: null,
        lastAlong: null,
        heldAt: null,
        nextLeg: 0,
    };
}

/**
 * Forgets where the user was on the line.
 *
 * @param session The session.
 */
export function releaseAnchor(session: GuidanceSession): void {
    session.anchor = null;
    session.lastTimestamp = null;
    // ⚠️ The previous projection goes with the anchor. Keeping it would let the first fix
    // after a re-route derive a bearing between two points on DIFFERENT lines — a heading
    // pointing at where the user used to be going.
    session.lastProjected = null;
    session.lastAlong = null;
}

/**
 * Adopts a route and its decoded line.
 *
 * 🛑 Releases the anchor AND resets the detector, together, never one without the other. The
 * counters were accumulated against the OLD line and the anchor points into it; carrying
 * either into a route computed from the user's current position lets a departure confirmed on
 * the old geometry fire immediately on the new one — a route that re-routes forever.
 *
 * @param session The session.
 * @param deps    The pipeline's collaborators.
 * @param route   The route to follow.
 * @param line    Its geometry, decoded.
 */
export function adopt(
    session: GuidanceSession,
    deps: GuidanceDeps,
    route: RouteResult,
    line: readonly Position[]
): void {
    session.route = route;
    const track = buildTrack(line);
    const { offRouteThresholdMetres, arrivalRadiusMetres } = deps.options.config;
    session.track = track;
    session.circuit =
        deps.options.kind === "circuit"
            ? new CircuitTracker(track, offRouteThresholdMetres, arrivalRadiusMetres)
            : null;
    session.heldAt = null;
    session.nextLeg = 0;
    releaseAnchor(session);
    deps.detector.reset();
}

/**
 * Turns a circuit round when the walker sets off from the end of its line: what is left, the way
 * ahead and the arrival are then those of the way they walk.
 *
 * @param session The session.
 * @param deps    The pipeline's collaborators.
 * @param fix     Where the walker is.
 */
export function followTheirWay(session: GuidanceSession, deps: GuidanceDeps, fix: Position): void {
    const { route, track, circuit } = session;
    if (!route || !track || !circuit?.setsOffFromTheEnd(fix)) return;
    const waypoints = [...route.waypoints].reverse();
    adopt(session, deps, { ...route, waypoints }, [...track.line].reverse());
    deps.options.onTurnedRound?.();
}

/**
 * How far from a held stop, as a multiple of the arrival radius, the user has visibly left it.
 *
 * ⚠️ Well beyond the radius itself: GPS noise moves a parked vehicle by more than that. Above it,
 * someone parked at a delivery stays held, and someone who drove off without touching the screen
 * is released, which a button alone would never do: they cannot be asked to tap while driving.
 */
const LEFT_STOP_RADII = 3;

/**
 * Releases a stop the user has driven away from.
 *
 * @param session The session.
 * @param deps    The pipeline's collaborators.
 * @param fix     The current fix, raw: a position off the line counts as leaving.
 */
export function releaseLeftStop(session: GuidanceSession, deps: GuidanceDeps, fix: Position): void {
    if (session.heldAt === null) return;
    const leftAt = deps.options.config.arrivalRadiusMetres * LEFT_STOP_RADII;
    if (haversine(session.heldAt, fix) <= leftAt) return;
    continueToNextLeg(session, deps);
}

/**
 * Records where a stop began to hold, the first time it does.
 *
 * @param session  The session.
 * @param state    The state after this fix.
 * @param position The projected position.
 * @param legIndex The leg the stop ends.
 */
export function noteHeldStop(
    session: GuidanceSession,
    state: NavState,
    position: Position,
    legIndex: number
): void {
    if (state !== "waypoint-reached" || session.heldAt !== null) return;
    session.heldAt = position;
    session.nextLeg = legIndex + 1;
}

/**
 * Leaves the stop being held.
 *
 * @param session The session.
 * @param deps    The pipeline's collaborators.
 */
export function continueToNextLeg(session: GuidanceSession, deps: GuidanceDeps): void {
    if (deps.machine.state !== "waypoint-reached") return;
    deps.machine.continueToNextLeg();
    session.heldAt = null;
}
