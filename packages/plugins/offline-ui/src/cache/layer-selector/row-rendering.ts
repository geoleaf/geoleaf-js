/*!
 * @geoleaf-plugins/offline-ui
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * GeoLeaf Storage - Layer Selector / Row Rendering
 * @version 3.0.1
 */

import { formatSize } from "../../utils/size-format.js";
import { Log } from "@geoleaf/host-runtime";
import { LS } from "./core.js";
import { getLayerConfig } from "./config-cache.js";
import type {
    LayerLike,
    BasemapLike,
    SavedSelection,
    LayerSelectorAPI,
} from "./layer-selector-types.js";

import { createElement } from "../../utils/dom-helpers.js";
import { tLabel as t } from "@geoleaf/host-runtime";
import { renderCacheCell, renderLayerCacheCell } from "./cache-cell.js";
import { layerStoredData } from "./layer-stored-data.js";
import { StorageContract } from "../../shared/storage-contract.js";

/**
 * Why the origin rule will not prepare a basemap, in words for its row — `null` when it will,
 * or when nothing can say.
 *
 * Judged on the ONE address the basemap declares: its `url`, or its `style` for a vector
 * basemap. ⚠️ A vector basemap is judged twice by the preparation itself — its style, then
 * what the style names — and only the first is knowable here; the end-of-download notice
 * says the rest.
 *
 * `engineUnavailable` is not an ORIGIN refusal: nothing at all is prepared without an engine,
 * and the window says that elsewhere.
 *
 * @param basemap - The basemap of the row.
 * @returns the motive and its label, or `null`.
 */
function _originRefusal(basemap: BasemapLike): { reason: string; label: string } | null {
    const declared = [basemap.url, basemap["style"]].find(
        (value): value is string => typeof value === "string" && value !== ""
    );
    if (!declared) return null;
    const verdict = StorageContract.prefetchVerdict(declared);
    if (!verdict || verdict.allowed || verdict.reason === "engineUnavailable") return null;
    const reason = verdict.reason ?? "undeclared";
    // A motive this version has no words for is said with the commonest one's, never hidden.
    const key = _ORIGIN_REFUSAL_LABELS[reason] ?? _ORIGIN_REFUSAL_LABELS["undeclared"];
    return { reason, label: _withValue(t(key as string), verdict.origin) };
}

/**
 * A label with its one value in place.
 *
 * ⚠️ A label that carries no `{0}` — a language that misses the key gets the key back — still
 * shows the value, appended: an origin left out of the sentence is the one thing the row
 * exists to say.
 */
function _withValue(label: string, value: string): string {
    return label.includes("{0}") ? label.replace("{0}", value) : `${label} : ${value}`;
}

/** The label of each refusal motive the core's origin rule gives. */
const _ORIGIN_REFUSAL_LABELS: Record<string, string> = {
    undeclared: "storage.layers.originRefused.undeclared",
    notPrefetchable: "storage.layers.originRefused.notPrefetchable",
    unparsable: "storage.layers.originRefused.unparsable",
};

Object.assign(LS, {
    _createTableHeader(this: LayerSelectorAPI, table: HTMLTableElement) {
        const thead = createElement("thead", "", table);
        const headerRow = createElement("tr", "", thead);

        const th1 = createElement("th", "gl-cache-layers__th-checkbox", headerRow);
        this._selectAllCheckbox = createElement("input", "gl-cache-layers__select-all", th1);
        this._selectAllCheckbox.type = "checkbox";
        this._selectAllCheckbox.id = "geoleaf-cache-select-all";
        this._selectAllCheckbox.name = "geoleaf-cache-select-all";
        this._selectAllCheckbox.checked = true;
        this._selectAllCheckbox.title = t("storage.layers.selectAll");

        // Sync wrapper: the listener must return void (it is also stored below for
        // removeEventListener, so the reference has to stay stable).
        const selectAllHandler = () => {
            this.handleSelectAllChange().catch((e: unknown) =>
                Log?.error("[LayerSelector] Error handling select-all change:", e)
            );
        };
        this._selectAllCheckbox.addEventListener("change", selectAllHandler);
        this._eventListeners.push({
            element: this._selectAllCheckbox,
            event: "change",
            handler: selectAllHandler,
        });

        const th2 = createElement("th", "gl-cache-layers__th-name", headerRow);
        th2.textContent = t("storage.layers.col.name");

        const th3 = createElement("th", "gl-cache-layers__th-geometry", headerRow);
        th3.textContent = t("storage.layers.col.geometry");
        th3.style.textAlign = "center";
        th3.style.width = "90px";

        const th4 = createElement("th", "gl-cache-layers__th-style", headerRow);
        th4.textContent = t("storage.layers.col.style");

        const th5 = createElement("th", "gl-cache-layers__th-size", headerRow);
        th5.textContent = t("storage.layers.col.size");
        th5.style.textAlign = "right";
        th5.style.width = "80px";

        const th6 = createElement("th", "gl-cache-layers__th-cache", headerRow);
        th6.textContent = t("storage.layers.col.cache");
        th6.style.textAlign = "center";
        th6.style.width = "60px";
    },

    async createLayerRow(
        this: LayerSelectorAPI,
        tbody: HTMLTableSectionElement,
        layer: LayerLike,
        savedSelection: SavedSelection | null,
        profileCacheEnabled = true
    ) {
        const row = createElement("tr", "gl-cache-layers__row", tbody);
        const layerId = layer.id ?? "";

        // 🛑 A LAYER READ BY WINDOW IS SAID UNAVAILABLE HERE, not found empty off the network.
        // The preparation downloads whole files only; this row used to be offered, ticked,
        // and its layer came back with nothing. The switched-off profile cache comes first:
        // with it nothing is prepared at all, and that is what the row says.
        const windowed =
            profileCacheEnabled && layerStoredData(await getLayerConfig(layer)).kind === "windowed";
        const blocked = !profileCacheEnabled || windowed;

        if (!profileCacheEnabled) {
            row.style.opacity = "0.5";
            row.title = t("storage.layers.profileCacheOff");
        } else if (windowed) {
            row.style.opacity = "0.5";
            row.title = t("storage.layers.notAvailableOffline");
            row.dataset.offlineUnavailable = "windowed";
        }

        const td1 = createElement("td", "gl-cache-layers__td-checkbox", row);
        const checkbox = createElement("input", "", td1);
        checkbox.type = "checkbox";
        checkbox.id = `geoleaf-cache-layer-${layerId}`;
        checkbox.name = `geoleaf-cache-layer-${layerId}`;
        checkbox.dataset.layerId = layerId;
        checkbox.dataset.type = "layer";
        // The name sits in the next cell, not in a <label>: the box points at it. Named by
        // `aria-label` alone, the box had a label no sighted user could read (RGAA 11.1.3).
        checkbox.setAttribute("aria-labelledby", `geoleaf-cache-layer-name-${layerId}`);

        if (blocked) {
            // Unticked whatever a selection saved earlier says: it may predate this rule.
            checkbox.disabled = true;
            checkbox.checked = false;
        } else {
            if (savedSelection?.layers) {
                checkbox.checked = savedSelection.layers.includes(layerId);
            } else {
                checkbox.checked = true;
            }

            const applyChange = async () => {
                Log?.debug(
                    `[LayerSelector] Checkbox change event for ${layerId}: now ${checkbox.checked}`
                );
                await this.saveSelection();
                this.updateSelectAllCheckbox();
                await this.updateWarning();
            };
            const changeHandler = () => {
                applyChange().catch((e: unknown) =>
                    Log?.error(`[LayerSelector] Error applying change for ${layerId}:`, e)
                );
            };

            checkbox.addEventListener("change", changeHandler);
            this._eventListeners.push({
                element: checkbox,
                event: "change",
                handler: changeHandler,
            });
        }

        const td2 = createElement("td", "gl-cache-layers__td-name", row);
        const nameSpan = createElement("span", "gl-cache-layers__name", td2);
        nameSpan.id = `geoleaf-cache-layer-name-${layerId}`;
        nameSpan.textContent = "~";

        this.getLayerLabel(layer)
            .then((label) => {
                nameSpan.textContent = label || layerId;
            })
            .catch(() => {
                nameSpan.textContent = layerId;
            });

        const td3 = createElement("td", "gl-cache-layers__td-geometry", row);
        td3.style.textAlign = "center";
        // 🛑 THIS TABLE WAS KEYED ON THE WRONG VOCABULARY, HENCE DEAD.
        //
        // Its 7 keys were **GeoJSON**'s (`Point`, `LineString`, `MultiPolygon`…),
        // capitalised. Yet a layer config declares the **PROFILE** vocabulary —
        // `point`, `polyline`, `polygon`… lowercase, and `polyline` does not even
        // exist in GeoJSON. No real value matched: the `|| geometryType` fallback
        // returned the RAW, untranslated value for **every** layer. Verified in a
        // browser before the fix — the column displayed `point` and `polyline`,
        // never "Point" nor "Ligne". A translation table nothing reaches is
        // indistinguishable from a correct one: the same blind spot as the two
        // keys fixed above.
        //
        // Lowercase normalisation covers BOTH vocabularies with one index, which
        // avoids deciding here which is canonical — that arbitration is the
        // schema's (they are aliases), not a table cell's.
        const GEOMETRY_LABEL_KEY: Record<string, string> = {
            point: "storage.geometry.point",
            multipoint: "storage.geometry.point",
            line: "storage.geometry.line",
            polyline: "storage.geometry.line",
            multiline: "storage.geometry.line",
            linestring: "storage.geometry.line",
            multilinestring: "storage.geometry.line",
            polygon: "storage.geometry.polygon",
            multipolygon: "storage.geometry.polygon",
            "fill-extrusion": "storage.geometry.polygon",
            geometrycollection: "storage.geometry.collection",
        };
        td3.textContent = "~";

        this.getLayerGeometryType(layer)
            .then((geometryType) => {
                if (geometryType) {
                    const key = GEOMETRY_LABEL_KEY[geometryType.toLowerCase()];
                    // Raw-value fallback kept: a geometry outside both
                    // vocabularies stays READABLE rather than vanishing into
                    // `-`.
                    td3.textContent = key ? t(key) : geometryType;
                } else {
                    td3.textContent = "-";
                }
            })
            .catch(() => {
                td3.textContent = "-";
            });

        const td4 = createElement("td", "gl-cache-layers__td-style", row);
        await this.createStyleSelector(td4, layer, savedSelection);

        const td5 = createElement("td", "gl-cache-layers__td-size", row);
        td5.style.textAlign = "right";
        td5.textContent = "~";
        this.estimateLayerSize(layer)
            .then((size) => {
                if (size > 0) {
                    td5.textContent = formatSize(size);
                }
            })
            // Estimation is best-effort: on failure the "~" placeholder set above
            // stays, which is the intended degraded display. Same idiom as the
            // getLayerLabel() chain earlier in this file.
            .catch((e: unknown) => Log?.debug("[LayerSelector] Layer size estimation failed:", e));

        const td6 = createElement("td", "gl-cache-layers__td-cache", row);
        td6.style.textAlign = "center";
        const cacheState = await this.layerCacheState(layer);
        renderLayerCacheCell(td6, cacheState);

        if (Log) Log.debug(`[LayerSelector] Layer ${layerId}: cache state ${cacheState}`);
    },

    async createBasemapRow(
        this: LayerSelectorAPI,
        tbody: HTMLTableSectionElement,
        basemap: BasemapLike,
        savedSelection: SavedSelection | null,
        tileCacheEnabled = true
    ) {
        const row = createElement("tr", "gl-cache-layers__row", tbody);
        const basemapId = basemap.id ?? "";

        // 🛑 A BASEMAP THE ORIGIN RULE WILL REFUSE IS SAID SO HERE, not after the download. It
        // used to be offered, ticked, counted in the size estimate, then left out with a
        // console warning — and the user left believing it prepared. The switched-off tile
        // cache comes first: with it nothing is prepared at all, and that is what the row says.
        const refusal = tileCacheEnabled ? _originRefusal(basemap) : null;
        const blocked = !tileCacheEnabled || refusal !== null;

        if (!tileCacheEnabled) {
            row.style.opacity = "0.5";
            row.title = t("storage.layers.tileCacheOff");
        } else if (refusal) {
            row.style.opacity = "0.5";
            row.title = refusal.label;
            row.dataset.originRefused = refusal.reason;
        }

        const td1 = createElement("td", "gl-cache-layers__td-checkbox", row);
        const checkbox = createElement("input", "", td1);
        checkbox.type = "checkbox";
        checkbox.id = `geoleaf-cache-basemap-${basemapId}`;
        checkbox.name = `geoleaf-cache-basemap-${basemapId}`;
        checkbox.dataset.basemapId = basemapId;
        checkbox.dataset.type = "basemap";
        // Points at the name in the next cell (RGAA 11.1.3), as the layer rows do.
        checkbox.setAttribute("aria-labelledby", `geoleaf-cache-basemap-name-${basemapId}`);

        if (blocked) {
            // Unticked whatever a selection saved earlier says: it may predate the rule.
            checkbox.disabled = true;
            checkbox.checked = false;
        } else {
            if (savedSelection?.basemaps) {
                checkbox.checked = savedSelection.basemaps.includes(basemapId);
            } else {
                checkbox.checked = true;
            }

            const applyChange = async () => {
                await this.saveSelection();
                this.updateSelectAllCheckbox();
                await this.updateWarning();
            };
            const changeHandler = () => {
                applyChange().catch((e: unknown) =>
                    Log?.error(`[LayerSelector] Error applying change for ${basemapId}:`, e)
                );
            };

            checkbox.addEventListener("change", changeHandler);
            this._eventListeners.push({
                element: checkbox,
                event: "change",
                handler: changeHandler,
            });
        }

        const td2 = createElement("td", "gl-cache-layers__td-name", row);
        const nameSpan = createElement("span", "gl-cache-layers__name", td2);
        nameSpan.id = `geoleaf-cache-basemap-name-${basemapId}`;
        nameSpan.textContent = basemap.label || basemapId;

        const td3 = createElement("td", "gl-cache-layers__td-geometry", row);
        td3.style.textAlign = "center";
        td3.textContent = t("storage.layers.raster");

        const td4 = createElement("td", "gl-cache-layers__td-style", row);
        td4.textContent = "-";

        const td5 = createElement("td", "gl-cache-layers__td-size", row);
        td5.style.textAlign = "right";
        td5.textContent = "~";
        td5.title = "";

        // No estimate with the tile cache off: the row already says nothing will be prepared.
        if (!tileCacheEnabled) {
            td5.textContent = "-";
        } else if (
            basemap.offlineBounds &&
            basemap.cacheMinZoom != null &&
            basemap.cacheMaxZoom != null
        ) {
            Log?.debug(`[LayerSelector] Estimating size for basemap ${basemapId}:`, basemap);
            const estimate = this.estimateBasemapSize(basemap);
            Log?.debug(
                `[LayerSelector] Estimate result: ${estimate.tileCount} tiles, ${estimate.estimatedSize} bytes`
            );
            if (estimate.estimatedSize > 0) {
                const sizeFormatted = formatSize(estimate.estimatedSize, 1);
                td5.textContent = `~${sizeFormatted}`;
                const tileCountFormatted = estimate.tileCount.toLocaleString();
                // `tLabel` takes no positional arguments: the range is filled in place.
                const zoomRange = t("storage.zone.zoomRange")
                    .replace("{0}", String(basemap.cacheMinZoom))
                    .replace("{1}", String(basemap.cacheMaxZoom));
                td5.title = `${tileCountFormatted} ${t("storage.zone.tiles")}\n${sizeFormatted}\n${zoomRange}`;
            } else {
                td5.textContent = "-";
            }
        } else {
            td5.textContent = "-";
        }

        const td6 = createElement("td", "gl-cache-layers__td-cache", row);
        td6.style.textAlign = "center";

        const hasOfflineConfig = basemap.offline || basemap.offlineBounds;
        if (hasOfflineConfig && refusal) {
            renderCacheCell(td6, "missing", t("storage.layers.originRefusedCell"));
        } else if (hasOfflineConfig && tileCacheEnabled) {
            const isCached = await this.isBasemapCached(basemap);
            renderCacheCell(
                td6,
                isCached ? "cached" : "missing",
                isCached ? t("storage.layers.tilesCached") : t("storage.layers.tilesNotCached")
            );
        } else if (hasOfflineConfig && !tileCacheEnabled) {
            renderCacheCell(td6, "missing", t("storage.layers.tileCacheDisabled"));
        } else {
            renderCacheCell(td6, "none", t("storage.layers.noCacheConfig"));
        }
    },

    async createStyleSelector(
        this: LayerSelectorAPI,
        parentEl: HTMLElement,
        layer: LayerLike,
        savedSelection: SavedSelection | null
    ) {
        try {
            const layerFullConfig = await getLayerConfig(layer);
            if (!layerFullConfig) {
                parentEl.textContent = "-";
                return;
            }

            const styles = layerFullConfig.styles?.available || [];

            Log?.debug(`[LayerSelector] Styles for ${layer.id}:`, styles);

            if (styles.length === 0) {
                parentEl.textContent = "-";
                return;
            }

            if (Log) Log.debug(`[LayerSelector] Available styles for ${layer.id}:`, styles);

            const select = createElement("select", "gl-cache-layers__style-select", parentEl);
            // Named after the layer's LABEL, not its id (« Style — temperature_aout »), and
            // shown as a `title` too: its column header is far from it (RGAA 11.1.3, 11.2).
            const nameSelect = (label: string): void => {
                const name = `${t("storage.layers.col.style")} — ${label}`;
                select.setAttribute("aria-label", name);
                select.title = name;
            };
            nameSelect(String(layer.id ?? ""));
            this.getLayerLabel(layer)
                .then((label) => {
                    if (label) nameSelect(label);
                })
                .catch(() => undefined);

            const savedStyleId =
                (layer.id && savedSelection?.styles?.[layer.id]) ||
                layerFullConfig.styles?.default ||
                styles[0]?.id;

            styles.forEach((style) => {
                const option = document.createElement("option");
                option.value = style.id ?? "";
                option.textContent = style.label || (style.id ?? "");
                if (style.id === savedStyleId) {
                    option.selected = true;
                }
                select.appendChild(option);
            });

            const applyStyleChange = async () => {
                await this.saveSelection();
                await this.updateWarning();
            };
            select.addEventListener("change", () => {
                applyStyleChange().catch((e: unknown) =>
                    Log?.error("[LayerSelector] Error applying style change:", e)
                );
            });
        } catch (error) {
            if (Log)
                Log.error(
                    `[LayerSelector] Failed to create style selector: ${(error as Error).message}`
                );
            parentEl.textContent = "-";
        }
    },
});

if (Log) {
    Log.info("[LayerSelector] Row-rendering module loaded");
}
