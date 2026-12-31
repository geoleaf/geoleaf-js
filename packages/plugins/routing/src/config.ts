/*!
 * @geoleaf-plugins/routing — Config reader
 *
 * Reads `modules.routing`, the plugin's ONLY branch of the profile, and merges it over the
 * built-in defaults. The endpoint of the routing provider will land here — and a value that
 * does not start with `https://` is refused rather than downgraded, the same way `geocoding`
 * already does it.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import { coreConfigGet } from "@geoleaf/host-runtime";
import type { TravelProfile } from "./model.js";

const DEFAULTS = {
    enabled: true,

    // Read by the menu entry of `entry.ts` as `modules.routing.showButton` — the
    // SAME branch this file reads. That template declared its button under
    // `ui.show<Namespace>` until 08/08/2026: a second branch, which did not even share this
    // one's casing, so a scaffolded plugin's button could not be switched on from the config
    // its own file documented. INV-CONFIG forbids it; `create-plugin.cjs` now rejects it.
    // ⚠️ `false` at the start, unlike the template — and it is a product
    // choice, not style. The panel does not exist yet: a button visible by
    // default would be a DEAD control for any integrator enabling the module,
    // and a dead control does not announce itself, it gets clicked. It will
    // go back to `true` with what it opens.
    showButton: false,

    // Which routing engine to ask. `valhalla` first: it is the only MIT-licensed engine of
    // the shortlist, and the only one measured to return a localised French narrative — the
    // instructions in `fixtures/valhalla-*.json` are the evidence, not a claim.
    provider: "valhalla",

    // Empty means NO ENGINE: nothing is computed until the profile names one. A value that does
    // not start with `https://` is REFUSED, never downgraded: a routing request carries where
    // someone is and where they are going. See `resolveEndpoint` in `provider.ts`.
    endpoint: "",

    // How long the engine is given to answer, in milliseconds. Exposed because the right
    // value depends on the instance: a self-hosted engine on the same network answers in
    // tens of milliseconds, a shared public one under load can take seconds.
    timeoutMs: 10000,

    // The name given to a public server that asks the software calling it for one. An application
    // names itself here; until it does, the library answers for it.
    clientId: "geoleaf.dev",

    // Travel mode requested from the engine. ⚠️ An unknown value falls back
    // to `"car"` rather than being forwarded: the three engines name their
    // modes differently, and letting an unrecognised token through produces
    // either a provider error or — worse — a route computed for a mode nobody asked for.
    profile: "car",

    // Travel modes the panel lets the user choose from. Empty: no selector, and `profile` is
    // the only mode — what every profile written before the selector existed expects.
    modes: [],

    // The hardest path the `hike` mode accepts, on the SAC scale. ⚠️ 3 and not the engine's own
    // default of 1, which avoids mountain paths: measured on one trip, 13.2 km of tracks instead
    // of 3.1 km of path.
    maxHikingDifficulty: 3,

    // Cap on the number of stops. Beyond it, adding is REFUSED: the `cap-reached`
    // reason carries the limit, and the panel says it is reached — a silently
    // ignored addition rereads as a missed click.
    maxWaypoints: 10,

    // Profile layer where the geometry is published. ⚠️ The plugin does not
    // DRAW: it pushes features through the core's seam, and it refuses to
    // write if the layer does not exist — writing into the void would make
    // "no route" and "no layer" indistinguishable.
    layerId: "routing-route",

    // Which POI property carries its label. Configurable because profiles
    // differ, and because GUESSING is worse than asking: taking "the first
    // string property" would name a destination after a status code or an
    // identifier, with no way for the user to know why.
    // ⚠️ This field must ALSO be named in the profile's `action` widget
    // `payloadFields`, otherwise `properties` arrives empty and the
    // destination has no name.
    labelField: "name",
} as const;

/**
 * The merged `modules.routing` configuration.
 *
 * The index signature is deliberate: a profile may carry keys this version does not know
 * yet, and dropping them at the type boundary would make an unknown key indistinguishable
 * from a typo — the reader would see neither.
 */
export interface PluginConfig {
    enabled: boolean;

    showButton: boolean;

    /** Routing engine id, matched against the adapters registered in `provider.ts`. */
    provider: string;

    /** Base URL of the engine. Empty: no engine, nothing is computed. Non-HTTPS is refused. */
    endpoint: string;

    /** Milliseconds an engine is given to answer before the request is ABORTED. */
    timeoutMs: number;

    /** Name sent to the public server that asks for one. Read through `clientName`. */
    clientId: string;

    /** Maximum number of waypoints. Below 2 is a mistake and falls back. */
    maxWaypoints: number;
    /** Travel mode asked of the engine — `car`, `foot`, `bike` or `hike`. */
    profile: TravelProfile;
    /** Travel modes offered in the panel. Empty: no selector. Read through `offeredModes`. */
    modes: readonly TravelProfile[];
    /** Hardest path accepted in `hike`, 0 to 6. Read through `hikingDifficulty`. */
    maxHikingDifficulty: number;

    /** Profile layer the geometry is published to. */
    layerId: string;

    /**
     * Feature property carrying the POI label, also named in `payloadFields`.
     *
     * A LIST is accepted, and it is what a profile with more than one layer needs: the button
     * is declared per layer, but this setting is global to the plugin, and layers do not agree
     * on the name of their label. Measured on a demonstration profile — `Name`, `title`, `name`,
     * `ville`, `place`, `vernacularName`, six layers, six spellings. The first property that
     * is present and non-empty wins.
     *
     * 🛑 Still NAMED by the integrator, never guessed. Taking "the first string property"
     * would name a destination after a status code or an identifier, and the user would have
     * no way to know why.
     */
    labelField: string | readonly string[];

    [key: string]: unknown;
}

/**
 * Tells a name a request header can carry: printable ASCII, not blank, no longer than a sentence.
 *
 * @param v Any value.
 * @returns Whether it is usable.
 */
function isHeaderName(v: unknown): v is string {
    return typeof v === "string" && v.trim() !== "" && /^[\x20-\x7e]{1,100}$/.test(v);
}

/**
 * The name the application gives to a server that asks for one.
 *
 * @param config The merged configuration. Defaults to the live one.
 * @returns The configured name, or `geoleaf.dev` when a header cannot carry it.
 */
export function clientName(config: PluginConfig = getPluginConfig()): string {
    const v: unknown = config.clientId;
    return isHeaderName(v) ? v : DEFAULTS.clientId;
}

/** The modes, as a set, so an unknown token is refused rather than forwarded. */
const TRAVEL_PROFILES: ReadonlySet<unknown> = new Set<TravelProfile>([
    "car",
    "foot",
    "bike",
    "hike",
]);

/**
 * Whether a configured value names a travel mode.
 *
 * @param v The value.
 * @returns `true` for one of the known modes.
 */
function isTravelProfile(v: unknown): v is TravelProfile {
    return TRAVEL_PROFILES.has(v);
}

/**
 * The travel modes the panel offers, in the profile's order.
 *
 * @param config The merged configuration. Defaults to the live one.
 * @returns The known modes, each once. Empty when the profile names none: no selector then.
 */
export function offeredModes(config: PluginConfig = getPluginConfig()): TravelProfile[] {
    const v: unknown = config.modes;
    return Array.isArray(v) ? [...new Set(v.filter(isTravelProfile))] : [];
}

/**
 * The hardest path the `hike` mode accepts.
 *
 * @param config The merged configuration. Defaults to the live one.
 * @returns A whole number from 0 to 6; 3 when the configured value is not one.
 */
export function hikingDifficulty(config: PluginConfig = getPluginConfig()): number {
    const v: unknown = config.maxHikingDifficulty;
    const valid = typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= 6;
    return valid ? v : DEFAULTS.maxHikingDifficulty;
}

/**
 * The configured travel mode, or `car`.
 *
 * ⚠️ Falls back rather than forwarding an unknown token, on the same reasoning as `timeoutMs`
 * and `provider`: a value the plugin does not recognise is a configuration mistake, and passing
 * it through turns it into either an engine error or — worse — a route computed for a mode
 * nobody asked for, which nothing on screen would contradict.
 *
 * @param config The merged configuration. Defaults to the live one.
 * @returns One of the modes. When the panel offers a choice that lacks it, the first one offered:
 *          a selector showing nothing selected would hide which mode computes.
 */
export function travelProfile(config: PluginConfig = getPluginConfig()): TravelProfile {
    const mode = isTravelProfile(config.profile) ? config.profile : "car";
    const offered = offeredModes(config);
    return offered.includes(mode) ? mode : (offered[0] ?? mode);
}

/**
 * Reads the plugin configuration from the `modules.routing` namespace of the running
 * core (Plugin Contract v1, INV-CONFIG), merged over the built-in defaults.
 *
 * ⚠️ `modules.routing` is the plugin's ONLY branch of the profile — never open a
 * second one, whatever the key. See `PLUGIN_ARCHITECTURE_SPEC.md` §5.
 *
 * @returns The merged configuration — built-in defaults under any profile override.
 */
export function getPluginConfig(): PluginConfig {
    const raw = coreConfigGet<Partial<PluginConfig>>("modules.routing", {});
    return { ...DEFAULTS, ...raw };
}
