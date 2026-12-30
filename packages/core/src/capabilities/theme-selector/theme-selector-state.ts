/*!
 * @geoleaf/core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

import type { NormalizedTheme, ValidatedThemesConfig } from "../../kernel/themes/index.js";

/** A single theme entry as consumed by the selector UI. */
export type ThemeEntry = NormalizedTheme;

/** Theme selector config block (from themes.json `config`). */
export type ThemeSelectorConfig = ValidatedThemesConfig["config"];

/** Shared mutable state shape of the ThemeSelector module. */
interface ThemeSelectorState {
    initialized: boolean;
    profileId: string | null;
    config: ThemeSelectorConfig | null;
    themes: ThemeEntry[];
    primaryThemes: ThemeEntry[];
    secondaryThemes: ThemeEntry[];
    currentTheme: string | null;
}

/** The themes of the running application. */
export const _state: ThemeSelectorState = {
    initialized: false,
    profileId: null,
    config: null,
    themes: [],
    primaryThemes: [],
    secondaryThemes: [],
    currentTheme: null,
};
