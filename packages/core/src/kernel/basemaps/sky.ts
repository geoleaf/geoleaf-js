/*!
 * GeoLeaf Core – Basemaps / Sky
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 *
 * Writes the sky, the horizon and the fog a profile declares — `map.sky` for every basemap,
 * `basemaps.<id>.sky` for one — to the engine's root `sky` block, through `map.setSky()`.
 *
 * Which sky stands, for the active basemap:
 *   1. its own `sky`, or none at all when it says `sky: false`;
 *   2. else the map's `sky`;
 *   3. else the `sky` its style carries — and then this module writes NOTHING.
 *
 * The engine resets the sky without a word whenever it rebuilds a style, a basemap switch
 * included: this module listens to `style.load` to put the declared one back, as the terrain
 * does. A write the engine refuses while a style is being rebuilt is replayed on that
 * `style.load`.
 *
 * Every declared sky is written WHOLE, its seven properties, the absent ones at the engine's
 * default: the engine compares only the properties it is given, and a property left out would
 * keep the value of the sky written before.
 *
 * Over a terrain, the engine cuts the ground at its far clipping plane, which can fall short of
 * the horizon it draws the sky from — looking over low and wide ground, such as the sea, at a
 * strong tilt. `terrain-clip-floor.ts` moves that plane back; when it cannot, the page shows
 * between the two through the transparent canvas. So while a declared sky stands AND the horizon
 * is on screen, the upper half of the map container is painted with the sky's horizon color, the
 * color of both edges of that band; the lower half is left alone, so that a tile still loading
 * there keeps the page's color. A flatter view is not painted at all: with no horizon on screen,
 * the fill would show wherever the engine draws nothing — ground cut at the top of the screen, a
 * tile still loading or missing, the surroundings of a globe.
 * https://geoleaf.dev
 */

import { Log } from "../../utils/log/index.js";
import { isHexColor } from "../../utils/validators/general-validators.js";
import type { SkyConfig } from "../config/geoleaf-config/config-types.js";
import type { BasemapDefinition, EngineSky, NativeMap } from "./basemaps-types.js";

/** Flat key of the profile → engine property, with the engine's own default. */
const SKY_PROPERTIES: ReadonlyArray<readonly [keyof SkyConfig, string, string | number]> = [
    ["skyColor", "sky-color", "#88C6FC"],
    ["horizonColor", "horizon-color", "#ffffff"],
    ["fogColor", "fog-color", "#ffffff"],
    ["fogGroundBlend", "fog-ground-blend", 0.5],
    ["horizonFogBlend", "horizon-fog-blend", 0.8],
    ["skyHorizonBlend", "sky-horizon-blend", 0.8],
    ["atmosphereBlend", "atmosphere-blend", 0.8],
];

/**
 * What the active basemap asks of the sky: a sky to write, none at all, or the style's own —
 * in which case nothing is written.
 */
type WantedSky = { kind: "set"; sky: EngineSky } | { kind: "off" } | { kind: "style" };

/** The map the module writes to, and what it holds there. */
interface SkyBinding {
    map: NativeMap;
    wanted: WantedSky;
    /**
     * True once this module has changed the sky of the style now loaded. The style's own sky is
     * then kept in `styleSky`, to be given back when no sky is declared any more.
     */
    touched: boolean;
    styleSky: EngineSky | undefined;
}

let _mapSky: SkyConfig | null = null;
let _binding: SkyBinding | null = null;
/** The container this module painted the horizon fill on, to take it off again. */
let _filled: HTMLElement | null = null;

/**
 * The horizon fill: the horizon color down to 40 % of the container's height, fading out by
 * 50 %. The gap under the sky opens above the middle of the view, the engine's horizon being
 * there or higher.
 */
const horizonFill = (color: string): string =>
    `linear-gradient(to bottom, ${color} 0%, ${color} 40%, transparent 50%)`;

/** The engine draws its horizon at this share of the height of the true one (`getMercatorHorizon`). */
const HORIZON_HEIGHT = 0.85;

/** The engine's default vertical field of view, in degrees. */
const DEFAULT_FIELD_OF_VIEW = 36.87;

/**
 * Whether the engine's horizon is on screen: above the center by less than half the height of the
 * view, whatever that height — from a tilt of 68.6° under the default field of view. The padding
 * and the roll of the camera, which the map never sets, are not counted.
 */
function _horizonOnScreen(map: NativeMap): boolean {
    try {
        const halfView =
            ((map.getVerticalFieldOfView?.() ?? DEFAULT_FIELD_OF_VIEW) * Math.PI) / 360;
        const aboveCenter = ((90 - map.getPitch()) * Math.PI) / 180;
        return HORIZON_HEIGHT * Math.tan(aboveCenter) <= Math.tan(halfView);
    } catch {
        // A map torn down: nothing to fill.
        return false;
    }
}

/** The engine's `sky` block for a declared sky, its seven properties written. */
function _toEngineSky(config: SkyConfig): EngineSky {
    return Object.fromEntries(
        SKY_PROPERTIES.map(([flat, engine, fallback]) => [engine, config[flat] ?? fallback])
    );
}

function _resolve(definition: BasemapDefinition | null | undefined): WantedSky {
    const own = definition?.sky;
    if (own === false) return { kind: "off" };
    const declared = own ?? _mapSky;
    return declared ? { kind: "set", sky: _toEngineSky(declared) } : { kind: "style" };
}

function _styleSky(map: NativeMap): EngineSky | undefined {
    try {
        return map.getStyle()?.sky;
    } catch {
        return undefined;
    }
}

function _container(map: NativeMap): HTMLElement | null {
    try {
        return map.getContainer?.() ?? null;
    } catch {
        // A map torn down: the adapter refuses to hand its container out.
        return null;
    }
}

function _clearFill(): void {
    _filled?.style.removeProperty("background-image");
    _filled = null;
}

/**
 * Paints the horizon fill while a declared sky stands and the horizon is on screen, takes it off
 * otherwise. The color is written only in the `#rrggbb` form the schemas require: nothing else of
 * a profile reaches the CSS value.
 */
function _syncFill(binding: SkyBinding): void {
    const { wanted } = binding;
    const color = wanted.kind === "set" ? wanted.sky["horizon-color"] : undefined;
    const container = _container(binding.map);
    if (_filled && _filled !== container) _clearFill();
    if (!container || !isHexColor(color) || !_horizonOnScreen(binding.map)) {
        _clearFill();
        return;
    }
    container.style.setProperty("background-image", horizonFill(color as string));
    _filled = container;
}

/** The sky to write for what is wanted, or `null` when nothing is to be written. */
function _target(binding: SkyBinding): { sky: EngineSky | undefined } | null {
    const { wanted } = binding;
    if (wanted.kind === "set") return { sky: wanted.sky };
    if (wanted.kind === "off") return { sky: undefined };
    // The style's own: given back only if this module changed it.
    return binding.touched ? { sky: binding.styleSky } : null;
}

function _write(binding: SkyBinding): void {
    _syncFill(binding);
    const target = _target(binding);
    if (!target) return;
    const { map } = binding;
    const styleSky = binding.touched ? binding.styleSky : _styleSky(map);
    try {
        map.setSky(target.sky);
    } catch (err) {
        // A style is being rebuilt: its `style.load` writes the sky again.
        Log.debug("[Sky] Sky write refused, replayed on style.load:", err);
        return;
    }
    binding.styleSky = styleSky;
    binding.touched = binding.wanted.kind !== "style";
}

/** A style rebuilt holds its own sky again: what was written on the previous one is gone. */
function _onStyleLoad(): void {
    const binding = _binding;
    if (!binding) return;
    binding.touched = false;
    binding.styleSky = undefined;
    _write(binding);
}

/** The view tilts: the fill comes or goes with the horizon. */
function _onPitch(): void {
    if (_binding) _syncFill(_binding);
}

function _forget(): void {
    _binding?.map.off("style.load", _onStyleLoad);
    _binding?.map.off("pitch", _onPitch);
    _binding = null;
    _clearFill();
}

/**
 * Sets the sky of the map: the default of every basemap that declares none of its own. Read on
 * the next {@link syncSkyToBasemap}; nothing is written here.
 *
 * @param sky - The `map.sky` of the profile, or `undefined` for none.
 */
export function setMapSky(sky: SkyConfig | undefined): void {
    _mapSky = sky ?? null;
}

/**
 * Brings the sky in line with the basemap that just became active, or whose style was just
 * rebuilt: its own sky, the map's, or the one of its style (see the module header). The horizon
 * fill of the map container follows: painted under a declared sky while the horizon is on screen,
 * taken off otherwise.
 *
 * Writes nothing when no sky is declared — and, until one is, does not even listen to the map —,
 * unless this module changed the sky of the style now loaded — a switch between two basemaps
 * the engine did not rebuild a style for —, in which case the style's own sky is given back.
 *
 * @param map - The native maplibregl.Map instance; `null` does nothing.
 * @param definition - The definition of the basemap now active.
 */
export function syncSkyToBasemap(
    map: NativeMap | null,
    definition: BasemapDefinition | null | undefined
): void {
    if (!map) return;
    const wanted = _resolve(definition);
    if (_binding && _binding.map !== map) _forget();
    if (!_binding) {
        // Nothing declared and nothing written yet: the map is not even listened to.
        if (wanted.kind === "style") return;
        _binding = { map, wanted, touched: false, styleSky: undefined };
        map.on("style.load", _onStyleLoad);
        map.on("pitch", _onPitch);
    }
    _binding.wanted = wanted;
    _write(_binding);
}

/**
 * Forgets the sky of a map that goes away, and the map's declared sky. Runs when an application
 * is unmounted, with the basemap registry (`resetBasemapRegistry`). Writes NOTHING on the map:
 * the `style.load` and `pitch` listeners are detached, and the horizon fill taken off its
 * container.
 */
export function resetSky(): void {
    _forget();
    _mapSky = null;
}
