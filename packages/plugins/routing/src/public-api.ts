/*!
 * @geoleaf-plugins/routing — Public API facade
 * © 2026 Mattieu Pottier — MIT License
 *
 * Façade only: exposes the plugin's public surface (INV-FACADE). Methods are
 * thin wrappers that delegate to internal modules — no business logic here.
 * https://geoleaf.dev
 */
import type { Feature } from "geojson";
import { getPluginConfig, type PluginConfig } from "./config.js";
import {
    registerProvider,
    registeredProviders,
    getProvider,
    type RouteProviderFactory,
    type ProviderIdentity,
} from "./provider.js";
import {
    addWaypoint,
    removeWaypoint,
    moveWaypoint,
    clearWaypoints,
    isRoutable,
    maxWaypoints,
    type CompositionResult,
} from "./composition.js";
import { legSummaries, type LegSummary } from "./legs.js";
import { publishRoute, clearRoute, routeFeatures, type PublishOutcome } from "./publish.js";
import type { EngineSettings, RouteResult, Waypoint } from "./model.js";
import { actionId, circuitActionId, gpxActionId } from "./entry-point.js";
import { currentItinerary, replaceItinerary } from "./itinerary.js";
import { setEngineSettings } from "./engine-settings.js";

/** The object mounted on `GeoLeaf.Routing`. */
export interface RoutingPublicApi {
    /** The merged `modules.routing` configuration. */
    getConfig(): PluginConfig;
    /**
     * Gives the engine's address and the query parameters every request must carry, for the
     * computations that follow. This is the door a key comes through: a profile is a served
     * file, so a key is never written in one.
     *
     * Replaces the previous settings WHOLE; `null` clears them. Validated whole or refused
     * whole: an address that is not `https://`, that cannot be read or that carries
     * credentials, a parameter that is not a string, and a parameter named `steps`, `overview`
     * or `geometries` — written by the OSRM adapter — are refused, and then nothing is applied.
     * So is a `query` that is not empty given without an `endpoint`: the parameters go to the
     * address given with them and to no other, never to the one a profile names. A refusal is
     * logged with the name of the field, never with its value.
     *
     * The settings survive an unmount of the application. They do not survive a reload.
     *
     * @returns `true` once applied, `false` when refused.
     */
    configure(settings: EngineSettings | null): boolean;
    /**
     * Registers a routing engine under `id`, so an integrator can plug one this package does
     * not know. Must run before the first route is asked for.
     */
    registerProvider(id: string, factory: RouteProviderFactory): void;
    /**
     * The active provider's identity and the credit its data requires.
     *
     * ⚠️ Answers for the CONFIGURED provider. To credit a route already on screen, read its own
     * `attribution` — a profile can be re-pointed while a computed route stays drawn.
     */
    getProvider(): ProviderIdentity | null;
    /** The engine ids currently registered. */
    listProviders(): string[];
    /**
     * The `actionId` a profile must declare on its `feature-info` action widget for the
     * "route to here" button to reach this plugin.
     *
     * Exposed because the profile and the plugin have to agree on this string EXACTLY, and a
     * typo produces a button that renders, clicks, and does nothing — with no error anywhere.
     */
    actionId(): string;
    /**
     * The `actionId` a profile must declare on the action widget of a LINE layer for its button to
     * start guidance along the line itself — no engine, no request.
     *
     * Declare it with `requiresPlugin: "routing"`, never `"navigation"`: guidance loads on demand,
     * and a button waiting for it to be loaded would never show.
     *
     * @since 1.2.0
     */
    circuitActionId(): string;
    /**
     * The `actionId` a profile must declare on the action widget of a LINE layer for its button to
     * save the line as a GPX file, with its altitudes when they are known.
     *
     * Declare it with `requiresPlugin: "routing"`, on the popup, the side panel or both.
     *
     * @since 3.2.0
     */
    gpxActionId(): string;

    // ── composition ──
    /** Appends a waypoint, or refuses with the reason and the configured cap. */
    addWaypoint(waypoints: readonly Waypoint[], waypoint: Waypoint): CompositionResult;
    /** Removes the waypoint at `index`. */
    removeWaypoint(waypoints: readonly Waypoint[], index: number): CompositionResult;
    /** Moves a waypoint — what a drag-and-drop in the step list performs. */
    moveWaypoint(waypoints: readonly Waypoint[], from: number, to: number): CompositionResult;
    /** Empties the itinerary. */
    clearWaypoints(): CompositionResult;
    /** Whether the list can be sent to a provider — two waypoints up. */
    isRoutable(waypoints: readonly Waypoint[]): boolean;
    /** The configured cap on the number of waypoints. */
    maxWaypoints(): number;

    // ── the itinerary of the panel ──
    /** The stops of the itinerary now, in travel order; empty when there is none. */
    getItinerary(): readonly Waypoint[];
    /**
     * Replaces the itinerary and computes its route, as « Calculate » does, without opening the
     * panel. An empty list clears the itinerary and its line.
     *
     * @returns Whether a route answers this list. A failure is also told to the user, as from the
     *   panel.
     * @example
     * await GeoLeaf.Routing.setItinerary([
     *     { coordinates: [-1.5536, 47.2184], name: "Nantes" },
     *     { coordinates: [-1.6778, 48.1173], name: "Rennes" },
     * ]);
     */
    setItinerary(stops: readonly Waypoint[]): Promise<boolean>;

    // ── reading a computed route ──
    /** One summary per leg, paired with the points it runs between. */
    legSummaries(route: RouteResult): LegSummary[];

    // ── map ──
    /** The GeoJSON a route renders as, without publishing it. */
    routeFeatures(route: RouteResult): Feature[];
    /** Publishes a route to the configured layer, through the core's seam. */
    publishRoute(route: RouteResult): PublishOutcome;
    /** Empties the route layer. */
    clearRoute(): PublishOutcome;
}

/**
 * Builds the object mounted on `GeoLeaf.Routing`.
 *
 * ⚠️ No `route()` member YET: a route is computed by the itinerary panel, from the provider the
 * profile configures, and a route computed elsewhere is displayed with `publishRoute()`. A method
 * advertised before its contract is fixed would be worse than an absent one — an integrator
 * reading `GeoLeaf.Routing.route` would find a function that answers nothing. Facade methods
 * delegate; they never hold logic (`check-facade-purity`).
 *
 * @returns The plugin's public surface.
 */
export function buildPublicApi(): RoutingPublicApi {
    return {
        getConfig: (): PluginConfig => getPluginConfig(),
        configure: (settings): boolean => setEngineSettings(settings),
        registerProvider: (id: string, factory: RouteProviderFactory): void =>
            registerProvider(id, factory),
        getProvider: (): ProviderIdentity | null => getProvider(),
        listProviders: (): string[] => registeredProviders(),
        actionId: (): string => actionId(),
        circuitActionId: (): string => circuitActionId(),
        gpxActionId: (): string => gpxActionId(),

        addWaypoint: (waypoints, waypoint): CompositionResult => addWaypoint(waypoints, waypoint),
        removeWaypoint: (waypoints, index): CompositionResult => removeWaypoint(waypoints, index),
        moveWaypoint: (waypoints, from, to): CompositionResult => moveWaypoint(waypoints, from, to),
        clearWaypoints: (): CompositionResult => clearWaypoints(),
        isRoutable: (waypoints): boolean => isRoutable(waypoints),
        maxWaypoints: (): number => maxWaypoints(),

        getItinerary: (): readonly Waypoint[] => currentItinerary(),
        setItinerary: (stops): Promise<boolean> => replaceItinerary(stops),

        legSummaries: (route): LegSummary[] => legSummaries(route),

        routeFeatures: (route): Feature[] => routeFeatures(route),
        publishRoute: (route): PublishOutcome => publishRoute(route),
        clearRoute: (): PublishOutcome => clearRoute(),
    };
}
