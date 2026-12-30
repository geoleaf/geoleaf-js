/*!
 * @geoleaf/core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * `raster-layer` capability — loads a layer whose definition declares `data.raster`.
 *
 * The source resolves through the basemaps' resolvers (`kernel/basemaps` barrel), the adapter
 * draws it at the layer's rank (`IMapAdapter.addRasterLayer`), and the layer enters the shared
 * layer state like a vector-tile layer — which is what gives it, unchanged, the layer manager's
 * row, the themes' visibility and the zoom-range painting. A raster layer holds no feature: its
 * entry carries none, and `geometryType: "raster"` tells the legend and the layer manager what
 * it is.
 */
import { GeoJSONShared } from "../../kernel/geojson/index.js";
import { atFirstDate, resolveRasterLayerSpec } from "../../kernel/basemaps/index.js";
import { getLog } from "../../utils/general/di-accessors.js";
import { getGeoLeaf } from "../../utils/general/geoleaf-global.js";
import { layerCredit } from "../../utils/general/layer-credit.js";
import { addOpacitySlider } from "./opacity-control.js";
import { whenStyleReady, type StyleReadyMap } from "../../utils/general/style-ready.js";
import type { IMapAdapter } from "../../contracts/map-adapter.contract.js";
import type { RasterLayerSpec, RasterSourceConfig } from "../../contracts/raster-layer.contract.js";
import type { GeoJSONLayerEntry, GeoJSONLayerDef } from "../../kernel/geojson/core-types.js";

/** What the loader hands over: a layer definition that may carry `data.raster`, and its credit. */
type RasterLayerDef = GeoJSONLayerDef & {
    zIndex?: unknown;
    time?: unknown;
    data?: { raster?: unknown; attribution?: unknown; licence?: unknown };
};

/** The geometry vocabulary a raster layer's state entry carries. */
export const RASTER_GEOMETRY = "raster";

type RasterAdapter = Pick<IMapAdapter, "addRasterLayer" | "setRasterOpacity" | "getNativeMap">;

function _adapter(): RasterAdapter | null {
    const Core = getGeoLeaf()?.Core as { getMap?: () => RasterAdapter | undefined } | undefined;
    return Core?.getMap?.() ?? null;
}

function _rasterOf(def: unknown): RasterSourceConfig | null {
    const raster = (def as RasterLayerDef | null)?.data?.raster;
    return raster && typeof raster === "object" ? (raster as RasterSourceConfig) : null;
}

/** The spec with every address at the first date the layer declares. */
function _atFirstDate(spec: RasterLayerSpec, time: unknown): RasterLayerSpec {
    return spec.source === "image"
        ? { ...spec, url: atFirstDate(spec.url, time) }
        : { ...spec, tiles: spec.tiles.map((tile) => atFirstDate(tile, time)) };
}

function _entry(
    layerId: string,
    layerLabel: string,
    def: RasterLayerDef,
    subIds: string[],
    spec: RasterLayerSpec
): GeoJSONLayerEntry {
    return {
        id: layerId,
        label: layerLabel,
        layer: null,
        visible: true,
        config: def,
        clusterGroup: null,
        features: [],
        geometryType: RASTER_GEOMETRY,
        isRaster: true,
        rasterOpacity: spec.opacity,
        rasterTemplate: spec.source === "image" ? [spec.url] : spec.tiles,
        currentStyle: null,
        _maplibreLayerId: layerId,
        _maplibreSubLayerIds: subIds,
        _visibility: {
            current: true,
            logicalState: true,
            source: "system",
            userOverride: false,
            themeOverride: false,
            themeDesired: null,
            zoomConstrained: false,
        },
    };
}

/** The `raster-layer` capability, mounted as `_RasterLayer` by its installer. */
const RasterLayer = {
    /**
     * Whether a layer definition declares a raster source.
     *
     * @param def - A layer definition.
     * @returns `true` when `data.raster` is an object.
     */
    shouldUseRaster(def: unknown): boolean {
        return _rasterOf(def) !== null;
    },

    /**
     * Resolves the layer's source, draws it at the layer's rank and records the layer in the
     * shared layer state.
     *
     * @param layerId - Layer id.
     * @param layerLabel - Display label.
     * @param def - The layer definition, carrying `data.raster`, and its credit (`data.attribution`
     *   or `data.raster.attribution`, then `data.licence`) shown in the map's attribution.
     * @returns The layer metadata the loader returns for any layer; `featureCount` is 0.
     * @throws When the map adapter cannot draw a raster layer, or the source does not resolve —
     *   the loader reports it as this layer's failure, and the other layers load.
     */
    async loadRasterLayer(
        layerId: string,
        layerLabel: string,
        def: RasterLayerDef
    ): Promise<{ id: string; label: string; featureCount: number }> {
        const cfg = _rasterOf(def);
        if (!cfg)
            throw new Error(`[GeoLeaf.RasterLayer] Layer "${layerId}" declares no data.raster.`);
        const adapter = _adapter();
        if (!adapter?.addRasterLayer) {
            throw new Error("[GeoLeaf.RasterLayer] The map adapter draws no raster layer.");
        }
        const zIndex = typeof def.zIndex === "number" ? def.zIndex : 0;
        const resolved = await resolveRasterLayerSpec(cfg, zIndex);
        if (!resolved) {
            throw new Error(
                `[GeoLeaf.RasterLayer] Layer "${layerId}": its raster source does not resolve.`
            );
        }
        // The credit every data layer shows: `data.raster.attribution` stands for
        // `data.attribution`, and `data.licence` follows either.
        const credit = layerCredit(def.data, resolved.attribution);
        const spec = { ...resolved, ...(credit !== "" && { attribution: credit }) };

        // The map's style first: at boot MapLibre throws on `addSource` while it loads.
        const styleMap = adapter.getNativeMap?.() as StyleReadyMap | null | undefined;
        if (typeof styleMap?.isStyleLoaded === "function") await whenStyleReady(styleMap);

        const subIds = adapter.addRasterLayer(layerId, _atFirstDate(spec, def.time));
        GeoJSONShared.state.layers.set(layerId, _entry(layerId, layerLabel, def, subIds, spec));
        const LayerManager = getGeoLeaf()?._GeoJSONLayerManager as
            { updateLayerVisibilityByZoom?: () => void } | undefined;
        LayerManager?.updateLayerVisibilityByZoom?.();
        // A row drawn before the layer loaded has no slider yet.
        addOpacitySlider(RasterLayer, layerId);

        getLog().info(`[GeoLeaf.RasterLayer] Raster layer loaded: ${layerId} (${cfg.kind})`);
        return { id: layerId, label: layerLabel, featureCount: 0 };
    },

    /**
     * Sets the opacity of a loaded raster layer, and records it on the layer's state entry so
     * that the layer manager's slider shows it.
     *
     * @param layerId - Layer id.
     * @param opacity - Opacity; bounded to 0..1.
     * @returns `true` when set; `false` for a layer that is not a loaded raster layer.
     */
    setOpacity(layerId: string, opacity: number): boolean {
        const entry = GeoJSONShared.state.layers.get(layerId);
        if (!entry?.isRaster) return false;
        const done = _adapter()?.setRasterOpacity?.(layerId, opacity) === true;
        if (done) entry.rasterOpacity = Math.max(0, Math.min(1, opacity));
        return done;
    },

    /**
     * The opacity a raster layer is drawn with.
     *
     * @param layerId - Layer id.
     * @returns The opacity, or `null` for a layer that is not a loaded raster layer.
     */
    getOpacity(layerId: string): number | null {
        const entry = GeoJSONShared.state.layers.get(layerId);
        return entry?.isRaster && typeof entry.rasterOpacity === "number"
            ? entry.rasterOpacity
            : null;
    },
};

export { RasterLayer };
