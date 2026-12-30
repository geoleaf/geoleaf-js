/*!
 * @geoleaf-plugins/measure — Config
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import type { MeasureConfig, MeasureType, DistanceUnit, AreaUnit } from "./types.js";
import { coreConfigGet } from "@geoleaf/host-runtime";

/** The kinds of measure the plugin brings. */
export const ALL_TOOLS: readonly MeasureType[] = [
    "distance",
    "rect",
    "circle",
    "polygon",
    "gps",
    "annotation-tooltip",
];

/** Default values for measureConfig (mirrors CDC §1.7). */
const MEASURE_CONFIG_DEFAULTS: MeasureConfig = {
    enabled: true,
    showButton: true,
    position: "left",
    // `auto`: the unit follows the magnitude. Metres and square metres by default printed a field's
    // area as « 311708308915 m² ».
    defaultDistanceUnit: "auto",
    defaultAreaUnit: "auto",
    snapPx: 12,
    circleSteps: 64,
    enabledTools: [...ALL_TOOLS],
    tooltipDefaultSize: { width: 160, height: 80 },
    labelMaxChars: 120,
    persist: true,
    storageKey: "geoleaf.measure.fc",
    maxFeatures: 500,
    gpsCloseThresholdM: 15,
    gpsMaxJumpMps: 25,
    // None: the precision follows the magnitude. A fixed `0` applied AFTER the unit had turned to
    // kilometres, so 1.157 km² read « 1 km² » and a 4.31 km perimeter « 4 km ».
    decimals: { distance: undefined, area: undefined },
    exportFileName: "mesures.geojson",
};

/** The decimals a profile fixes for one kind — 0 to 20, the engine's own range — else none. */
function _decimals(n: number | undefined): number | undefined {
    return n !== undefined && Number.isInteger(n) && n >= 0 && n <= 20 ? n : undefined;
}

/** Returns the merged measureConfig (profile values over defaults). */
export function getMeasureConfig(): MeasureConfig {
    // Plugin settings live under `modules.measure.*` (INV-CONFIG) — and ONLY there.
    //
    // ⚠️ This comment claimed a "core S0 mirror keeps the legacy root key
    // `measureConfig.*` in sync during the deprecation window, so both shapes resolve
    // here". None of that is true any more, and it had not been for a while: the core
    // CHANGELOG lists `measureConfig` at the profile root among the root-level plugin
    // keys REMOVED as a breaking change, `grep measureConfig` over every `src/` and
    // every profile returns zero, and the line below reads a single path. The README of
    // this very package already said the truth ("the legacy root key `measureConfig` is
    // no longer read") — source and README had drifted apart, and only the README was
    // right.
    const raw = coreConfigGet<Partial<MeasureConfig>>("modules.measure", {});

    // Alias: `modules.measure.showButton` falls back to the core-level `ui.showMeasure`.
    //
    // ⚠️ This comment read "— not migrated to modules". It IS migrated: the menu entry
    // declares `profileKey: "modules.measure.showButton"` and keeps `ui.showMeasure` as
    // its `legacyProfileKey`, i.e. as a fallback that only speaks when the canonical key
    // is silent (`ui-slot-builder.ts`, `_configuredVisibility`). The read below mirrors
    // that precedence deliberately — canonical first — so a profile migrated to the
    // canonical key is never governed by the legacy value.
    const ui = coreConfigGet<{ showMeasure?: boolean }>("ui", {});
    const showButton = raw.showButton ?? ui?.showMeasure ?? MEASURE_CONFIG_DEFAULTS.showButton;

    // Validate and filter enabledTools
    const enabledToolsRaw = raw.enabledTools;
    const enabledTools = Array.isArray(enabledToolsRaw)
        ? enabledToolsRaw.filter((t) => ALL_TOOLS.includes(t))
        : MEASURE_CONFIG_DEFAULTS.enabledTools;

    // Clamp numeric bounds
    const snapPx = Math.max(1, Number(raw.snapPx ?? MEASURE_CONFIG_DEFAULTS.snapPx) || 1);
    const circleSteps = Math.min(
        256,
        Math.max(8, Number(raw.circleSteps ?? MEASURE_CONFIG_DEFAULTS.circleSteps) || 64)
    );
    const maxFeatures = Math.max(
        1,
        Number(raw.maxFeatures ?? MEASURE_CONFIG_DEFAULTS.maxFeatures) || 500
    );
    const gpsCloseThresholdM = Math.max(
        1,
        Number(raw.gpsCloseThresholdM ?? MEASURE_CONFIG_DEFAULTS.gpsCloseThresholdM) || 15
    );
    const gpsMaxJumpMps = Math.max(
        1,
        Number(raw.gpsMaxJumpMps ?? MEASURE_CONFIG_DEFAULTS.gpsMaxJumpMps) || 25
    );

    // Validate unit values
    const validDistanceUnits: DistanceUnit[] = ["m", "km", "auto"];
    const validAreaUnits: AreaUnit[] = ["m2", "ha", "km2", "auto"];
    const defaultDistanceUnit = validDistanceUnits.includes(raw.defaultDistanceUnit as DistanceUnit)
        ? (raw.defaultDistanceUnit as DistanceUnit)
        : MEASURE_CONFIG_DEFAULTS.defaultDistanceUnit;
    const defaultAreaUnit = validAreaUnits.includes(raw.defaultAreaUnit as AreaUnit)
        ? (raw.defaultAreaUnit as AreaUnit)
        : MEASURE_CONFIG_DEFAULTS.defaultAreaUnit;

    return {
        ...MEASURE_CONFIG_DEFAULTS,
        ...raw,
        showButton,
        enabledTools,
        snapPx,
        circleSteps,
        maxFeatures,
        gpsCloseThresholdM,
        gpsMaxJumpMps,
        decimals: {
            distance: _decimals(raw.decimals?.distance),
            area: _decimals(raw.decimals?.area),
        },
        defaultDistanceUnit,
        defaultAreaUnit,
    };
}
