/*!
 * @geoleaf-plugins/studio — the basemap presets the wizard offers
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Presets are data, kept in `providers.json` beside this file: no provider is named in the
 * studio's logic, and adding one is an edit of that file alone. Each carries its attribution and
 * its licence, which the wizard shows before the preset is added.
 */

import data from "./providers.json";

import type { BasemapChoice } from "../domain/basemap.js";

/** A basemap the wizard offers ready-made. */
interface Preset {
    readonly id: string;
    readonly label: string;
    readonly choice: BasemapChoice;
    readonly attribution: string;
    /** The terms of use, shown before the preset is added. */
    readonly licence: string;
}

/** The presets, in the order the wizard lists them. */
export const PRESETS: readonly Preset[] = (data as { presets: Preset[] }).presets;
