/*!
 * GeoLeaf Storage - Cache Control Zone (S3 vector offline)
 * Download-zone selector: bbox (current view / profile area) + zoom ceiling.
 * Persists a `vectorZone` into the saved selection, consumed by StyleResolver.
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

import { Log, errorMessage, coreConfigGet as configGet, tLabel as t } from "@geoleaf/host-runtime";
import { StorageContract } from "../shared/storage-contract.js";
import { updateSelection } from "./selection-writer.js";
import { LayerSelectorCore } from "./layer-selector/core.js";
// Mounts `saveSelection` / `updateWarning` on the selector.
import "./layer-selector/selection-cache.js";
// LOCAL module: the symbol was pruned from the core's published bundle, which
// calls it nowhere. See the header of `sync/vector-zone-estimate.ts`.
import { estimateVectorZone } from "../sync/vector-zone-estimate.js";
import { proposeCorridor } from "./corridor-selection.js";
import { keepableBasemapsLabel } from "./keepable-basemaps.js";
import { formatSize } from "../utils/size-format.js";
import { createElement } from "../utils/dom-helpers.js";
import { ButtonControl } from "../ui/cache-button/button-control.js";

import type { CacheControlState } from "./cache-control-types.js";
import type {
    SavedSelection,
    SelectionBounds,
    VectorZone,
} from "./layer-selector/layer-selector-types.js";

/** Zoom ceilings offered in the selector (default = 14, MapLibre overzooms to ~18). */
const ZOOM_CEILINGS = [12, 13, 14, 15, 16];
const DEFAULT_CEILING = 14;
/** Min zoom floor for a "profile area" download (the view path uses the live zoom). */
const PROFILE_MIN_ZOOM = 8;

/**
 * Bounds returned by the map. The GeoLeaf map adapter returns a plain
 * `GeoLeafBounds` (`{north,south,east,west}`); a raw MapLibre map returns a
 * `LngLatBounds` (method-style). `readBounds` accepts either.
 */
type MlBounds =
    | { getNorth(): number; getSouth(): number; getEast(): number; getWest(): number }
    | { north: number; south: number; east: number; west: number };
interface MlMap {
    getBounds(): MlBounds;
    getZoom(): number;
    getMaxBounds?(): MlBounds | null;
}

/** Normalises either bounds shape to plain {north,south,east,west}. */
function readBounds(b: MlBounds): SelectionBounds {
    const m = b as { getNorth?: () => number };
    if (typeof m.getNorth === "function") {
        const f = b as {
            getNorth(): number;
            getSouth(): number;
            getEast(): number;
            getWest(): number;
        };
        return { north: f.getNorth(), south: f.getSouth(), east: f.getEast(), west: f.getWest() };
    }
    const p = b as { north: number; south: number; east: number; west: number };
    return { north: p.north, south: p.south, east: p.east, west: p.west };
}

/**
 * The extent the profile DECLARES — `map.bounds`, `[[south, west], [north, east]]` — or `null`.
 *
 * 🛑 **The "profile area" button asked the MAP for it, and the map could not answer.** It read
 * `getMaxBounds()`, which a raw MapLibre map has and the GeoLeaf map adapter this control
 * receives does not (measured on the shipped bundle): the button fell back to `getBounds()`,
 * i.e. the current VIEW, and the profile's extent was never offered. The declaration is read
 * where it lives, in the configuration — unpadded, since `maxBounds` is the declared extent
 * widened by `boundsMargin`, and what the button promises is the profile's own extent.
 *
 * A malformed value is not guessed at: the caller falls back to what the map can say.
 *
 * @returns The declared bounds, or `null` when the profile declares none that is usable.
 */
function declaredProfileBounds(): SelectionBounds | null {
    // Explicit `unknown`: inferred from the `null` fallback, the value would be typed `null`.
    const raw = configGet<unknown>("map.bounds", null);
    if (!isArray(raw) || raw.length !== 2) return null;
    const [sw, ne] = raw;
    if (!isArray(sw) || !isArray(ne)) return null;
    const [south, west] = sw;
    const [north, east] = ne;
    if (!isFiniteNumber(south) || !isFiniteNumber(west)) return null;
    if (!isFiniteNumber(north) || !isFiniteNumber(east)) return null;
    return { south, west, north, east };
}

/** `Array.isArray`, typed so that what is read from the array is `unknown`, never `any`. */
function isArray(value: unknown): value is readonly unknown[] {
    return Array.isArray(value);
}

/** True for a number that is neither `NaN` nor infinite. */
function isFiniteNumber(value: unknown): value is number {
    return typeof value === "number" && Number.isFinite(value);
}

// ─── DOM ─────────────────────────────────────────────────────────────

/** Builds the ZONE accordion (bbox buttons + zoom ceiling + estimate). */
export function buildZoneSelectionSection(self: CacheControlState, parentEl: HTMLElement): void {
    const section = createElement("div", "gl-cache-zone", parentEl);

    // Header + toggle (mirrors the STATUS/CONFIG accordions).
    const header = createElement("div", "gl-cache-zone__header", section);
    const titleEl = createElement("div", "gl-cache-zone__title", header);
    const label = document.createElement("span");
    label.className = "gl-cache-zone__label";
    label.textContent = t("storage.zone.title");
    titleEl.appendChild(label);

    const toggleBtn = createElement("button", "gl-cache-zone__toggle", header);
    self._zoneToggleBtn = toggleBtn;
    toggleBtn.type = "button";
    toggleBtn.textContent = "▼";
    toggleBtn.setAttribute("aria-label", t("storage.zone.title"));
    toggleBtn.setAttribute("aria-controls", "gl-cache-zone-content");
    toggleBtn.setAttribute("aria-expanded", "true");

    const content = createElement("div", "gl-cache-zone__content", section);
    self._zoneContent = content;
    content.id = "gl-cache-zone-content";
    content.style.display = "block";
    toggleBtn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        const collapsed = content.classList.toggle("gl-cache-collapsible--collapsed");
        toggleBtn.textContent = collapsed ? "▲" : "▼";
        toggleBtn.setAttribute("aria-expanded", String(!collapsed));
    });

    // bbox source buttons.
    const buttons = createElement("div", "gl-cache-zone__buttons", content);

    const viewBtn = createElement("button", "gl-btn gl-btn--secondary", buttons);
    viewBtn.type = "button";
    viewBtn.dataset.zoneSource = "view";
    viewBtn.textContent = t("storage.zone.useCurrentView");
    viewBtn.addEventListener("click", () => void applyZone(self, "view"));

    const profileBtn = createElement("button", "gl-btn gl-btn--secondary", buttons);
    profileBtn.type = "button";
    profileBtn.dataset.zoneSource = "profile";
    profileBtn.textContent = t("storage.zone.useProfileArea");
    profileBtn.addEventListener("click", () => void applyZone(self, "profile"));

    // Third mode — the corridor of the last prepared itinerary.
    //
    // ⛔ It ADDS to the other two, it does not replace them: on an axis-aligned
    // line, the bbox stays cheaper at ALL zooms (measured,
    // `scripts/probe-corridor-cost.mjs`). Offering the corridor alone would make
    // coastal roads, valleys and motorways pay more — a whole swath of ordinary
    // trips.
    const corridorBtn = createElement("button", "gl-btn gl-btn--secondary", buttons);
    corridorBtn.type = "button";
    corridorBtn.textContent = t("storage.zone.useRouteCorridor");
    corridorBtn.addEventListener("click", () => void applyCorridor(self, corridorBtn));
    self._zoneSourceButtons = [viewBtn, profileBtn, corridorBtn];
    markZoneSource(self, null);

    // Zoom ceiling selector.
    const zoomRow = createElement("div", "gl-cache-zone__row", content);
    const zoomLabel = document.createElement("label");
    zoomLabel.className = "gl-cache-zone__row-label";
    zoomLabel.textContent = t("storage.zone.zoomCeiling");
    const select = document.createElement("select");
    select.className = "gl-cache-zone__zoom-select";
    for (const z of ZOOM_CEILINGS) {
        const opt = document.createElement("option");
        opt.value = String(z);
        // The select itself is named by its <label>.
        // i18n-neutral: zoom-level notation (« z12 »), the same in every language
        opt.textContent = `z${z}`;
        if (z === DEFAULT_CEILING) opt.selected = true;
        select.appendChild(opt);
    }
    self._zoomCeilingSelect = select;
    zoomLabel.appendChild(select);
    zoomRow.appendChild(zoomLabel);
    select.addEventListener("change", () => void onCeilingChange(self));

    const note = createElement("div", "gl-cache-zone__note", content);
    note.textContent = t("storage.zone.note");

    // With the tile cache off nothing is kept, and the estimate says it.
    const keepable = tileCacheEnabled() ? keepableBasemapsLabel() : "";
    if (keepable) createElement("div", "gl-cache-zone__note", content).textContent = keepable;

    // bbox summary + estimate.
    const summary = createElement("div", "gl-cache-zone__summary", content);
    self._zoneSummaryEl = summary;
    summary.textContent = t("storage.zone.noZone");

    const estimate = createElement("div", "gl-cache-zone__estimate", content);
    self._zoneEstimateEl = estimate;
    estimate.textContent = "";

    // Restore any previously saved zone.
    void hydrateZone(self);
}

// ─── Behaviour ───────────────────────────────────────────────────────

/** Loads the saved zone (if any) and renders the summary/estimate. */
async function hydrateZone(self: CacheControlState): Promise<void> {
    const selection = await loadSelection();
    if (selection?.vectorZone) {
        if (self._zoomCeilingSelect) {
            self._zoomCeilingSelect.value = String(selection.vectorZone.cacheMaxZoom);
        }
        renderZone(self, selection.vectorZone);
        markZoneSource(self, selection.vectorZone.source ?? null);
    }
}

/**
 * Marks the button of the zone the download will use, and only that one.
 *
 * 🛑 The highlight said nothing before: the buttons had no chosen state, and what stayed lit was
 * the hover or the focus of the last click — a field user read « Route corridor » as the chosen
 * mode over a zone taken from the current view. The state is the SAVED zone's source. The
 * corridor button never carries it: it estimates a corridor, the download still reads the saved
 * bbox.
 *
 * @param self - The control, which holds the three zone buttons.
 * @param source - The saved zone's source (`"view"`, `"profile"`), or `null` when none is saved.
 */
function markZoneSource(self: CacheControlState, source: string | null): void {
    for (const btn of self._zoneSourceButtons ?? []) {
        const chosen = source !== null && btn.dataset.zoneSource === source;
        btn.setAttribute("aria-pressed", String(chosen));
        btn.classList.toggle("gl-cache-zone__btn--chosen", chosen);
    }
}

/**
 * « Label : value » as the active language writes it — the colon, and the space before it in
 * French, belong to the catalogue (`"{0}"` placeholder). A host catalogue that still carries the
 * bare label gets the plugin's own spacing.
 */
function labelled(key: string, value: string): string {
    const label = t(key);
    return label.includes("{0}") ? label.replace("{0}", value) : `${label} : ${value}`;
}

/**
 * An estimate's size in the active language: whole kilobytes (« 860 ko »), one decimal above
 * (« 1,4 Mo ») — « 860,00 KB » claimed a precision an estimate does not have, in English units.
 */
function approxSize(bytes: number): string {
    return formatSize(bytes, bytes >= 1024 * 1024 ? 1 : 0);
}

/** A zoom span: « z14 » for a single level, « z12–14 » for a range. */
function zoomSpan(min: number, max: number): string {
    return min === max ? `z${min}` : `z${min}\u2013${max}`;
}

/** Captures a bbox from the map (view or profile) and persists it as the zone. */
async function applyZone(self: CacheControlState, source: "view" | "profile"): Promise<void> {
    // A window opened before `map:ready` was built without the map and is kept: the one the plugin
    // received since is read at the gesture.
    const map = (self._map ?? ButtonControl.getMap()) as MlMap | null;
    if (!map || typeof map.getBounds !== "function") {
        Log.warn("[CacheControl] No map available for zone selection");
        return;
    }

    const ceiling = currentCeiling(self);

    let mlBounds: MlBounds | null;
    let minZoom: number;

    if (source === "view") {
        mlBounds = map.getBounds();
        minZoom = Math.min(Math.floor(map.getZoom()), ceiling);
    } else {
        // The profile's own declaration first; what the map can say only when it declares none.
        mlBounds =
            declaredProfileBounds() ??
            ((map.getMaxBounds && map.getMaxBounds()) || map.getBounds());
        minZoom = Math.min(PROFILE_MIN_ZOOM, ceiling);
    }

    const bounds: SelectionBounds = readBounds(mlBounds);

    const zone: VectorZone = {
        bounds,
        cacheMinZoom: minZoom,
        cacheMaxZoom: ceiling,
        source,
    };

    await persistZone(zone);
    renderZone(self, zone);
    markZoneSource(self, source);
    refreshSelectionTotals();
}

/** Default corridor buffer radius, in metres. The only "width" lever offered. */
const CORRIDOR_BUFFER_M = 500;

/** Corridor zoom floor: below it, the bbox path is cheaper. */
const CORRIDOR_MIN_ZOOM = 12;

/**
 * Proposes the last itinerary's corridor, and makes the verdict READABLE in the button.
 *
 * ⚠️ The refusal is written where the user just clicked, not in the console. A
 * mode failing silently reads as a broken button — and there is nothing else to
 * click to understand.
 *
 * @param self The control.
 * @param btn  The button, whose label carries the refusal if any.
 */
async function applyCorridor(self: CacheControlState, btn: HTMLButtonElement): Promise<void> {
    // A corridor is a set of tiles: with the tile cache off none is fetched, and none is promised.
    if (!tileCacheEnabled()) {
        if (self._zoneEstimateEl) {
            self._zoneEstimateEl.textContent = t("storage.layers.tileCacheDisabled");
        }
        return;
    }
    const ceiling = currentCeiling(self);
    const quota = await remainingQuota();
    const outcome = await proposeCorridor(
        CORRIDOR_BUFFER_M,
        Math.min(CORRIDOR_MIN_ZOOM, ceiling),
        ceiling,
        quota
    );

    if (!outcome.ok) {
        // 🛑 The refusal NAMES its levers with their weight. "Too large" without
        // saying what to lower shows a wall, not a dial — the step-cap refusal's
        // lesson, and it holds here word for word.
        const levers = (outcome.levers ?? [])
            .map((l) => `${t(`storage.zone.lever.${l.kind}`)} ${l.to} → ${approxSize(l.bytes)}`)
            .join(" · ");
        if (self._zoneEstimateEl) {
            self._zoneEstimateEl.textContent =
                t(`storage.zone.corridor.${outcome.reason}`) + (levers ? ` — ${levers}` : "");
        }
        return;
    }

    const { selection } = outcome;
    if (self._zoneSummaryEl) {
        self._zoneSummaryEl.textContent = labelled(
            "storage.zone.corridorSummary",
            `${selection.routeId} · ${selection.bufferMetres} m · ${zoomSpan(selection.minZoom, selection.maxZoom)}`
        );
    }
    if (self._zoneEstimateEl) {
        self._zoneEstimateEl.textContent = labelled(
            "storage.zone.estimate",
            `~${approxSize(selection.bytes)} (${selection.tiles} ${t("storage.zone.tiles")})`
        );
    }
    btn.blur();
}

/**
 * What the browser still grants, in bytes.
 *
 * @returns The remaining bytes, or `Infinity` when unknown. ⚠️ **Never 0 by
 *          default**: refusing for lack of knowing would block a download that
 *          would have fit.
 */
async function remainingQuota(): Promise<number> {
    try {
        const manager = StorageContract.CacheManager;
        const q = await manager?.getStorageQuota?.();
        if (!q || !Number.isFinite(q.quota) || !Number.isFinite(q.usage)) {
            return Number.POSITIVE_INFINITY;
        }
        return Math.max(0, q.quota - q.usage);
    } catch {
        return Number.POSITIVE_INFINITY;
    }
}

/** Re-applies the current bbox with the newly chosen zoom ceiling. */
async function onCeilingChange(self: CacheControlState): Promise<void> {
    const selection = await loadSelection();
    const prior = selection?.vectorZone;
    if (!prior) return; // No bbox chosen yet — ceiling alone is meaningless.

    const ceiling = currentCeiling(self);
    const zone: VectorZone = {
        ...prior,
        cacheMaxZoom: ceiling,
        cacheMinZoom: Math.min(prior.cacheMinZoom, ceiling),
    };
    await persistZone(zone);
    renderZone(self, zone);
    refreshSelectionTotals();
}

function currentCeiling(self: CacheControlState): number {
    const raw = self._zoomCeilingSelect?.value;
    const parsed = raw ? Number.parseInt(raw, 10) : DEFAULT_CEILING;
    return Number.isFinite(parsed) ? parsed : DEFAULT_CEILING;
}

/**
 * Whether a basemap will draw its tiles from the zone: a VECTOR basemap declared `offline: true`
 * — the core's own test when it prepares (`resource-enumerator.ts`, `_addBasemapResources`). A
 * raster offline basemap reads its own bounds, not the zone.
 */
function zoneFeedsABasemap(): boolean {
    const basemaps = configGet<unknown>("basemaps", {});
    if (!basemaps || typeof basemaps !== "object") return false;
    return Object.values(basemaps as Record<string, unknown>).some((raw) => {
        const bm = raw as { offline?: unknown; type?: unknown; style?: unknown; url?: unknown };
        return bm?.offline === true && (bm.type === "maplibre" || (!!bm.style && !bm.url));
    });
}

/**
 * Whether the preparation downloads tiles at all — the profile's
 * `modules.offline.cache.enableTileCache`, the flag the core reads before it enumerates any.
 */
function tileCacheEnabled(): boolean {
    return configGet<unknown>("modules.offline.cache.enableTileCache", true) !== false;
}

/**
 * Renders the bbox summary + size estimate.
 *
 * 🛑 No basemap fed by the zone, no tile estimate: the preparation fetches none, and
 * « ~1.10 GB (38409 tiles) » was announced for 18 MB downloaded. The reason is said instead.
 * The same holds when the tile cache is switched off: no tile is fetched, whatever the basemaps.
 */
function renderZone(self: CacheControlState, zone: VectorZone): void {
    if (self._zoneSummaryEl) {
        const b = zone.bounds;
        self._zoneSummaryEl.textContent = labelled(
            "storage.zone.summary",
            `N ${b.north.toFixed(3)}, S ${b.south.toFixed(3)}, ` +
                `E ${b.east.toFixed(3)}, W ${b.west.toFixed(3)} · ${zoomSpan(zone.cacheMinZoom, zone.cacheMaxZoom)}`
        );
    }
    if (self._zoneEstimateEl && !tileCacheEnabled()) {
        self._zoneEstimateEl.textContent = t("storage.layers.tileCacheDisabled");
    } else if (self._zoneEstimateEl && !zoneFeedsABasemap()) {
        self._zoneEstimateEl.textContent = t("storage.zone.noOfflineBasemap");
    } else if (self._zoneEstimateEl) {
        const { tiles, bytes, skippedZooms, capped } = estimateVectorZone(zone);
        // What the preparation will leave out is said beside the figure, not discovered after.
        const omitted =
            skippedZooms.length > 0
                ? ` · ${t("storage.zone.skippedZooms").replace("{0}", skippedZooms.join(", "))}`
                : "";
        const cut = capped ? ` · ${t("storage.zone.capped")}` : "";
        self._zoneEstimateEl.textContent = labelled(
            "storage.zone.estimate",
            `~${approxSize(bytes)} (${tiles} ${t("storage.zone.tiles")})${omitted}${cut}`
        );
    }
}

// ─── Persistence ─────────────────────────────────────────────────────

async function loadSelection(): Promise<SavedSelection | null> {
    try {
        const profileId = configGet("data.activeProfile", "") as string;
        const Storage = StorageContract.Cache?.Storage;
        if (!profileId || !Storage) return null;
        return await Storage.loadLayerSelection(profileId);
    } catch (error) {
        Log.error(`[CacheControl] Failed to load selection: ${errorMessage(error)}`);
        return null;
    }
}

/**
 * Stores the zone without clobbering the rest of the selection — nor being clobbered by it.
 *
 * 🛑 It used to read, change and write the whole record on its own. The layer list does the
 * same from its own side, reading at the start of its save and writing after its DOM work: a
 * zone persisted in between was lost, and the download then left with no extent at all. Both go
 * through `updateSelection` now, which runs them one after the other.
 */
async function persistZone(zone: VectorZone): Promise<void> {
    try {
        const profileId = configGet("data.activeProfile", "") as string;
        if (!profileId) return;

        await updateSelection(profileId, (current) => ({ ...current, vectorZone: zone }));
        Log.debug(`[CacheControl] Vector zone saved (z${zone.cacheMinZoom}-${zone.cacheMaxZoom})`);
    } catch (error) {
        Log.error(`[CacheControl] Failed to persist zone: ${errorMessage(error)}`);
    }
}

/**
 * Triggers the layer-selector to recompute totals + warnings after a zone change.
 *
 * 🛑 The plugin's OWN selector, called directly: the core wires `Cache` with its `Storage`
 * alone, so a refresh routed through the cache namespace never ran.
 */
function refreshSelectionTotals(): void {
    LayerSelectorCore.saveSelection()
        .catch(() => {
            /* best-effort */
        })
        // After the save, which may wait for the table: the warning reads the same boxes.
        .then(() => LayerSelectorCore.updateWarning())
        .catch(() => {
            /* best-effort */
        });
}
