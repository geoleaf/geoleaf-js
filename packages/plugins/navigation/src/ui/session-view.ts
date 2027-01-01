/*!
 * @geoleaf-plugins/navigation — What a session draws
 *
 * Puts the banner on the map and the camera under the driver, for as long as guidance runs.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import { getGeoLeaf, getNativeMap, tLabel } from "@geoleaf/host-runtime";
import type {
    GuidanceView,
    GuidanceViewListener,
    PositionFailureListener,
} from "../guidance-contract.js";
import { createManeuverBanner, type ManeuverBanner } from "./maneuver-banner.js";
import { createCircuitBanner } from "./circuit-banner.js";
import { createClimbReader } from "../engine/climb-ahead.js";
import type { CircuitElevation } from "../elevation.js";
import { showElevationCredit } from "./elevation-credit.js";
import { maneuverLabel, formatApproachDistance } from "./maneuver-labels.js";
import { createFollowCamera, type CameraOptions } from "./camera.js";
import { showSessionNotice, removeSessionNotice } from "./session-notice.js";
import { enterImmersive, exitImmersive } from "./immersive.js";
import { createPositionArrow, type PositionArrow } from "./position-arrow.js";
import { createSessionControls, type SessionControls } from "./session-controls.js";
import { makeBuildingsSeeThrough } from "./see-through-buildings.js";
import { watchCreditClearance } from "./credit-clearance.js";
import { createAnnouncer, type Announcer, type AnnouncerOptions } from "./announcer.js";

/**
 * ## 🛑 Why this file exists, and what its absence cost
 *
 * `maneuver-banner.ts`, `maneuver-labels.ts` and `camera.ts` were written, tested, typed and
 * published — and **nothing imported them**. Not the session, not the façade, not a host: the
 * manifest exposes a single entry point, so no subpath could reach them either. A guidance
 * session ran the whole engine and drew nothing.
 *
 * Three instruments were green on that. The end-to-end suite asserts on `state.guiding` and
 * `r.states` and never queries the DOM, so its oracle could not tell "guidance works" from
 * "guidance works and shows nothing". Knip treats anything reachable from the manifest's
 * `exports` as used. And a closure-review task named *dead code, duplicates, code NOT WIRED*
 * was marked done. It was found by counting importers, which is the only one of the three
 * that could have found it.
 *
 * ## Why the drawing lives here and not in `session.ts`
 *
 * `session.ts` holds the one runtime a page may have, per `INV-FACADE`. Building DOM in it
 * would put a renderer inside the state module, and the next person looking for "what does a
 * session own" would have to read past a banner to find out.
 *
 * ## Why an anchor element rather than positioning the banner itself
 *
 * `maneuver-banner.ts` states, in its stylesheet, that it does not position itself — a plugin
 * that places itself absolutely lands under the toolbar of an integrator who moved theirs. The
 * container decides. This module IS that container: it owns the placement, the banner owns its
 * looks, and neither knows the other's business.
 */

/** A drawn session, for as long as it lasts. */
export interface SessionView {
    /** Removes the banner, hands the map back, and unsubscribes. Idempotent. */
    detach(): void;
    /** Whether the platform can speak — an interface should hide a toggle that does nothing. */
    readonly voiceAvailable: boolean;
    /** Whether announcements are currently allowed. */
    readonly voiceEnabled: boolean;
    /** Turns announcements on or off for this session. Silences what is already speaking. */
    setVoiceEnabled(on: boolean): void;
    /**
     * Gives the altitudes of the circuit, once they are known: the banner shows the climb from then
     * on, and the credit they require stays on the map until the session ends.
     */
    setElevation(elevation: CircuitElevation): void;
}

/** The slice of the runtime this needs. Named so a test can drive it without an engine. */
export interface ViewSource {
    /**
     * Subscribes to view samples.
     *
     * @param listener Called for every accepted fix.
     * @returns The unsubscribe function.
     */
    onView(listener: GuidanceViewListener): () => void;
    /**
     * Subscribes to the position watch's failures, and to their end.
     *
     * @param listener Called with the reason, then `null` when a fix comes back.
     * @returns The unsubscribe function.
     */
    onPositionFailure(listener: PositionFailureListener): () => void;
    /** Releases a hold at an intermediate stop. */
    continueToNextLeg(): void;
}

/** What a session follows. */
type GuidedLine = "route" | "circuit";

/** The map surface this needs — `getContainer`, as `editor` and `measure` already use it. */
interface ContainerCapableMap {
    getContainer(): HTMLElement;
}

/**
 * Where the top of the map faces, asked of the map adapter.
 *
 * @returns Degrees clockwise from north; `0` when no map answers.
 */
function mapBearing(): number {
    const map = getGeoLeaf()?.Core?.getMap?.() as { getBearing?(): number } | undefined;
    return map?.getBearing?.() ?? 0;
}

/**
 * The notice's texts, in the language of the interface.
 *
 * @param kind What is followed: on a trail, the highway code says nothing useful.
 * @returns What {@link showSessionNotice} writes.
 */
function noticeLabels(kind: GuidedLine): Parameters<typeof showSessionNotice>[0] {
    return {
        road: tLabel(`navigation.notice.${kind === "circuit" ? "path" : "road"}`, ""),
        background: tLabel("navigation.notice.background", ""),
        dismiss: tLabel("navigation.notice.dismiss", ""),
    };
}

/**
 * The session controls' texts, in the language of the interface.
 *
 * @returns What {@link createSessionControls} writes.
 */
function controlLabels(): Parameters<typeof createSessionControls>[0] {
    return {
        stop: tLabel("navigation.session.stop", ""),
        finish: tLabel("navigation.session.finish", ""),
        continue: tLabel("navigation.session.continue", ""),
        arrived: tLabel("navigation.session.arrived", ""),
        stopReached: tLabel("navigation.session.stopReached", ""),
        reroute: (reason) => tLabel(`navigation.reroute.${reason}`, ""),
        position: (reason) => tLabel(`navigation.position.${reason}`, ""),
        waiting: tLabel("navigation.position.waiting", ""),
        voice: tLabel("navigation.session.voice", ""),
    };
}

/** The banner of a circuit, with the climb once its altitudes are known. */
interface CircuitView {
    draw(view: GuidanceView): void;
    setElevation(elevation: CircuitElevation): void;
    destroy(): void;
}

type ClimbReader = ReturnType<typeof createClimbReader>;

/**
 * The part of the view only a circuit uses.
 *
 * @param anchor Where the banners are, or `null` without a map.
 * @returns What draws it.
 */
function createCircuitView(anchor: HTMLElement | null): CircuitView {
    const banner = createCircuitBanner();
    let readClimb: ClimbReader | null = null;
    let removeCredit = (): void => {};
    let last: GuidanceView | null = null;

    /** The climb, as long as one stands on the circuit. */
    function climbOn(circuit: GuidanceView["circuit"] | null): ReturnType<ClimbReader> | null {
        if (!circuit || circuit.wayBack || !readClimb) return null;
        return readClimb(circuit.travelled, circuit.remaining);
    }

    function draw(view: GuidanceView): void {
        last = view;
        // Placed by the first sample that needs it: a computed route never has a second banner.
        if (view.circuit && !banner.element.isConnected) anchor?.append(banner.element);
        // Once arrived, the status line says it: a distance left of zero would add nothing.
        const circuit = view.state === "arrived" ? null : (view.circuit ?? null);
        banner.update(
            circuit,
            // Where the camera is about to face; without a heading it does not turn.
            view.heading ?? mapBearing(),
            climbOn(circuit)
        );
    }

    return {
        draw,
        setElevation({ profile, credits }): void {
            readClimb = createClimbReader(profile);
            removeCredit();
            removeCredit = showElevationCredit(credits, anchor?.parentElement ?? null);
            // A walker at a standstill sends no fix: the banner would wait for the next step.
            if (last) draw(last);
        },
        destroy(): void {
            removeCredit();
            banner.destroy();
        },
    };
}

/**
 * Draws a running session: banner on the map, camera under the driver.
 *
 * @param source Where view samples come from — the guidance runtime.
 * @param camera How the follow camera frames the driver. Passed in rather than read here: the
 *               configuration is resolved once, in `session.ts`, so two readings cannot differ.
 * @param voice Starting state and distance for spoken announcements, resolved the same way.
 * @param onStop Ends the session: what the driver's stop button calls.
 * @param kind What is followed — a computed route, or a circuit of the map.
 * @returns The attached view. Detaching is safe to call more than once, and safe to call when
 *          nothing attached: a session must be able to end even if the map went away first.
 */
export function attachSessionView(
    source: ViewSource,
    camera: CameraOptions,
    voice: AnnouncerOptions,
    onStop: () => void,
    kind: GuidedLine = "route"
): SessionView {
    const banner = createManeuverBanner({
        maneuver: (maneuver, modifier) => maneuverLabel(maneuver, modifier),
        distance: (metres) =>
            formatApproachDistance(
                metres,
                tLabel("navigation.unit.metres", "m"),
                tLabel("navigation.unit.kilometres", "km")
            ),
    });

    /** Where the focus was: the chrome leaves with it, and gets it back at the end. */
    const opener = document.activeElement;
    const anchor = mountAnchor(banner);
    const circuit = createCircuitView(anchor);
    const container = anchor?.parentElement ?? null;
    const followCamera = createFollowCamera(camera);
    const arrow: PositionArrow = createPositionArrow();
    // 🛑 The spoken half lives HERE and not in `session.ts`, and it is not a drawing exception:
    // it needs the same samples as the banner, at the same cadence, and it composes its sentence
    // from the same two label helpers. Putting it beside the state module would have meant a
    // second subscription to `onView` for data the view already holds.
    const announcer: Announcer = createAnnouncer(voice);
    const controls: SessionControls = createSessionControls(controlLabels(), {
        onStop,
        ...(announcer.available && {
            voice: {
                enabled: announcer.enabled,
                set: (on: boolean) => announcer.setEnabled(on),
            },
        }),
        onContinue: () => {
            source.continueToNextLeg();
            // ⚠️ Redrawn here: the samples follow the fixes, and a vehicle at a standstill
            // sends none, so the button would stay under the finger that pressed it.
            controls.update("navigating", undefined);
        },
    });

    // ⚠️ Placed beside the banner, in the container `mountAnchor` found: with no map there is
    // nowhere to put them, and a host driving guidance headless has `stop()` for itself.
    container?.append(controls.element);

    // The application chrome goes away for the length of the session. ⚠️ Asked for HERE rather
    // than by the caller: a session draws itself, and the interface it needs room for is the one
    // this module owns. Best-effort throughout — see `immersive.ts`.
    enterImmersive();

    // The route must be visible around the next corner, behind the basemap's 3D buildings.
    const restoreBuildings = makeBuildingsSeeThrough();
    // The buttons and the notice stay off the credits, which must be readable while driving too.
    const releaseCreditClearance = watchCreditClearance(container);

    // 🛑 Shown here rather than gated in front of `start()`: the position watch opens with the
    // session, so an acknowledgement that held it back would cost the first fix — the one that
    // places the driver on the route. The engine runs behind the notice.
    showSessionNotice(noticeLabels(kind), () => controls.focus());
    // The button that started the session went away with the chrome, and the focus with it: a
    // screen reader was left on an empty page. It goes to what the session shows first.
    if (!isShown(opener)) {
        document
            .querySelector<HTMLElement>(".gl-nav-notice__dismiss")
            ?.focus({ preventScroll: true });
    }

    const unsubscribe = source.onView((view: GuidanceView) => {
        const step = namedStep(view);
        banner.update({ step, distanceMetres: view.distanceToManeuver });
        circuit.draw(view);
        controls.update(view.state, view.rerouteFailure);
        followCamera.follow(view.position, view.heading, view.elapsedSeconds);
        // ⚠️ The arrow is fed the same position the camera centres on — the PROJECTED one, except
        // off a circuit. Using the raw fix on the line would make the driver's marker drift off the
        // line the map is holding under it — two truths about one position, a metre apart.
        arrow.update(view.position, view.heading);
        announcer.update(step, view.distanceToManeuver);
    });
    // 🛑 Refused, absent or silent: the guidance runs and draws nothing — the status line says why.
    const unsubscribeFailure = source.onPositionFailure((reason) =>
        controls.showPositionFailure(reason)
    );

    let detached = false;
    return {
        get voiceAvailable(): boolean {
            return announcer.available;
        },

        get voiceEnabled(): boolean {
            return announcer.enabled;
        },

        setVoiceEnabled(on: boolean): void {
            announcer.setEnabled(on);
            controls.showVoice(on);
        },

        setElevation(elevation): void {
            if (!detached) circuit.setElevation(elevation);
        },

        detach(): void {
            if (detached) return;
            detached = true;
            // ⚠️ Unsubscribing first is defensive ORDER, not a load-bearing one, and saying so
            // is the point: nothing can emit between two synchronous statements, so no sample
            // can slip in behind the release. A comment claiming it could would be a property
            // no test can see — which is how the rest of this file came to be needed.
            //
            // What IS load-bearing is that the subscription is dropped at all. A view that
            // stops drawing but keeps listening holds the banner, the camera and the closure
            // over them alive for every remaining fix of the page's life.
            const wasFocused = isInSession(document.activeElement);
            unsubscribe();
            unsubscribeFailure();
            banner.destroy();
            circuit.destroy();
            controls.destroy();
            arrow.destroy();
            // ⚠️ Before anything else that could take time: a session ending while a sentence is
            // in flight must stop instructing a driver about a route they have left.
            announcer.destroy();
            anchor?.remove();
            // ⚠️ The notice goes with the session it introduces. One that outlived it would warn
            // a driver about a guidance that ended twenty minutes ago.
            removeSessionNotice();
            // The chrome comes back with the session that took it.
            // ⚠️ Placed before `release()` for READING order, and saying so is the point: it is
            // NOT load-bearing. `exitFullscreen` is asynchronous, so the resize it causes lands
            // after both statements whichever way round they are written. An earlier draft of
            // this comment claimed the order protected the camera from a stale viewport — a
            // property no test can see, which is exactly what the note above warns about.
            exitImmersive();
            if (wasFocused) giveFocusBack(opener, container);
            // The basemap is the integrator's: its buildings get their opacity and place back.
            restoreBuildings();
            releaseCreditClearance();
            // The map goes back flat and north-up — the state a user expects to find it in,
            // not the one guidance happened to leave it in.
            followCamera.release();
        },
    };
}

/** Whether an element can hold the focus: the page's body is where a lost one falls. */
function isShown(el: Element | null): el is HTMLElement {
    return el instanceof HTMLElement && el !== document.body && el.getClientRects().length > 0;
}

/** Whether the focus is on what the session drew, or nowhere: it leaves with it. */
function isInSession(el: Element | null): boolean {
    return !el || el === document.body || el.closest(".gl-nav-notice, .gl-nav-controls") !== null;
}

/** Back to what started the session, else to the map: never to the top of the page. */
function giveFocusBack(opener: Element | null, container: HTMLElement | null): void {
    const target = isShown(opener)
        ? opener
        : container?.querySelector<HTMLElement>(".maplibregl-canvas");
    target?.focus({ preventScroll: true });
}

/**
 * The step as the driver must read it.
 *
 * ⚠️ Every engine ends each leg with an `arrive`. Before the last stop that word is false: read
 * "Arrivée" with half the journey left, a driver believes the route is over.
 *
 * @param view The view sample.
 * @returns The step, renamed when it ends an intermediate leg.
 */
function namedStep(view: GuidanceView): GuidanceView["step"] {
    const { step } = view;
    if (step?.maneuver !== "arrive" || view.finalLeg) return step;
    // 🛑 The SAME renamed object for the same step, fix after fix: the banner and the voice
    // tell a new manoeuvre by reference, and a fresh copy each fix was said again each fix.
    let renamed = _renamed.get(step);
    if (!renamed) _renamed.set(step, (renamed = { ...step, maneuver: "stop" }));
    return renamed;
}

/** Each intermediate `arrive`, renamed once. */
const _renamed = new WeakMap<
    NonNullable<GuidanceView["step"]>,
    NonNullable<GuidanceView["step"]>
>();

/**
 * Places the banner inside the map container.
 *
 * ⚠️ Returns `null` rather than throwing when there is no map. A guidance session that refused
 * to start because a container was missing would fail on exactly the setups where the engine
 * still works perfectly well — a headless test, a host that draws its own interface from
 * `onProgress`. The banner is what is lost, not the guidance.
 *
 * @param banner The banner to place.
 * @returns The anchor element, or `null` when no map container was found.
 */
function mountAnchor(banner: ManeuverBanner): HTMLElement | null {
    const container = getNativeMap<ContainerCapableMap>()?.getContainer?.();
    if (!container) return null;

    const anchor = document.createElement("div");
    anchor.className = "gl-nav-banner-anchor";
    anchor.append(banner.element);
    container.append(anchor);
    return anchor;
}
