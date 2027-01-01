/*!
 * @geoleaf/core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * The themes of the map, as the interface and `GeoLeaf.ThemeSelector` read and change them.
 *
 * It draws nothing: the title of the interface lists the themes. The default theme is applied by
 * the kernel's theme engine; `setTheme()` serves the changes that follow.
 */

import { Log } from "../../utils/log/index.js";
import {
    ThemeApplierCore,
    ThemeLoader,
    declaresNoThemes,
    type ThemeConfig,
} from "../../kernel/themes/index.js";
import { _state, type ThemeEntry, type ThemeSelectorConfig } from "./theme-selector-state.js";
import { errorMessage } from "../../utils/errors/error-message.js";

/** Options accepted by `ThemeSelector.init`. */
interface ThemeSelectorInitOptions {
    profileId: string;
}

/** Options accepted by `ThemeSelector.setTheme`. */
interface SetThemeOptions {
    /**
     * Applies the theme without moving the camera, even when it declares a view — for a caller
     * that sets a view of its own alongside the theme.
     */
    keepView?: boolean;
    /** Says nothing once the theme is applied — for a caller that changes it on its own. */
    quiet?: boolean;
}

/** Validated themes config returned by `ThemeLoader.loadThemesConfig`. */
interface LoadedThemesConfig {
    config: ThemeSelectorConfig;
    themes: ThemeEntry[];
    defaultTheme: string | null;
}

/**
 * Module Theme Selector
 * @namespace ThemeSelector
 * @public
 */
const ThemeSelector = {
    /**
     * Initializes the theme selector
     * @param {Object} options - Initialization options
     * @param {string} options.profileId - ID of the profile
     * @returns {Promise<void>}
     */
    init(options: ThemeSelectorInitOptions) {
        if (!options || !options.profileId) {
            return Promise.reject(new Error("profileId required for ThemeSelector.init"));
        }

        Log.debug("[ThemeSelector] Initializing for profile:", options.profileId);

        _state.profileId = options.profileId;

        // A modular profile that declares no theme: nothing to load. The
        // loader would fall back to the legacy `themes.json`, which can only 404 for such a
        // profile — two requests and a console error on every page load. The end event is
        // still emitted: the permalink waits for it.
        if (declaresNoThemes()) {
            _state.themes = [];
            _state.primaryThemes = [];
            _state.secondaryThemes = [];
            _state.currentTheme = null;
            Log.debug("[ThemeSelector] The profile declares no theme — nothing to load");
            document.dispatchEvent(
                new CustomEvent("geoleaf:themes:ready", { detail: { time: Date.now() } })
            );
            return Promise.resolve();
        }

        // Load the themes configuration
        return ThemeLoader.loadThemesConfig(options.profileId)
            .then((themesConfig: LoadedThemesConfig) => {
                _state.config = themesConfig.config;
                _state.themes = themesConfig.themes;
                _state.primaryThemes = themesConfig.themes.filter((t) => t.type === "primary");
                _state.secondaryThemes = themesConfig.themes.filter((t) => t.type === "secondary");
                _state.currentTheme = themesConfig.defaultTheme;

                Log.debug("[ThemeSelector] Configuration loaded:", {
                    total: _state.themes.length,
                    primary: _state.primaryThemes.length,
                    secondary: _state.secondaryThemes.length,
                });

                // The default theme is applied by the kernel's theme engine: nothing to apply here.
                _state.initialized = true;
            })
            .then(() => {
                Log.debug("[ThemeSelector] Initialization complete");
                // Emit the theme loading completion event
                const event = new CustomEvent("geoleaf:themes:ready", {
                    detail: { time: Date.now() },
                });
                document.dispatchEvent(event);
            })
            .catch((err: unknown) => {
                Log.warn("[ThemeSelector] Initialization error:", errorMessage(err));
                // Emit event even in case of error
                const event = new CustomEvent("geoleaf:themes:ready", {
                    detail: { time: Date.now(), error: errorMessage(err) },
                });
                document.dispatchEvent(event);
                throw err;
            });
    },

    /**
     * Activates a theme by its ID. A theme that declares a `view` moves the camera to it before
     * its layers load; a theme that declares none leaves the camera where it is.
     * @param {string} themeId - ID of the theme
     * @param {Object} [options] - Activation options
     * @param {boolean} [options.keepView] - Leaves the camera where it is, even when the theme
     *   declares a view
     * @param {boolean} [options.quiet] - Shows no « theme applied » message. A layer that does not
     *   load is still said.
     * @returns {Promise<void>}
     */
    setTheme(themeId: string | null, options: SetThemeOptions = {}): Promise<void> {
        if (!_state.initialized) {
            return Promise.reject(new Error("ThemeSelector not initialized"));
        }

        const theme = _state.themes.find((t) => t.id === themeId);
        if (!theme) {
            return Promise.reject(new Error(`Theme not found: ${themeId}`));
        }

        Log.debug("[ThemeSelector] setTheme:", themeId);

        // Apply the theme
        // `theme` (loader's NormalizedTheme) and the applier's ThemeConfig describe the
        // same entity; their `layers` element types differ (unknown[] vs ThemeLayerConfig[]).
        // Set before the call: whoever hears `geoleaf:theme:applied` asks for the current theme.
        const previous = _state.currentTheme;
        _state.currentTheme = themeId;
        const asked = {
            ...(options.keepView === true && { keepView: true }),
            ...(options.quiet === true && { quiet: true }),
        };
        const applied =
            Object.keys(asked).length > 0
                ? ThemeApplierCore.applyTheme(theme as ThemeConfig, asked)
                : ThemeApplierCore.applyTheme(theme as ThemeConfig);
        return applied
            .then(() => {
                Log.debug("[ThemeSelector] Theme activated:", themeId);
            })
            .catch((err: unknown) => {
                if (_state.currentTheme === themeId) _state.currentTheme = previous;
                Log.warn("[ThemeSelector] Theme activation error:", errorMessage(err));
                throw err;
            });
    },

    /**
     * Activates the next secondary theme
     */
    nextTheme() {
        if (!_state.initialized || _state.secondaryThemes.length === 0) {
            return;
        }

        const currentIsSecondary = _state.secondaryThemes.some((t) => t.id === _state.currentTheme);
        let nextIndex = 0;

        if (currentIsSecondary) {
            const currentIndex = _state.secondaryThemes.findIndex(
                (t) => t.id === _state.currentTheme
            );
            nextIndex = (currentIndex + 1) % _state.secondaryThemes.length;
        }

        const nextTheme = _state.secondaryThemes[nextIndex];
        if (nextTheme) {
            this.setTheme(nextTheme.id).catch((e: unknown) =>
                Log.error("[ThemeSelector] Failed to apply next theme:", e)
            );
        }
    },

    /**
     * Activates the previous secondary theme
     */
    previousTheme() {
        if (!_state.initialized || _state.secondaryThemes.length === 0) {
            return;
        }

        const currentIsSecondary = _state.secondaryThemes.some((t) => t.id === _state.currentTheme);
        let prevIndex = _state.secondaryThemes.length - 1;

        if (currentIsSecondary) {
            const currentIndex = _state.secondaryThemes.findIndex(
                (t) => t.id === _state.currentTheme
            );
            prevIndex =
                (currentIndex - 1 + _state.secondaryThemes.length) % _state.secondaryThemes.length;
        }

        const prevTheme = _state.secondaryThemes[prevIndex];
        if (prevTheme) {
            this.setTheme(prevTheme.id).catch((e: unknown) =>
                Log.error("[ThemeSelector] Failed to apply previous theme:", e)
            );
        }
    },

    /**
     * Returns the currently active theme
     * @returns {string|null}
     */
    getCurrentTheme() {
        return _state.currentTheme;
    },

    /**
     * Returns all themes
     * @returns {Array}
     */
    getThemes() {
        return _state.themes;
    },

    /**
     * Returns the primary themes
     * @returns {Array}
     */
    getPrimaryThemes() {
        return _state.primaryThemes;
    },

    /**
     * Returns the secondary themes
     * @returns {Array}
     */
    getSecondaryThemes() {
        return _state.secondaryThemes;
    },

    /**
     * Returns the themes the interface offers: those of the groups the profile leaves enabled.
     * The others stay reachable by their id.
     * @returns {Array}
     */
    getOfferedThemes(): ThemeEntry[] {
        const groups = _state.config;
        if (!groups) return [];
        return _state.themes.filter(({ type }) =>
            type === "primary" ? groups.primaryThemes.enabled : groups.secondaryThemes.enabled
        );
    },

    /**
     * Checks if the module is initialized
     * @returns {boolean}
     */
    isInitialized() {
        return _state.initialized;
    },

    /** Forgets the themes: the next `init()` starts from nothing. */
    destroy() {
        _state.profileId = null;
        _state.config = null;
        _state.themes = [];
        _state.primaryThemes = [];
        _state.secondaryThemes = [];
        _state.currentTheme = null;
        _state.initialized = false;
    },
};

export { ThemeSelector };
