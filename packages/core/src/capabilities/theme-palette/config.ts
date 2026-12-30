/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Theme-palette capability — config reader.
 *
 * Reads `modules.theme-palette.*` from the core Config singleton and merges it over the
 * built-in defaults (the shipped palettes). Opt-in: the selector BUTTON stays
 * inert unless `enabled` is `true`, but the configured `default` palette applies either
 * way — an integrator who fixes a brand colour offers no choice at all.
 */

import { Config } from "../../kernel/config/config-primitives.js";
import { getLabel } from "../../utils/i18n/i18n.js";

/** Subset of `Config` consumed here (`get` is augmented onto Config at runtime). */
interface ConfigLike {
    get?<T = unknown>(path: string, defaultValue?: T): T;
}
const _Config = Config as ConfigLike;

/** One offered palette. */
export interface PaletteEntry {
    /** Palette id — `"default"` means "no attribute", i.e. the kernel tokens as-is. */
    id: string;
    /** Name shown in the settings. */
    label: string;
    /** Colour of the swatch dot. */
    swatch: string;
}

/**
 * The palettes shipped with the core.
 *
 * `default` carries NO stylesheet on purpose: it is the absence of the attribute, i.e.
 * `geoleaf-theme.css` untouched. Defining it explicitly would duplicate the kernel
 * tokens and drift from them at the first change.
 */
const BUILT_IN_PALETTES = [
    { id: "default", labelKey: "ui.palette.slate", swatch: "#475569" },
    { id: "orange", labelKey: "ui.palette.orange", swatch: "#c2410c" },
    { id: "green", labelKey: "ui.palette.green", swatch: "#15803d" },
    { id: "blue", labelKey: "ui.palette.blue", swatch: "#1d4ed8" },
    { id: "violet", labelKey: "ui.palette.violet", swatch: "#7c3aed" },
];

/** The shipped palettes, named in the language displayed. */
function _builtInPalettes(): PaletteEntry[] {
    return BUILT_IN_PALETTES.map(({ id, labelKey, swatch }) => ({
        id,
        label: getLabel(labelKey),
        swatch,
    }));
}

/** The `modules.theme-palette` capability config block. */
export interface ThemePaletteCapabilityConfig {
    /** Capability gate — the BUTTON is inert unless `true`. Opt-in (default OFF). */
    enabled: boolean;
    /** Palette applied absent a stored choice; also the fixed one when `enabled` is false. */
    default: string;
    /** Offered palettes; empty means the shipped ones. */
    palettes: (Partial<PaletteEntry> | null)[];
}

/** Built-in defaults. `enabled` is `false` — the selector is opt-in. */
const DEFAULTS: ThemePaletteCapabilityConfig = {
    enabled: false,
    default: "default",
    palettes: [],
};

/** Reads `modules.theme-palette.*` merged over the built-in defaults. */
export function getThemePaletteConfig(): ThemePaletteCapabilityConfig {
    const raw =
        _Config.get?.<Partial<ThemePaletteCapabilityConfig>>("modules.theme-palette", {}) ?? {};
    return { ...DEFAULTS, ...raw };
}

/**
 * The palettes offered. A configured entry that names a shipped palette may give its id alone: its
 * name, in the language displayed, and its colour come from the core. One without an id is dropped.
 */
export function getPalettes(): PaletteEntry[] {
    const shipped = _builtInPalettes();
    const { palettes } = getThemePaletteConfig();
    if (!Array.isArray(palettes)) return shipped;
    const kept = palettes.flatMap((entry) => {
        if (!entry?.id || typeof entry.id !== "string") return [];
        const base = shipped.find(({ id }) => id === entry.id);
        return [{ label: entry.id, swatch: "", ...base, ...entry, id: entry.id }];
    });
    return kept.length > 0 ? kept : shipped;
}
