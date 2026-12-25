/*!
 * @geoleaf-plugins/print — What the sheet is titled by default
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
/**
 * The default title of a sheet, and the line under it: the active profile's label and the label
 * of the theme on screen, both read from the host when the sheet is made.
 */
import { getGeoLeaf } from "@geoleaf/host-runtime";

/** What is read of the active profile. */
interface TitledProfile {
    label?: unknown;
    themes?: { themes?: unknown } | null;
}

/** A label as declared, trimmed; `""` for anything that is not a text. */
function _label(value: unknown): string {
    return typeof value === "string" ? value.trim() : "";
}

/** Whether a value read from the host can be asked for these keys. */
function _isLabelled(value: unknown): value is { id?: unknown; label?: unknown } {
    return typeof value === "object" && value !== null;
}

/** Whether the host carries a theme selector that can say which theme is on screen. */
function _namesTheme(value: unknown): value is { getCurrentTheme(): unknown } {
    if (typeof value !== "object" || value === null || !("getCurrentTheme" in value)) return false;
    return typeof value.getCurrentTheme === "function";
}

/** The id of the theme on screen; `""` when the host has no theme selector, or none is active. */
function _currentTheme(): string {
    const selector: unknown = getGeoLeaf()?.["ThemeSelector"];
    return _namesTheme(selector) ? _label(selector.getCurrentTheme()) : "";
}

/** The active profile, or `null` when the host serves none. */
function _profile(): TitledProfile | null {
    const profile = getGeoLeaf()?.Config?.getActiveProfile?.();
    return typeof profile === "object" && profile !== null ? profile : null;
}

/** The title a sheet takes when neither the caller nor `modules.print.title` gives one. */
export function profileTitle(): string {
    return _label(_profile()?.label);
}

/** The label of the theme on screen, printed under the title; `""` when no theme is active. */
export function themeSubtitle(): string {
    const current = _currentTheme();
    const themes: unknown = _profile()?.themes?.themes;
    if (!current || !Array.isArray(themes)) return "";
    for (const theme of themes) {
        if (_isLabelled(theme) && theme.id === current) return _label(theme.label);
    }
    return "";
}
