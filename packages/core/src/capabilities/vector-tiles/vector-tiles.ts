/*!
 * @geoleaf/core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Vector-tiles capability — orchestrator.
 *
 * Resolves vector-tile config / URL / style for a layer, then delegates all MapLibre
 * rendering to the adapter via `IMapAdapter.addVectorTileLayer` /
 * `updateVectorTileLayerStyle`. This capability no longer imports anything
 * from `adapters/maplibre/` — the engine-side builder lives in
 * `adapters/maplibre/maplibre-vector-tiles.ts`. Interaction binding mirrors the GeoJSON
 * loader (via `IMapAdapter.getNativeMap()` + the shared geojson binder), which are not
 * engine imports.
 */

import {
    bindFeatureInteractionEvents,
    GeoJSONShared,
    resolveLineHitTolerance,
} from "../../kernel/geojson/index.js";
import { getLog } from "../../utils/general/di-accessors.js";
import { buildVtLayerData } from "./vector-tiles-layer-data.js";
import { getGeoLeaf } from "../../utils/general/geoleaf-global.js";
import { layerCredit } from "../../utils/general/layer-credit.js";
import { normalizeProfilesBasePath } from "../../utils/general/profiles-base-path.js";
import { whenStyleReady, type StyleReadyMap } from "../../utils/general/style-ready.js";
import type { VectorTileLayerSpec } from "../../contracts/map-adapter.contract.ts";
import type {
    GeoJSONAdapter,
    GeoJSONCurrentStyle,
    GeoJSONNativeMap,
    GeoJSONSharedState,
} from "../../kernel/geojson/core-types.js";
import type { GeoJSONLoaderLog } from "../../kernel/geojson/loader/loader-types.js";
import { layerGeometry } from "../../kernel/config/index.js";
import type {
    LayerConfigModuleLike,
    LayerManagerModuleLike,
    VtConfig,
    VtLayerDef,
} from "./types.js";

const getState = (): GeoJSONSharedState => GeoJSONShared.state;

// ─── Config helpers ──────────────────────────────────────────────────────────

function _resolveProfileBasePath(def: VtLayerDef): {
    basePath: string;
    profileId: string | undefined;
    layerDir: string | undefined;
} {
    const Config = getGeoLeaf()?.Config;
    const dataCfg = Config && Config.get ? (Config.get("data") as Record<string, unknown>) : null;
    const basePath = normalizeProfilesBasePath(dataCfg?.profilesBasePath, "profiles");
    return { basePath, profileId: def._profileId, layerDir: def._layerDirectory };
}

async function _loadVtStyle(
    layerId: string,
    def: VtLayerDef,
    Log: GeoJSONLoaderLog
): Promise<GeoJSONCurrentStyle | null> {
    if (!def.styles || !def.styles.default) return null;
    try {
        const LayerConfig = getGeoLeaf()?._GeoJSONLayerConfig as LayerConfigModuleLike | undefined;
        return (await LayerConfig?.loadDefaultStyle?.(layerId, def)) ?? null;
    } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        Log.warn(`[VectorTiles] Could not load default style for ${layerId}:`, message);
        return null;
    }
}

/** Resolves the map adapter and asserts it exposes vector-tile rendering. */
function _resolveVtAdapter(): GeoJSONAdapter {
    const Core = getGeoLeaf()?.Core as { getMap?: () => GeoJSONAdapter | undefined } | undefined;
    const adapter = Core?.getMap?.() ?? null;
    if (!adapter || typeof adapter.addVectorTileLayer !== "function") {
        throw new Error("[VectorTiles] Map adapter with vector-tile support not available");
    }
    return adapter;
}

/**
 * The hit band of the layer's lines: none when its tiles are not interactive — the band only
 * serves a gesture — else the layer's tolerance, the profile's, or the default.
 */
function _vtLineHitTolerance(def: VtLayerDef, vtConfig: VtConfig): number {
    if (vtConfig.interactive === false) return 0;
    const Config = getGeoLeaf()?.Config;
    return resolveLineHitTolerance(def, Config?.get?.("ui.lineHitTolerance"));
}

/** Builds the engine-agnostic layer spec passed to the adapter. */
function _buildVtSpec(
    def: VtLayerDef,
    vtConfig: VtConfig,
    tileUrl: string,
    vtLayerName: string,
    styleData: GeoJSONCurrentStyle | null,
    state: GeoJSONSharedState
): VectorTileLayerSpec {
    const credit = layerCredit(def.data);
    return {
        tileUrl,
        sourceLayer: vtLayerName,
        // Voir `vector-tiles-layer-data.ts` : même consolidation, même repli.
        geometryType: layerGeometry(def, "polygon"),
        zIndex: typeof def.zIndex === "number" ? def.zIndex : 0,
        lineHitTolerance: _vtLineHitTolerance(def, vtConfig),
        source: {
            ...(vtConfig.minZoom !== undefined && { minZoom: vtConfig.minZoom }),
            ...(vtConfig.maxNativeZoom !== undefined && {
                maxNativeZoom: vtConfig.maxNativeZoom,
            }),
            ...(vtConfig.scheme !== undefined && { scheme: vtConfig.scheme }),
            ...(vtConfig.bounds !== undefined && { bounds: vtConfig.bounds }),
        },
        subLayerZoom: {
            ...(vtConfig.minZoom !== undefined && { minZoom: vtConfig.minZoom }),
            ...(vtConfig.maxZoom !== undefined && { maxZoom: vtConfig.maxZoom }),
        },
        style: {
            ...(state.options.defaultStyle !== undefined && {
                defaultStyle: state.options.defaultStyle,
            }),
            ...((styleData?.defaultStyle ?? styleData?.style) !== undefined && {
                resolvedStyle: styleData?.defaultStyle ?? styleData?.style,
            }),
            ...(styleData?.styleRules !== undefined && { styleRules: styleData.styleRules }),
        },
        ...(credit !== "" && { attribution: credit }),
    };
}

/**
 * The style a re-style applies: `defaultStyle`, else `style`, else the style data ITSELF when it is
 * already a flat paint.
 *
 * 🛑 The style selector hands over a FLAT paint (`{ color, weight, …, styleRules }`), unwrapped from
 * the style file: with neither `defaultStyle` nor `style` in it, nothing was resolved, and a style
 * change dropped the layer back to its base defaults.
 *
 * @param styleData - What `setLayerStyle` received.
 * @returns The style to apply, or `undefined` when there is none.
 */
function _resolvedStyleOf(styleData: GeoJSONCurrentStyle | null): unknown {
    if (!styleData) return undefined;
    const wrapped = styleData.defaultStyle ?? styleData.style;
    if (wrapped !== undefined) return wrapped;
    const { styleRules: _rules, ...flat } = styleData as Record<string, unknown>;
    return Object.keys(flat).length > 0 ? flat : undefined;
}

// ─── Tile address ────────────────────────────────────────────────────────────

/** The scheme MapLibre resolves through the handler the adapter registers at init. */
const PMTILES_SCHEME = "pmtiles://";

/** A `.pmtiles` file, whatever query string or fragment follows it. */
const PMTILES_FILE = /\.pmtiles(?:[?#]|$)/i;

/** An address the page can reach without a profile directory: absolute, or root-relative. */
function _isAddressable(url: string): boolean {
    return url.startsWith("http") || url.startsWith("//") || url.startsWith("/");
}

/**
 * The address the engine is given for a declared `tilesUrl`: a `{z}/{x}/{y}` template unchanged, a
 * PMTiles archive as `pmtiles://<archive>` — `null` when neither is reachable.
 *
 * 🛑 An archive handed over as a tile template draws nothing and says nothing: the engine fetches
 * the whole file, without a range, for every tile, and decodes no tile from it. Only the
 * `pmtiles://` scheme reads the archive by range.
 *
 * @param url - The declared `tilesUrl`.
 * @returns The engine address, or `null` for a relative or unreachable URL.
 */
function _engineTileUrl(url: string): string | null {
    if (url.startsWith(PMTILES_SCHEME)) {
        return _isAddressable(url.slice(PMTILES_SCHEME.length)) ? url : null;
    }
    if (!_isAddressable(url)) return null;
    return PMTILES_FILE.test(url) ? `${PMTILES_SCHEME}${url}` : url;
}

// ─── VectorTiles module ──────────────────────────────────────────────────────

const VectorTiles = {
    /**
     * Determines if a layer definition should use vector tiles.
     * Returns true only when the VT config provides an **absolute** tile URL: a `{z}/{x}/{y}`
     * template, a `.pmtiles` archive, or a `pmtiles://` address of one.
     * Relative paths (auto-generated from profile structure) are not used
     * because PBF files may not exist — the layer falls back to GeoJSON, and a warning says so.
     */
    shouldUseVectorTiles(def: VtLayerDef): boolean {
        const vtConfig = this._getVTConfig(def);
        // `enabled: true` arms it, and nothing else does: removing the key hands the layer back to
        // GeoJSON, as the spec says — only `false` used to.
        if (!vtConfig || vtConfig.enabled !== true) return false;
        // Only use VT when an explicit absolute URL is configured.
        // Relative tile paths (auto-generated) may point to non-existent PBF files.
        const url = vtConfig.tilesUrl;
        if (url && _engineTileUrl(url) !== null) return true;
        getLog().warn(
            `[VectorTiles] Layer "${def.id ?? "?"}" enables vector tiles without an absolute \`tilesUrl\`: ` +
                "it is read as GeoJSON. `tilesDirectory` alone names no address."
        );
        return false;
    },

    /**
     * Extracts the vectorTiles config block from a layer definition.
     * Supports both `def.vectorTiles` and `def.data.vectorTiles`.
     */
    _getVTConfig(def: VtLayerDef | null): VtConfig | null {
        if (!def) return null;
        if (def.vectorTiles && typeof def.vectorTiles === "object") return def.vectorTiles;
        if (def.data?.vectorTiles && typeof def.data.vectorTiles === "object") {
            return def.data.vectorTiles;
        }
        return null;
    },

    /**
     * Resolves the full tile URL template from the layer definition. A PMTiles archive — a
     * `.pmtiles` file or a `pmtiles://` address — resolves to its `pmtiles://` address.
     *
     * ⚠️ The `tilesDirectory` fallback below is UNREACHABLE from the production flow,
     * and deliberately so. `_createVectorTileLayer` only calls this after
     * `shouldUseVectorTiles()` has returned true, and that guard requires an ABSOLUTE
     * `tilesUrl` — so by the time we get here, the first branch always wins. The
     * derived `…/{z}/{x}/{y}.pbf` path is therefore dead code *in practice*.
     *
     * It is kept, not purged. Two reasons: it is covered by
     * 13 assertions across `__tests__/geojson/vector-tiles.test.ts` and
     * `__tests__/config/s13-layer-data.test.ts`, several of them asserting the derived
     * path specifically; and it becomes live again the moment the absolute-URL guard is
     * relaxed, which is what "arming" a profile's vector tiles would mean. Removing it
     * would delete tested behaviour to fix a promise that was really a data problem —
     * six layers of the former test-bench profile that declared `enabled:true` without a `tilesUrl` have
     * been disarmed in the profiles instead.
     */
    _resolveTileUrl(def: VtLayerDef, vtConfig: VtConfig): string | null {
        const directUrl = vtConfig.tilesUrl;
        const engineUrl = directUrl ? _engineTileUrl(directUrl) : null;
        if (engineUrl) return engineUrl;

        const { basePath: profilesBasePath, profileId, layerDir } = _resolveProfileBasePath(def);
        if (!profileId || !layerDir) return vtConfig.tilesUrl || null;

        const tilesDir = vtConfig.tilesDirectory || "tiles";
        return `${profilesBasePath}/${profileId}/${layerDir}/${tilesDir}/{z}/{x}/{y}.pbf`;
    },

    /**
     * Creates a vector tile layer by delegating to the adapter, then binds
     * interactions, records shared state and arms the labels the layer declares.
     * The adapter builds one `vector` source and up to 3 render layers
     * (fill/line/circle) from the resolved spec.
     *
     * @param layerId - Unique layer ID.
     * @param layerLabel - Display label.
     * @param def - Normalised layer definition (must include vectorTiles block).
     * @param _baseOptions - Base options (unused in MapLibre mode).
     * @returns Layer metadata.
     */
    async loadVectorTileLayer(
        layerId: string,
        layerLabel: string,
        def: VtLayerDef,
        _baseOptions: Record<string, unknown>
    ): Promise<{ id: string; label: string; featureCount: number; isVectorTile: boolean }> {
        const Log = getLog();
        const state = getState();
        const vtConfig = this._getVTConfig(def);
        if (!vtConfig) throw new Error(`[VectorTiles] No vectorTiles config for ${layerId}`);

        const tileUrl = this._resolveTileUrl(def, vtConfig);
        if (!tileUrl) throw new Error(`[VectorTiles] Cannot resolve tile URL for ${layerId}`);

        const styleData = await _loadVtStyle(layerId, def, Log);
        // `def.id` is always present on a normalised layer definition by this point.
        const vtLayerName = (vtConfig.layerName || def.id) as string;

        const adapter = _resolveVtAdapter();

        Log.info(
            `[GeoLeaf.VectorTiles] Creating VT layer: ${layerId} (source-layer: ${vtLayerName})`
        );
        Log.debug(`[GeoLeaf.VectorTiles] URL template: ${tileUrl}`);

        // 🛑 THE MAP'S STYLE FIRST. At boot the profile loader reaches here while the map's own
        // style is still loading, and MapLibre THROWS on `addSource` then ("Style is not done
        // loading"): the layer failed, and only a later pass of the theme applier created it. The
        // GeoJSON path only escapes by the latency of its data fetch; this one has no fetch to
        // hide behind.
        const styleMap = adapter.getNativeMap?.() as StyleReadyMap | null | undefined;
        if (typeof styleMap?.isStyleLoaded === "function") await whenStyleReady(styleMap);

        // Delegate all MapLibre building to the adapter (source + sub-layers + registry).
        const spec = _buildVtSpec(def, vtConfig, tileUrl, vtLayerName, styleData, state);
        const createdSubIds = adapter.addVectorTileLayer?.(layerId, spec) ?? [];

        // Bind interactions — same explicit pattern as the GeoJSON loader, via the
        // interface (`getNativeMap`) + the shared geojson binder. Neither is an engine import.
        if (vtConfig.interactive !== false) {
            const nativeMap = adapter.getNativeMap?.() as GeoJSONNativeMap | null;
            if (nativeMap) bindFeatureInteractionEvents(layerId, def, nativeMap, createdSubIds);
        }

        // Store layer data in shared state.
        const { basePath: profilesBasePath } = _resolveProfileBasePath(def);
        const layerBasePath = `${profilesBasePath}/${def._profileId}/${def._layerDirectory}`;
        const layerData = buildVtLayerData({
            layerId,
            layerLabel,
            def,
            vtLayerName,
            tileUrl,
            styleData,
            createdSubIds,
            layerBasePath,
        });
        state.layers.set(layerId, layerData);

        // Trigger visibility check.
        const LayerManager = getGeoLeaf()?._GeoJSONLayerManager as
            LayerManagerModuleLike | undefined;
        if (LayerManager) {
            LayerManager.updateLayerVisibilityByZoom?.();
        }

        // Arm the declared labels, on the GeoJSON loader's own condition (a style was loaded, or
        // the definition enables labels). A theme that re-styles the layer arms them too, but a
        // layer created through `Layers.create()` is re-styled by none.
        if (styleData || def.labels?.enabled === true) {
            getGeoLeaf()?.Labels?.initializeLayerLabels(layerId);
        }

        Log.info(`[GeoLeaf.VectorTiles] VT layer loaded: ${layerId}`);
        return { id: layerId, label: layerLabel, featureCount: 0, isVectorTile: true };
    },

    /**
     * Updates the style of an existing VT layer via the adapter.
     */
    updateLayerStyle(layerId: string, styleData: GeoJSONCurrentStyle | null): void {
        const Log = getLog();
        const state = getState();
        const layerData = state.layers.get(layerId);
        if (!layerData || !layerData.isVectorTile) return;

        const Core = getGeoLeaf()?.Core as
            { getMap?: () => GeoJSONAdapter | undefined } | undefined;
        const adapter = Core?.getMap?.();
        if (!adapter?.updateVectorTileLayerStyle) return;

        const subLayerIds: string[] = layerData._maplibreSubLayerIds || [];
        const resolved = _resolvedStyleOf(styleData);
        adapter.updateVectorTileLayerStyle(layerId, subLayerIds, {
            ...(state.options.defaultStyle !== undefined && {
                defaultStyle: state.options.defaultStyle,
            }),
            ...(resolved !== undefined && { resolvedStyle: resolved }),
            ...(styleData?.styleRules !== undefined && { styleRules: styleData.styleRules }),
        });

        layerData.currentStyle = styleData;
        Log.debug(`[GeoLeaf.VectorTiles] Style updated for ${layerId}`);
    },
};

export { VectorTiles };
