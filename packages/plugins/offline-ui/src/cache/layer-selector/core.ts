/*!
 * @geoleaf-plugins/offline-ui
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * GeoLeaf Storage - Layer Selector / Core
 * @version 3.0.1
 */

import {
    Log,
    fetchWithTimeout,
    isUnknownRecord,
    errorMessage,
    coreConfigGet as configGet,
    readProfilesBasePath,
    tLabel as t,
} from "@geoleaf/host-runtime";
// Through the core's published `exports` map, no longer via an alias to its
// SOURCES. PURE, import-free function: embedding it in the bundle is safe (no
// identity to share, unlike the singletons that go through the namespace).
import { resolveProfileLayers } from "@geoleaf/core/kernel/config/profile-layers.js";
import { DOMSecurity } from "../../utils/core-utils.js";
import { beginCacheStatusPass, getLayerConfig } from "./config-cache.js";
import type {
    LayerSelectorAPI,
    LayerLike,
    BasemapLike,
    SavedSelection,
    TableFill,
} from "./layer-selector-types.js";
// Plugin helper — signature (tag, className, parent). The core helper's signature
// is (tag, props, ...children): passing the parent as the 3rd arg there would
// append it AS A CHILD of the new element, detaching the layers container.
import { createElement } from "../../utils/dom-helpers.js";

const LS = {} as LayerSelectorAPI;
// —— State properties (shared across all sub-modules via 'this') ——

LS._control = null;
LS._selectAllCheckbox = null;
LS._layersContent = null;
LS._eventListeners = [];
LS._layers = [];
LS._basemaps = [];
LS._fill = null;
LS._run = null;
LS._isDownloading = false;
LS._deferredSave = null;

// —— Methods ——

Object.assign(LS, {
    init(this: LayerSelectorAPI, control: unknown, layersContent: HTMLElement) {
        this._control = control;
        this._layersContent = layersContent;
        this._eventListeners = [];
        this._fill = null;
    },

    /**
     * Declares that the table is not whole yet — from the moment the window opens, and not only
     * while {@link populate} runs: a zone can be chosen in between.
     *
     * @returns The filling, which {@link populate} ends.
     */
    beginFill(this: LayerSelectorAPI): TableFill {
        let settle: (filled: boolean) => void = () => {};
        const done = new Promise<boolean>((resolve) => (settle = resolve));
        const fill: TableFill = {
            done,
            end: (filled) => {
                if (filled && this._fill === fill) this._fill = null;
                settle(filled);
            },
        };
        this._fill = fill;
        return fill;
    },

    async populate(this: LayerSelectorAPI) {
        const content = this._layersContent;
        if (!content) return;

        const fill = this._fill ?? this.beginFill();
        // 🛑 A second call — the profile loaded while the table fills — starts the table over,
        // and the first gives way: finishing, it declared whole a table that was not its own,
        // and what was saved was the boxes the second had drawn so far.
        const run = { fill };
        this._run = run;
        const isCurrent = (): boolean => this._run === run;
        try {
            const profileId = configGet("data.activeProfile", "") as string;
            if (!profileId) return;

            // One fresh manifest read for the whole table instead of one per row.
            beginCacheStatusPass();

            const layers = await _profileLayers(profileId);
            if (!layers) return;

            const savedSelection = await this.loadSelection(profileId);
            if (!isCurrent()) return;

            DOMSecurity.clearElementFast(content);
            const table = createElement("table", "gl-cache-layers__table", content);
            this._createTableHeader(table);
            const tbody = createElement("tbody", "", table);

            if (!(await _fillRows(this, tbody, { layers, savedSelection, isCurrent }))) return;

            // The table is whole: what reads its boxes may read them — the save below first.
            fill.end(true);

            if (_isUnsaved(savedSelection)) {
                Log.info("[LayerSelector] No saved selection, saving initial state");
                await this.saveSelection();
            }
        } catch (error) {
            Log.error(`[LayerSelector] Failed to populate: ${errorMessage(error)}`);
            if (isCurrent()) _showLoadError(content);
        } finally {
            await _settleFill(this, run);
        }
    },

    cleanup(this: LayerSelectorAPI) {
        if (!this._eventListeners) return;

        for (const listener of this._eventListeners) {
            try {
                listener.element.removeEventListener(listener.event, listener.handler);
            } catch (error) {
                console.warn("[LayerSelector] Error removing listener:", error);
            }
        }

        this._eventListeners = [];
        Log.debug("[LayerSelector] Cleanup completed - all listeners removed");
    },
});

if (Log) {
    Log.info("[LayerSelector] Core module loaded");
}

/**
 * Ends a filling on every way out of `populate`. A table already whole is not touched; any other
 * way out left it without its rows — unless the call that took over fills it: this one is then
 * answered with that one's table.
 */
async function _settleFill(self: LayerSelectorAPI, run: { fill: TableFill }): Promise<void> {
    if (self._run === run || self._run?.fill !== run.fill) run.fill.end(false);
    else await run.fill.done;
}

/**
 * The active profile's layers, read from the served `profile.json` and the file it references.
 *
 * @returns The layers, or `null` when the profile cannot be read — said in the console.
 */
async function _profileLayers(profileId: string): Promise<LayerLike[] | null> {
    // Read through the plugins' copy of the core rule (trimmed, no trailing slash): a
    // relative base keeps the app working at the origin root or under a sub-directory,
    // an absolute one points at another server. Matches the core + download path.
    const profilesBasePath = readProfilesBasePath();
    const profileUrl = `${profilesBasePath}/${profileId}/profile.json`;
    const profileResponse = await fetchWithTimeout(fetch, profileUrl, {}, 10000);
    if (!profileResponse.ok) {
        Log.error(
            `[LayerSelector] Failed to load profile (${profileResponse.status}): ${profileUrl}`
        );
        return null;
    }
    const body: unknown = await profileResponse.json();
    if (!isUnknownRecord(body)) {
        Log.error(`[LayerSelector] Profile is not an object: ${profileUrl}`);
        return null;
    }
    const profile: { layers?: LayerLike[]; Files?: { layersFile?: string } } = body;

    // The served profile.json does not inline `layers`; they live in the
    // file referenced by Files.layersFile (layers.json). Resolve them so
    // the selector can list the profile's layers.
    const layers = await resolveProfileLayers(profile, profileId, profilesBasePath, {
        onWarn: (message) => Log.warn(message),
    });
    return Array.isArray(layers) ? layers : [];
}

/** Whether the profile cache and the tile cache are on — on when the key is absent. */
function _cacheFlags(): { profile: boolean; tiles: boolean } {
    // ANO-078: fallback aligned to the cache subsystem default (true/true).
    // The cache engine (cache-manager/downloader/selection-cache + core init)
    // defaults these flags to true, so the UI must display rows as enabled when
    // the key is absent — otherwise rows render greyed-out while caching is ON.
    return {
        profile: configGet("modules.offline.cache.enableProfileCache", true),
        tiles: configGet("modules.offline.cache.enableTileCache", true),
    };
}

/** The directory a layer's files are cached under: sliced from its config file, or deduced. */
function _layerDirOf(layer: LayerLike): string | undefined {
    if (layer.configFile) {
        return layer.configFile.substring(0, layer.configFile.lastIndexOf("/"));
    }
    return layer.inlineConfig && layer.id ? `layers/${layer.id}` : undefined;
}

/** Fills in a layer's `layerDir` and `dataFile` — what its row's size and cache state read. */
async function _resolveLayerFiles(layer: LayerLike): Promise<void> {
    // ⚠️ `hasInlineConfig` ADDED to the trace: the trace is what
    // allowed diagnosing the defect, and it then said ONLY
    // `hasConfigFile`. On a templated layer it printed `false`
    // everywhere, without distinguishing "no config" from "config
    // of another provenance".
    Log.debug(`[LayerSelector] Processing layer ${layer.id}:`, {
        hasConfigFile: !!layer.configFile,
        configFile: layer.configFile,
        hasInlineConfig: !!layer.inlineConfig,
        hasLayerDir: !!layer.layerDir,
    });

    // 🛑 TWO PROVENANCES FOR `layerDir`, NOT ONE.
    //
    // This block only knew `configFile`, from which it derived the
    // directory by string slicing. A templated layer has none:
    // neither `layerDir` nor `dataFile` were set,
    // `estimateLayerSize` had no URL for its HEAD, and
    // `isLayerCached` (`selection-cache.ts`) ended up with an
    // EMPTY `searchUrls` — hence "not cached", definitively and
    // whatever gets downloaded.
    //
    // For an inline config the directory is not sliced, it is
    // DEDUCED: `layers/<id>`, the convention `resource-enumerator`
    // applies when it caches the layer
    // (`_addInlineConfigResource`). Reusing its convention rather
    // than inventing one is what guarantees the URL looked up here
    // and the URL written there are the same.
    if (layer.layerDir) return;
    const layerDir = _layerDirOf(layer);
    if (!layerDir) return;
    layer.layerDir = layerDir;
    Log.debug(`[LayerSelector] Set layerDir to: ${layerDir}`);

    // Side effect kept deliberately: `estimateLayerSize` builds its
    // HEAD url from `layer.dataFile`, which only this pass fills in.
    // ⚠️ `getLayerConfig` serves the inline config from
    // memory, so this `dataFile` comes from
    // `expandLayerTemplates`, which normalises it via
    // `layerDataPath` — one derivation in the whole repo,
    // and the plugin does not have to redo it.
    const layerConfig = await getLayerConfig(layer);
    if (layerConfig?.dataFile) {
        layer.dataFile = layerConfig.dataFile;
        Log.debug(`[LayerSelector] Set dataFile to: ${layerConfig.dataFile}`);
    }
}

/** Whether nothing was ever saved of the selection: neither layers nor basemaps. */
const _isUnsaved = (saved: SavedSelection | null): boolean => !saved?.layers && !saved?.basemaps;

/** Replaces the table by the message of a profile that could not be listed. */
function _showLoadError(content: HTMLElement): void {
    DOMSecurity.clearElementFast(content);
    const errorDiv = document.createElement("div");
    errorDiv.className = "gl-cache-layers__error";
    errorDiv.textContent = t("storage.layers.loadError");
    content.appendChild(errorDiv);
}

/**
 * Renders one row per layer, then one per offline basemap, and records both lists.
 *
 * @returns `false` when another filling took over: the rows left are its own to draw.
 */
async function _fillRows(
    api: LayerSelectorAPI,
    tbody: HTMLTableSectionElement,
    from: {
        layers: LayerLike[];
        savedSelection: SavedSelection | null;
        isCurrent: () => boolean;
    }
): Promise<boolean> {
    const flags = _cacheFlags();
    api._layers = [];
    api._basemaps = [];

    for (const layer of from.layers) {
        await _resolveLayerFiles(layer);
        if (!from.isCurrent()) return false;
        api._layers.push(layer);
        await api.createLayerRow(tbody, layer, from.savedSelection, flags.profile);
        if (!from.isCurrent()) return false;
    }

    for (const basemap of _offlineBasemaps()) {
        Log.debug(`[LayerSelector] Processing basemap for row:`, {
            id: basemap.id,
            offline: basemap.offline,
            hasBounds: !!basemap.offlineBounds,
            boundsValue: basemap.offlineBounds,
        });
        api._basemaps.push(basemap);
        await api.createBasemapRow(tbody, basemap, from.savedSelection, flags.tiles);
        if (!from.isCurrent()) return false;
    }
    return true;
}

/** The basemaps the profile declares for offline use. */
function _offlineBasemaps(): BasemapLike[] {
    const basemaps = configGet("basemaps", {}) as Record<string, BasemapLike>;
    Log.debug(`[LayerSelector] All basemaps from Config:`, basemaps);
    const offlineBasemaps = Object.values(basemaps).filter((bm) => bm.offline === true);
    Log.debug(`[LayerSelector] Offline basemaps:`, offlineBasemaps);
    return offlineBasemaps;
}

const LayerSelectorCore = LS;

export { LayerSelectorCore, LS };
