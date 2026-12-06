/*!
 * @geoleaf/core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Module Theme Loader
 * Loads and caches the themes.json file
 *
 * DEPENDENCIES:
 * - GeoLeaf.Log (optional)
 * - GeoLeaf.Config.getActiveProfile()
 *
 * EXPOSE:
 * - `ThemeLoader`, ESM export only — consumed through `kernel/themes/index.js`.
 *   ⚠️ NOT a namespace key. `GeoLeaf._ThemeLoader` was removed from the namespace (see
 *   `globals/globals.ui.ts`, the B7 block) and this header kept announcing it for a
 *   month: no gate reads an `EXPOSE:` block, so nothing could contradict it.
 * - `GeoLeaf.Config.clearThemesCache` — the single public entry point onto this
 *   module's cache, mounted by `setupUIKernel()` in `globals/globals.ui.ts`
 *   ⚠️ There is no geoleaf.config façade file under `api/`: unlike
 *   the other façades, `Config` is assigned directly by `globals/globals.config.ts`.
 *
 * @private
 */

import { Log } from "../../utils/log/index.js";
import { getLabel } from "../../utils/i18n/i18n.js";
import { FetchHelper } from "../../utils/general/fetch-helper.js";
import { getGeoLeaf } from "../../utils/general/geoleaf-global.js";
import { normalizeProfilesBasePath } from "../../utils/general/profiles-base-path.js";
import { asObject } from "../../utils/general/type-guards.js";
import { resolveDefaultThemeId } from "../config/default-theme.js";
import { readThemeView, type ThemeViewDeclaration } from "../config/view-extent.js";

/** A normalised theme entry produced by `_normalizeTheme`. */
export interface NormalizedTheme {
    id: string;
    label: string;
    type: string;
    description: string;
    icon: string;
    layers: unknown[];
    /**
     * Where the theme frames the map, in the writing of the profile — absent when the theme
     * declares no view, or one that cannot be used. Activating the theme moves the camera
     * there; a theme without it leaves the camera where it is.
     */
    view?: ThemeViewDeclaration;
}

/** Per-section UI config block of a validated themes configuration. */
interface ThemeConfigSection {
    enabled: boolean;
    position: string;
    placeholder?: string;
    showNavigationButtons?: boolean;
    compactThreshold?: number;
    [key: string]: unknown;
}

/** Validated themes configuration returned by `_validateConfig`. */
export interface ValidatedThemesConfig {
    config: {
        primaryThemes: ThemeConfigSection;
        secondaryThemes: ThemeConfigSection;
    };
    themes: NormalizedTheme[];
    defaultTheme: string | null;
}

/** Raw theme entry as read from a themes.json file (loose JSON). */
interface RawTheme {
    id?: string;
    label?: string;
    type?: string;
    description?: string;
    icon?: string;
    layers?: unknown;
    view?: unknown;
}

/** Raw themes configuration as read from a themes.json file (loose JSON). */
interface RawThemesConfig {
    config?: {
        primaryThemes?: Partial<ThemeConfigSection>;
        secondaryThemes?: Partial<ThemeConfigSection>;
        /** Historical typo of `defaultTheme`, tolerated by the schema. */
        defautTheme?: string;
    };
    themes?: RawTheme[];
    defaultTheme?: string | null;
}

/**
 * Cache for thes configurations de themes
 * @type {Map<string, Object>}
 */
const _cache = new Map<string, ValidatedThemesConfig>();

/**
 * Promises en cours de loading
 * @type {Map<string, Promise>}
 */
const _loadingPromises = new Map<string, Promise<ValidatedThemesConfig>>();

/**
 * Reads the view a theme declares. A view that cannot be used is dropped and SAID: the theme
 * still applies, it just frames nothing — silently, the integrator would look for a camera
 * that never moves.
 */
function _readDeclaredView(theme: RawTheme): ThemeViewDeclaration | null {
    if (theme.view === undefined) return null;
    const view = readThemeView(theme.view);
    if (!view) {
        Log?.warn(
            `[ThemeLoader] Theme "${theme.id}": view ignored — expected "bounds" as ` +
                `[[south, west], [north, east]], or "center" as [lat, lng] with "zoom"`
        );
    }
    return view;
}

function _normalizeTheme(theme: RawTheme): NormalizedTheme | null {
    if (!theme.id) {
        Log?.warn("[ThemeLoader] Theme without ID ignored");
        return null;
    }
    const view = _readDeclaredView(theme);
    return {
        id: theme.id,
        label: theme.label || theme.id,
        type: theme.type || "secondary",
        description: theme.description || "",
        icon: theme.icon || "",
        layers: Array.isArray(theme.layers) ? theme.layers : [],
        ...(view && { view }),
    };
}

/**
 * Sets the theme the profile starts on, by the resolver every reader shares
 * (`kernel/config/default-theme.ts`) — `theme-engine` applies what this says, so the GeoJSON
 * loader and the boot reveal must say the same. It used to ignore the legacy
 * `config.defautTheme` the other two honoured.
 */
function _resolveDefaultTheme(
    validatedConfig: ValidatedThemesConfig,
    rawConfig: RawThemesConfig
): void {
    const declared = rawConfig.defaultTheme || rawConfig.config?.defautTheme || null;
    const resolved = resolveDefaultThemeId({
        defaultTheme: rawConfig.defaultTheme,
        config: rawConfig.config,
        themes: validatedConfig.themes,
    });
    if (declared && resolved !== declared) {
        Log?.warn(`[ThemeLoader] defaultTheme "${declared}" not found, using "${resolved}"`);
    }
    validatedConfig.defaultTheme = resolved;
}

/**
 * Fetches and validates a themes.json file. Caching is the caller's: only the load still
 * awaited when it settles may write the cache (see `_settleLoad`).
 *
 * @param themesPath - URL of the themes config file.
 * @param validateFn - Validator applied to the parsed payload.
 * @param Log - Logger facade.
 * @returns The validated themes config.
 * @private
 */
function _doFetchThemesConfig(
    themesPath: string,
    validateFn: (d: unknown) => ValidatedThemesConfig,
    Log: typeof import("../../utils/log/index.js").Log
): Promise<ValidatedThemesConfig> {
    // ⚠️ Do NOT "homogenise" this onto `Loader.fetchJson`. Backlog B.14 asked for exactly
    // that, on the premise that fetchJson adds URL validation — measured, the premise is
    // inverted. `FetchHelper` already validates through `Security.validateUrl`
    // (`validateUrl: true` by default) and adds a timeout, a retry and rate limiting;
    // `Loader._validateUrl` short-circuits RELATIVE urls (`if (isRelative) return url`),
    // which is all `themesPath` ever is, and `_doFetch` uses a bare `fetch` — no timeout,
    // no retry. Migrating would trade four protections for one.
    // The single thing fetchJson has and this path lacks is the strict content-type
    // assertion; `parseResponse: true` covers the practical case (a non-JSON body fails
    // to parse and rejects).
    return FetchHelper.get(themesPath, { timeout: 8000, retries: 1, parseResponse: true })
        .then((data: unknown) => {
            if (Log) Log.debug("[ThemeLoader] File loaded:", themesPath);
            return validateFn(data);
        })
        .catch((err) => {
            if (Log) Log.warn("[ThemeLoader] Error loading themes.json:", (err as Error).message);
            throw err;
        });
}

/**
 * Settles a load into the cache — only while it is still the load awaited for its profile. A
 * `clearCache` during the request drops it from `_loadingPromises`: its result then goes to its
 * own callers and nowhere else, neither into the cache nor over a load started after the clear.
 *
 * @param profileId - Cache key for the owning profile.
 * @param load - The raw fetch-and-validate promise.
 * @returns The promise registered as in flight.
 * @private
 */
function _settleLoad(
    profileId: string,
    load: Promise<ValidatedThemesConfig>
): Promise<ValidatedThemesConfig> {
    const tracked: Promise<ValidatedThemesConfig> = load.then(
        (validated) => {
            if (_loadingPromises.get(profileId) === tracked) {
                _cache.set(profileId, validated);
                _loadingPromises.delete(profileId);
            }
            return validated;
        },
        (err: unknown) => {
            if (_loadingPromises.get(profileId) === tracked) _loadingPromises.delete(profileId);
            throw err;
        }
    );
    _loadingPromises.set(profileId, tracked);
    return tracked;
}

/**
 * The address of a legacy profile's `themes.json`, at the profile root — under the CONFIGURED
 * `data.profilesBasePath`, like every other resource of the profile. It used to be asked under a
 * hard-coded `profiles/`: a profile served by another server had its themes looked up on the
 * application's. The `/demo/` page layout keeps its historical fallback.
 *
 * @param profileId - The profile whose themes are wanted.
 * @returns The `themes.json` address.
 */
function _legacyThemesPath(profileId: string): string {
    const isInDemo = window.location.pathname.includes("/demo/");
    const configuredBase = getGeoLeaf()?.Config?.get?.("data.profilesBasePath");
    const basePath = isInDemo
        ? normalizeProfilesBasePath(configuredBase, "../profiles")
        : normalizeProfilesBasePath(configuredBase, "profiles");
    return `${basePath}/${profileId}/themes.json`;
}

const _ThemeLoader = {
    /**
     * Loads the theme configuration of a profile.
     *
     * ## The no-fetch path is a CONTRACT, not an optimisation
     *
     * When the active profile already carries a `themes` object — which is what the modular
     * profile loader produces — this method resolves from it and **emits no HTTP request at
     * all**. An integrator who declares `themes` inline in the profile therefore never needs
     * to intercept `window.fetch` to serve `themes.json`, and never needs the loader's path
     * convention to match their asset layout.
     *
     * ⚠️ **This guarantee is promoted to a contract and must not be
     * reverted silently.** Until then it was only an implementation comment, so it was
     * revocable by any refactor — and the host-side workaround it replaces (patching
     * `window.fetch`) is precisely the kind of coupling this project exists to remove.
     * A change that reintroduces a request on this path is a BREAKING change.
     *
     * The four branches, in order:
     * 1. cache hit → resolved value, no work;
     * 2. load already in flight → the same promise, never a second request;
     * 3. `Config.getActiveProfile().themes` present and matching `profileId` → **no fetch**,
     *    valid or not: an invalid declaration rejects with the validation error;
     * 4. otherwise only — `themes.json` is fetched over HTTP.
     *
     * @param profileId - ID of the profile whose themes are wanted.
     * @returns The validated theme configuration.
     * Rejects when the fetched file, or the themes the active profile declares, hold no valid
     * theme. A `clearCache` during the request leaves the cache empty: the next call asks again.
     *
     * @see `GeoLeaf.Config.clearThemesCache` to drop what branch 1 returns.
     */
    loadThemesConfig(profileId: string): Promise<ValidatedThemesConfig> {
        if (Log) Log.debug("[ThemeLoader] loadThemesConfig called for:", profileId);

        if (_cache.has(profileId)) {
            if (Log) Log.debug("[ThemeLoader] Config cached for:", profileId);
            return Promise.resolve(_cache.get(profileId)!);
        }

        if (_loadingPromises.has(profileId)) {
            if (Log) Log.debug("[ThemeLoader] Loading already in progress for:", profileId);
            return _loadingPromises.get(profileId)!;
        }

        // Modular profiles: the loader already resolved themes.json into the
        // active profile — read it directly (no HTTP round-trip, no path
        // assumption on the profile layout).
        // 🛑 CONTRACT, not an optimisation — see this method's TSDoc and `CDC_kernel.md`
        // §K-07. Reintroducing a request here is a BREAKING change: an integrator relies on
        // this branch to avoid patching `window.fetch`.
        const activeProfile = asObject(getGeoLeaf()?.Config?.getActiveProfile?.()) as {
            id?: string;
            _profileId?: string;
            themes?: unknown;
        } | null;
        if (
            activeProfile &&
            (activeProfile.id === profileId || activeProfile._profileId === profileId) &&
            activeProfile.themes &&
            typeof activeProfile.themes === "object"
        ) {
            try {
                const validated = this._validateConfig(activeProfile.themes);
                _cache.set(profileId, validated);
                if (Log) Log.debug("[ThemeLoader] Themes read from active profile");
                return Promise.resolve(validated);
            } catch (err) {
                // Declared but invalid: still no request (contract ①). The legacy file is not the
                // fallback of a declaration — fetching it would 404, or apply other themes.
                Log?.warn("[ThemeLoader] Active profile themes invalid:", (err as Error)?.message);
                return Promise.reject(err);
            }
        }

        // Legacy profiles only: themes.json lives at the profile root.
        const themesPath = _legacyThemesPath(profileId);

        return _settleLoad(
            profileId,
            _doFetchThemesConfig(themesPath, (d) => this._validateConfig(d), Log)
        );
    },

    /**
     * Validates and normalises the themes configuration
     * @param {Object} config - Raw configuration
     * @returns {Object} Configuration validated
     * @private
     */
    _validateConfig(config: unknown): ValidatedThemesConfig {
        if (!config || typeof config !== "object") {
            throw new Error("Invalid theme configuration");
        }

        const rawConfig = config as RawThemesConfig;

        // Default values for the config
        const primaryThemes: ThemeConfigSection = {
            enabled: true,
            position: "top-map",
            ...(rawConfig.config?.primaryThemes || {}),
        };
        const secondaryThemes: ThemeConfigSection = {
            enabled: true,
            placeholder: getLabel("ui.theme.select_placeholder"),
            showNavigationButtons: true,
            position: "top-layermanager",
            ...(rawConfig.config?.secondaryThemes || {}),
        };
        const validatedConfig: ValidatedThemesConfig = {
            config: {
                primaryThemes,
                secondaryThemes,
            },
            themes: [],
            defaultTheme: rawConfig.defaultTheme || null,
        };

        // Valider the themes
        if (!Array.isArray(rawConfig.themes)) {
            Log?.warn("[ThemeLoader] No theme defined in configuration");
            return validatedConfig;
        }

        // Normaliser chaque theme
        validatedConfig.themes = rawConfig.themes
            .map(_normalizeTheme)
            .filter((t): t is NormalizedTheme => Boolean(t));

        // Check qu'il y a au moins a theme
        if (validatedConfig.themes.length === 0) {
            throw new Error("No valid theme found in the configuration");
        }

        // Check that the defaultTheme exists
        _resolveDefaultTheme(validatedConfig, rawConfig);

        Log?.debug(
            "[ThemeLoader] Configuration validated:",
            validatedConfig.themes.length,
            "themes"
        );

        return validatedConfig;
    },

    /**
     * Empties the cache (for tests or reloading)
     * @param {string} [profileId] - Profile ID (optional, empties all if not specified)
     */
    clearCache(profileId?: string) {
        if (profileId) {
            _cache.delete(profileId);
            _loadingPromises.delete(profileId);
            if (Log) Log.debug("[ThemeLoader] Cache cleared for:", profileId);
        } else {
            _cache.clear();
            _loadingPromises.clear();
            if (Log) Log.debug("[ThemeLoader] Full cache cleared");
        }
    },
};

export { _ThemeLoader as ThemeLoader };
