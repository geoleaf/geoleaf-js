/*!
 * @geoleaf-plugins/elevation-profile — Config reader
 *
 * Single door onto the plugin's branch of the profile: every other module reads its settings
 * through here.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import { coreConfigGet } from "@geoleaf/host-runtime";

/** Elevation tiles, as a profile declares them. */
export interface DemDeclaration {
    /** Address template with `{z}`, `{x}` and `{y}`, `https://` only, or relative to the page. */
    readonly url?: string;
    /** How a pixel writes an altitude: `terrarium` (default) or `mapbox`. */
    readonly encoding?: string;
    /** Deepest zoom the host serves. Default: 15. */
    readonly maxZoom?: number;
    /** Credit its licence requires. Elevation declared without one is refused. */
    readonly attribution?: string;
}

const DEFAULTS = {
    enabled: true,
    dem: null,
    // Its zoom 12 covers the whole world; the deeper ones cover some countries only, and a line
    // would come back with holes. The credit is the one its TileJSON asks for.
    fallbackDem: {
        url: "https://tiles.mapterhorn.com/{z}/{x}/{y}.webp",
        encoding: "terrarium",
        maxZoom: 12,
        attribution: "<a href='https://mapterhorn.com/attribution'>© Mapterhorn</a>",
    },
    slopeClasses: [5, 10, 15, 20],
    sampling: { stepMetres: 10, maxPoints: 2000 },
} as const;

/**
 * The plugin's configuration, as read from `modules.elevation-profile` in the active profile.
 *
 * ⚠️ This interface is the ORACLE of the plugin's README: `check-plugin-readme-config.cjs`
 * requires every member here to be documented there.
 */
export interface PluginConfig {
    /** Computes profiles when `true`. Switched off, every call answers `disabled`. */
    enabled: boolean;
    /** Elevation tiles to read. `null`: those of the active basemap. */
    dem: DemDeclaration | null;
    /** Elevation tiles of last resort. `false`: none. */
    fallbackDem: DemDeclaration | false;
    /** Lower bound, in percent, of each slope class but the first. Four, ascending. */
    slopeClasses: readonly number[];
    /** How a line is cut: distance between two points, and the most points it may give. */
    sampling: { readonly stepMetres: number; readonly maxPoints: number };
}

/** Whether these are four bounds in ascending order, above zero. */
function areBounds(value: unknown): value is number[] {
    return (
        Array.isArray(value) &&
        value.length === DEFAULTS.slopeClasses.length &&
        value.every((b, i) => Number.isFinite(b) && b > (i === 0 ? 0 : (value[i - 1] as number)))
    );
}

/** A number within bounds, or the default when it is not one. */
function within(value: unknown, min: number, max: number, fallback: number): number {
    return typeof value === "number" && Number.isFinite(value)
        ? Math.min(max, Math.max(min, value))
        : fallback;
}

/**
 * Reads the configuration from `modules.elevation-profile`, over the built-in defaults.
 *
 * An elevation source is taken as written, even unusable: it is refused where it is read, by
 * name, and never replaced in silence. A bad slope class or sampling falls back on its default.
 *
 * @returns The configuration.
 */
export function getPluginConfig(): PluginConfig {
    const raw = (coreConfigGet<Partial<PluginConfig>>("modules.elevation-profile", {}) ??
        {}) as Partial<PluginConfig>;
    const sampling: Partial<PluginConfig["sampling"]> = raw.sampling ?? {};
    return {
        enabled: raw.enabled !== false,
        dem: raw.dem ?? DEFAULTS.dem,
        fallbackDem: raw.fallbackDem ?? DEFAULTS.fallbackDem,
        slopeClasses: areBounds(raw.slopeClasses) ? raw.slopeClasses : DEFAULTS.slopeClasses,
        sampling: {
            stepMetres: within(sampling.stepMetres, 1, 1000, DEFAULTS.sampling.stepMetres),
            maxPoints: Math.round(
                within(sampling.maxPoints, 2, 10_000, DEFAULTS.sampling.maxPoints)
            ),
        },
    };
}
