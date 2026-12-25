/*!
 * @geoleaf-plugins/offline-ui
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * GeoLeaf Storage - Layer Selector / Selection & Cache
 * @version 3.0.1
 */

import {
    Log,
    errorMessage,
    coreConfigGet as configGet,
    isAbsoluteHttpUrl,
    readProfilesBasePath,
    tLabel as t,
} from "@geoleaf/host-runtime";
import { DOMSecurity } from "../../utils/core-utils.js";
import { StorageContract } from "../../shared/storage-contract.js";
import { updateSelection } from "../selection-writer.js";
import { estimateVectorZone } from "../../sync/vector-zone-estimate.js";
import { LS } from "./core.js";
import { beginCacheStatusPass, getCacheStatusOnce, getLayerConfig } from "./config-cache.js";
import { renderLayerCacheCell } from "./cache-cell.js";
import { layerStoredData, storedDataAddress } from "./layer-stored-data.js";
import {
    basemapUrlPrefixes,
    matchesBasemap,
    matchesLayer,
    normalizeResourceUrl,
} from "./cache-match.js";
import type {
    LayerLike,
    BasemapLike,
    SavedSelection,
    LayerSelectorAPI,
    LayerCacheState,
} from "./layer-selector-types.js";

/**
 * Download-size tiers driving the warning banner.
 *
 * ⚠️ PLUGINS S7 — these used to be THREE constants for TWO tiers: a module-level
 * `QUOTA_CRITICAL` and a function-local `WIFI_SIZE_BYTES`, both worth exactly
 * 1 GB. The critical branch was entered on `totalSize > WIFI_SIZE_BYTES` and
 * then re-tested `totalSize > QUOTA_CRITICAL` to pick between two renderings —
 * a test that could not be false, since both sides were the same number. Its
 * whole "else" arm (the `ATTENTION: … MB` / `WiFi recommended` variant) was
 * therefore UNREACHABLE, and duplicated what the tier below already renders.
 * Collapsed to the two tiers the numbers actually describe; no visible change.
 */
const CACHE_SIZE_CRITICAL = 1 * 1024 * 1024 * 1024;
const CACHE_SIZE_WARNING = 300 * 1024 * 1024;

/** One rendered warning banner: icon, bold lead, optional inline detail, sub-line. */
interface WarningSpec {
    /**
     * ⚠️ Full, LITERAL class list — never assembled from a variant suffix.
     * `verify-purgecss` reads the sources to decide which selectors are alive,
     * and a name built by template is invisible to it (PLUGINS S2).
     */
    variantClass: string;
    icon: string;
    title: string;
    detail?: string;
    hint: string;
}

/** Replaces the banner's content with a single warning item and reveals it. */
function _renderWarning(warningEl: HTMLElement, spec: WarningSpec): void {
    DOMSecurity.clearElementFast(warningEl);

    const warningItem = document.createElement("div");
    warningItem.className = spec.variantClass;

    const iconSpan = document.createElement("span");
    iconSpan.className = "gl-cache-warning__icon";
    iconSpan.textContent = spec.icon;
    // Drawn, not read: the title that follows says the same (RGAA 13.5).
    iconSpan.setAttribute("aria-hidden", "true");
    warningItem.appendChild(iconSpan);

    const textSpan = document.createElement("span");
    textSpan.className = "gl-cache-warning__text";

    const strong = document.createElement("strong");
    strong.textContent = spec.title;
    textSpan.appendChild(strong);

    if (spec.detail) textSpan.appendChild(document.createTextNode(spec.detail));
    textSpan.appendChild(document.createElement("br"));

    const small = document.createElement("small");
    small.textContent = spec.hint;
    textSpan.appendChild(small);

    warningItem.appendChild(textSpan);
    warningEl.appendChild(warningItem);
    warningEl.style.display = "block";
}

Object.assign(LS, {
    async loadSelection(this: LayerSelectorAPI, profileId: string): Promise<SavedSelection | null> {
        try {
            const Storage = StorageContract.Cache?.Storage;
            if (!Storage) return null;
            return (await Storage.loadLayerSelection(profileId)) as SavedSelection | null;
        } catch (error) {
            Log.error(`[LayerSelector] Failed to load selection: ${errorMessage(error)}`);
            return null;
        }
    },

    /**
     * Saves the ticked layers and basemaps, once the table shows all of them.
     *
     * 🛑 **A TABLE STILL FILLING IS NOT A SELECTION.** The boxes present are read, and what is
     * written becomes the whitelist of the preparation. Choosing a zone, or ticking a box, while
     * the rows were coming kept a partial list, or an empty one: the preparation skipped every
     * other layer and announced a success. The save waits for the table; when the table could
     * not be loaded, nothing is written and the selection already kept stands.
     *
     * @returns When the selection is written, or given up.
     */
    saveSelection(this: LayerSelectorAPI): Promise<void> {
        if (!this._fill) return this._writeSelection();
        // One write for all those asked meanwhile: it reads the boxes when the table is whole.
        this._deferredSave ??= this._saveOnceFilled().finally(() => {
            this._deferredSave = null;
        });
        return this._deferredSave;
    },

    async _saveOnceFilled(this: LayerSelectorAPI) {
        // Re-read after each wait: a window reopened meanwhile fills another table.
        while (this._fill) {
            const fill = this._fill;
            const filled = await fill.done;
            if (!filled && this._fill === fill) return;
        }
        await this._writeSelection();
    },

    async _writeSelection(this: LayerSelectorAPI) {
        if (!this._layersContent) return;

        try {
            const profileId = configGet("data.activeProfile", "") as string;
            if (!profileId) return;

            // The download zone chosen in the ZONE accordion is read here for the ESTIMATE
            // below; what is WRITTEN keeps the zone the store holds at the write's own turn —
            // see `updateSelection`, which is what keeps the two writers from erasing each
            // other's half.
            const prior = await this.loadSelection(profileId);
            const vectorZone = prior?.vectorZone;

            const checkboxes = this._layersContent.querySelectorAll('input[type="checkbox"]');
            const selection: SavedSelection & {
                layers: string[];
                basemaps: string[];
                styles: Record<string, string>;
            } = {
                layers: [],
                basemaps: [],
                styles: {},
                includeTiles: configGet("modules.offline.cache.enableTileCache", true),
                timestamp: Date.now(),
                totalEstimatedSize: 0,
                ...(vectorZone ? { vectorZone } : {}),
            };

            const selectedLayers: string[] = [];
            const selectedBasemaps: string[] = [];

            checkboxes.forEach((cb: Element) => {
                const input = cb as HTMLInputElement;
                if (input.checked) {
                    if (input.dataset.layerId) {
                        selection.layers.push(input.dataset.layerId);
                        selectedLayers.push(input.dataset.layerId);
                    } else if (input.dataset.basemapId) {
                        selection.basemaps.push(input.dataset.basemapId);
                        selectedBasemaps.push(input.dataset.basemapId);
                    }
                }
            });

            // What cannot be prepared still has to be known at a start off the network.
            const unavailable = this._layersContent.querySelectorAll<HTMLInputElement>(
                "[data-offline-unavailable] input[data-layer-id]"
            );
            selection.describedLayers = [...unavailable].map((box) => box.dataset.layerId ?? "");

            const styleSelects = this._layersContent.querySelectorAll(
                ".gl-cache-layers__style-select"
            );
            const styles: [string, string][] = [];
            styleSelects.forEach((select: Element) => {
                const row = (select as HTMLElement).closest(".gl-cache-layers__row");
                const checkbox = row?.querySelector<HTMLInputElement>("input[data-layer-id]");
                if (checkbox?.checked && checkbox.dataset.layerId) {
                    styles.push([checkbox.dataset.layerId, (select as HTMLSelectElement).value]);
                }
            });
            // Own properties, whatever the id: `styles[id] = …` would reach a setter on `__proto__`.
            selection.styles = Object.fromEntries(styles);

            let totalBytes = 0;

            for (const layerId of selectedLayers) {
                const layer = this._layers.find((l: LayerLike) => l.id === layerId);
                if (layer) {
                    const layerSize = await this.estimateLayerSize(layer);
                    totalBytes += layerSize;
                }
            }

            for (const basemapId of selectedBasemaps) {
                const basemap = this._basemaps.find((b: BasemapLike) => b.id === basemapId);
                if (
                    basemap &&
                    basemap.offlineBounds &&
                    basemap.cacheMinZoom != null &&
                    basemap.cacheMaxZoom != null
                ) {
                    const estimate = this.estimateBasemapSize(basemap);
                    totalBytes += estimate.estimatedSize;
                }
            }

            // Add the vector basemap download estimate when a zone is set and a
            // MapLibre (vector) basemap is selected.
            if (vectorZone) {
                const hasVectorBasemap = selectedBasemaps.some((id) => {
                    const bm = this._basemaps.find((b: BasemapLike) => b.id === id) as
                        (BasemapLike & { type?: string; style?: string; url?: string }) | undefined;
                    return !!bm && (bm.type === "maplibre" || (!!bm.style && !bm.url));
                });
                if (hasVectorBasemap) {
                    totalBytes += estimateVectorZone(vectorZone).bytes;
                }
            }

            selection.totalEstimatedSize = totalBytes;

            await updateSelection(profileId, (current) => ({
                ...selection,
                // Its own half, as the store holds it now: this writer does not own the zone.
                ...(current.vectorZone ? { vectorZone: current.vectorZone } : {}),
            }));

            Log.debug(
                `[LayerSelector] Selection saved: ${selection.layers.length} layers, ${selection.basemaps.length} basemaps, ${(totalBytes / 1024 / 1024 / 1024).toFixed(2)} GB`
            );
        } catch (error) {
            console.error("[LayerSelector] saveSelection error:", error);
            Log.error(`[LayerSelector] Failed to save selection: ${errorMessage(error)}`);
        }
    },

    async handleSelectAllChange(this: LayerSelectorAPI) {
        if (!this._layersContent || !this._selectAllCheckbox) return;

        const checkboxes = this._layersContent.querySelectorAll(
            'input[type="checkbox"]:not(.gl-cache-layers__select-all):not(:disabled)'
        );
        checkboxes.forEach((cb) => {
            (cb as HTMLInputElement).checked = this._selectAllCheckbox!.checked;
        });

        await this.saveSelection();
        await this.updateWarning();
    },

    updateSelectAllCheckbox(this: LayerSelectorAPI) {
        if (!this._layersContent || !this._selectAllCheckbox) return;

        const checkboxes = this._layersContent.querySelectorAll(
            'input[type="checkbox"]:not(.gl-cache-layers__select-all):not(:disabled)'
        );
        const checkedCount = Array.from(checkboxes).filter(
            (cb) => (cb as HTMLInputElement).checked
        ).length;

        this._selectAllCheckbox.checked =
            checkboxes.length > 0 && checkedCount === checkboxes.length;
        this._selectAllCheckbox.indeterminate =
            checkedCount > 0 && checkedCount < checkboxes.length;
    },

    /**
     * The state the row of the given layer shows in its cache column.
     *
     * A layer read by window is `unavailable` whatever the manifest holds: the preparation
     * never downloads its file, so no download can turn its mark. For the same reason a layer
     * read from a network source that is not downloaded — a remote image, tiles, a raster
     * service, a live feed without a snapshot — is `online`: its stored configuration says
     * nothing of what it shows.
     *
     * @returns `unavailable`, `online`, `cached` or `missing`.
     */
    async layerCacheState(this: LayerSelectorAPI, layer: LayerLike): Promise<LayerCacheState> {
        const stored = layerStoredData(await getLayerConfig(layer));
        if (stored.kind === "windowed") return "unavailable";
        if (stored.kind === "online") return "online";
        return (await this.isLayerCached(layer)) ? "cached" : "missing";
    },

    async isLayerCached(this: LayerSelectorAPI, layer: LayerLike) {
        try {
            const profileId = configGet("data.activeProfile", "") as string;
            if (!profileId) return false;

            const status = await getCacheStatusOnce(profileId);
            if (!status || !status.resources || status.resources.length === 0) {
                Log.debug(`[LayerSelector] No cached resources for profile ${profileId}`);
                return false;
            }

            Log.debug(
                `[LayerSelector] Checking ${layer.id} against ${status.resources.length} cached resources`
            );

            // 🛑 THE MARK IS JUDGED ON THE DATA, NEVER ON THE CONFIGURATION ALONE. It used to
            // search both addresses and take either: a layer whose configuration was stored
            // and whose entities were not read "cached", and came back empty off the network.
            // And for a layer described by a FILE the data address was not even searched —
            // `dataFile` is the normalised key, which a raw configuration does not carry.
            //
            // The configuration says which file holds the entities (`layerStoredData`); a
            // layer whose configuration cannot be read falls back on the `dataFile` its
            // descriptor carries.
            //
            // ⚠️ `layer.layerDir` is the one `core.populate()` derives, for a layer described
            // by a file as for a templated one: without it the address built here is not the
            // one the preparation wrote, and the mark goes false silently.
            const profile = { base: readProfilesBasePath(), profileId };
            const config = await getLayerConfig(layer);
            const stored = layerStoredData(config ?? { dataFile: layer.dataFile });
            const dataUrl = storedDataAddress(stored, profile, layer.layerDir);
            const searchUrls: string[] = [];
            // Each address is searched with its `../` twin — the offline cache's own default base
            // sits one level up — unless it is absolute or rooted: those name one place only.
            const withTwin = (url: string): string[] =>
                isAbsoluteHttpUrl(url) || url.startsWith("/") ? [url] : [url, `../${url}`];

            if (dataUrl) {
                searchUrls.push(...withTwin(dataUrl));
            } else if (config && stored.kind === "none" && layer.configFile) {
                // Nothing to download that this reading can judge — an empty layer, prepared
                // raster tiles, pulled entities: its configuration is what its mark reads. A
                // source read online only (`stored.kind === "online"`) searches nothing.
                searchUrls.push(...withTwin(`${profile.base}/${profileId}/${layer.configFile}`));
            }

            if (searchUrls.length === 0) {
                Log.debug(`[LayerSelector] No URLs to search for layer ${layer.id}`);
                return false;
            }

            const normalizedSearchUrls = searchUrls.map(normalizeResourceUrl);
            Log.debug(`[LayerSelector] Search URLs for ${layer.id}:`, normalizedSearchUrls);

            const resourceUrls = status.resources.map((r) => normalizeResourceUrl(r.url));
            const isCached = matchesLayer(resourceUrls, normalizedSearchUrls);

            Log.debug(`[LayerSelector] Layer ${layer.id}: isCached=${isCached}`);
            return isCached;
        } catch (error) {
            console.error(`[LayerSelector] Error checking cache for ${layer.id}:`, error);
            Log.error(
                `[LayerSelector] Error checking cache for ${layer.id}: ${errorMessage(error)}`
            );
            return false;
        }
    },

    async isBasemapCached(this: LayerSelectorAPI, basemap: BasemapLike) {
        try {
            const profileId = configGet("data.activeProfile", "") as string;
            if (!profileId) return false;

            const status = await getCacheStatusOnce(profileId);
            if (!status || !status.resources || status.resources.length === 0) {
                return false;
            }

            const prefixes = basemapUrlPrefixes(basemap);
            if (prefixes.length === 0) {
                // No url and no style: nothing in the manifest can be attributed to
                // this basemap. Reporting "not cached" is the honest answer — the
                // former `includes("tile")` fallback reported the opposite for ALL
                // of them at once.
                Log.debug(`[LayerSelector] Basemap ${basemap.id}: no url or style to match on`);
                return false;
            }

            const resourceUrls = status.resources.map((r) => normalizeResourceUrl(r.url));
            const isCached = matchesBasemap(resourceUrls, prefixes);

            Log.debug(`[LayerSelector] Basemap ${basemap.id}: isCached=${isCached}`);
            return isCached;
        } catch (error) {
            console.error(`[LayerSelector] Error checking cache for basemap ${basemap.id}:`, error);
            return false;
        }
    },

    async refreshCacheIcons(this: LayerSelectorAPI) {
        if (!this._layersContent) return;

        try {
            const cacheCells = this._layersContent.querySelectorAll(".gl-cache-layers__td-cache");
            if (!cacheCells || cacheCells.length === 0) return;

            const profileId = configGet("data.activeProfile", "") as string;
            if (!profileId) return;

            // MANDATORY: this method runs right after a download or a clear, so the
            // manifest it reads must be the new one. Without this the ✓/✗ icons would
            // keep serving the pre-download pass and never turn green.
            beginCacheStatusPass();

            // 🛑 The layers `populate()` rendered, not a fresh read of the profile: only those
            // carry the `layerDir` / `dataFile` it derives for a templated (`inlineConfig`)
            // layer. Re-read raw, such a layer had nothing to match the manifest against and
            // its row stayed ✗ after every download, until the window was reopened.
            const layers = this._layers ?? [];
            const basemaps = this._basemaps ?? [];

            const rows = this._layersContent.querySelectorAll(".gl-cache-layers__row");
            Log.debug(`[LayerSelector] Refreshing cache icons for ${rows.length} rows`);

            for (const row of rows) {
                const cell = row.querySelector<HTMLTableCellElement>(".gl-cache-layers__td-cache");
                const box = row.querySelector<HTMLInputElement>(
                    "input[data-layer-id], input[data-basemap-id]"
                );
                if (!cell || !box) continue;

                const { layerId, basemapId } = box.dataset;
                const layer = layerId ? layers.find((l) => l.id === layerId) : undefined;
                const basemap = basemapId ? basemaps.find((b) => b.id === basemapId) : undefined;
                if (layer) {
                    const cacheState = await this.layerCacheState(layer);
                    DOMSecurity.clearElement(cell);
                    renderLayerCacheCell(cell, cacheState);
                } else if (basemap) {
                    DOMSecurity.clearElement(cell);
                    await this.refreshBasemapCell(cell, basemap);
                }
            }

            Log.debug(`[LayerSelector] Cache icons refreshed for ${rows.length} rows`);
        } catch (error) {
            console.error(`[LayerSelector] Failed to refresh cache icons:`, error);
            Log.error(`[LayerSelector] Failed to refresh cache icons: ${errorMessage(error)}`);
        }
    },

    async updateWarning(this: LayerSelectorAPI) {
        const warningEl = document.getElementById("gl-cache-warning");
        const downloadBtn = document.getElementById("gl-cache-download");
        if (!warningEl || !downloadBtn) return;

        try {
            const profileId = configGet("data.activeProfile", "") as string;
            if (!profileId) {
                warningEl.style.display = "none";
                return;
            }

            const selection = await this.loadSelection(profileId);
            if (!selection) {
                warningEl.style.display = "none";
                return;
            }

            const totalSize = selection.totalEstimatedSize || 0;
            const totalSizeGB = (totalSize / 1024 / 1024 / 1024).toFixed(2);
            const totalSizeMB = (totalSize / 1024 / 1024).toFixed(1);

            // Fourth reader of one measurement, and the only one to type it structurally
            // rather than as `StorageEstimate`. Like `download-handler.ts` it reads raw, for
            // the same reason: `StorageContract.CacheManager.getStorageQuota()` collapses "the
            // browser could not answer" into zeros, and the guard below must not treat that as
            // "no space left". The null case here means "do not claim insufficiency".
            //
            // 🛑 ORIGIN-WIDE, as everywhere: `availableSpace` is what the origin has left, not
            // what this selection could claim.
            let quotaInfo: { quota?: number; usage?: number } | null = null;
            let isInsufficientStorage = false;

            try {
                if (navigator.storage?.estimate) {
                    quotaInfo = await navigator.storage.estimate();
                }
            } catch (e) {
                console.warn("[LayerSelector] Could not get storage quota:", e);
            }

            if (quotaInfo && quotaInfo.quota != null && quotaInfo.usage != null) {
                const availableSpace = quotaInfo.quota - quotaInfo.usage;
                if (totalSize > availableSpace) {
                    isInsufficientStorage = true;
                }
            }

            let isError = false;

            if (
                isInsufficientStorage &&
                quotaInfo &&
                quotaInfo.quota != null &&
                quotaInfo.usage != null
            ) {
                isError = true;
                const availableSpace = quotaInfo.quota - quotaInfo.usage;
                const shortageGB = ((totalSize - availableSpace) / 1024 / 1024 / 1024).toFixed(2);
                _renderWarning(warningEl, {
                    variantClass: "gl-cache-warning__item gl-cache-warning__error",
                    icon: "❌",
                    title: t("storage.warn.insufficient"),
                    hint: `${t("storage.warn.required")} : ${totalSizeGB} GB. ${t("storage.warn.missing")} : ${shortageGB} GB`,
                });
            } else if (totalSize > CACHE_SIZE_CRITICAL) {
                _renderWarning(warningEl, {
                    variantClass: "gl-cache-warning__item gl-cache-warning__critical",
                    icon: "⚠️",
                    title: t("storage.warn.critical"),
                    detail: ` ${t("storage.warn.largeDownload")} (${totalSizeGB} GB)`,
                    hint: t("storage.warn.wifiStrong"),
                });
            } else if (totalSize > CACHE_SIZE_WARNING) {
                _renderWarning(warningEl, {
                    variantClass: "gl-cache-warning__item gl-cache-warning__warning",
                    icon: "⚠️",
                    title: t("storage.warn.attention"),
                    detail: ` ${t("storage.warn.significantDownload")} (${totalSizeMB} MB)`,
                    hint: t("storage.warn.wifiAdvised"),
                });
            } else {
                warningEl.style.display = "none";
            }

            // A box ticked while a download runs: the button is the download's until it ends —
            // handed back here, a second press reported a failure over a download still going.
            if (this._isDownloading) return;

            const btn = downloadBtn as HTMLButtonElement;
            if (isError) {
                btn.disabled = true;
                btn.style.opacity = "0.5";
                btn.style.cursor = "not-allowed";
                btn.title = t("storage.warn.btn.blocked");
            } else {
                btn.disabled = false;
                btn.style.opacity = "1";
                btn.style.cursor = "pointer";
                btn.title = t("storage.warn.btn.ready");
            }
        } catch (error) {
            console.error("[LayerSelector] Error in updateWarning:", error);
        }
    },
});

if (Log) {
    Log.info("[LayerSelector] Selection-cache module loaded");
}
