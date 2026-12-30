/*!
 * @geoleaf/core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * The map's credit control, rendered by the core in place of the engine's.
 *
 * 🛑 WHY NOT THE ENGINE'S: MapLibre's attribution control cleans each credit by handing the
 * string to `DOMParser`. Under a host's Trusted Types enforcement that sink refuses a plain
 * string, and the host had to open its `default` policy to every string of the page to keep the
 * credit — a door any other script could use. Here every credit goes through the core's
 * allowlist (`buildCreditFragment`, `kernel/security/map-credit.ts`), which parses under the
 * core's own Trusted Types policy and rebuilds the kept nodes: nothing reaches the page as a
 * string. The map is created with `attributionControl: false` and this control takes its place.
 *
 * Same markup, same classes as the engine's (`details.maplibregl-ctrl-attrib`, its `summary`
 * button and its `-inner` block), so the engine's stylesheet, the core's dark-theme and host-guard
 * rules, the corner clearance (`maplibre-attribution-clearance.ts`) and everything that reads the
 * credit keep working unchanged.
 *
 * Same display rules as the engine's default (no `compact` option), which the providers' terms
 * ask for: at most 640 px wide the credit is expanded at load and folds at the first drag; wider,
 * it always stays expanded.
 *
 * One rule is the core's own: a credit that expanded would take more than 8 % of the map's
 * height — more than three lines on an ordinary phone — starts folded behind its button, which
 * opens it. The corner controls are lifted by the expanded credit's height; on a
 * 320 × 256 px map (a page zoomed to 400 %) four lines of credit left them no room, and on a phone a map crediting many layers opened with
 * up to a quarter of its height under the credits. Once the user has folded or unfolded the
 * credit, their choice stands.
 *
 * Read through the engine's public API only — the layer order, each layer's source, zoom range
 * and visibility, each source's `attribution`, the terrain — so an engine upgrade within the
 * peer range cannot silently empty it.
 */

import { buildCreditFragment } from "../../kernel/security/map-credit.js";
import { getLabel } from "../../utils/i18n/i18n.js";
import { trackMapCleanup } from "./maplibre-event-subscriptions.js";

/** Below or at this container width, the credit folds at the first drag (the engine's threshold). */
const COMPACT_MAX_WIDTH_PX = 640;

/**
 * Above this share of the map's height, an expanded compact credit starts folded: 67 px of a
 * map 844 px high, which three lines of credit (64 px) fit in and four (84 px) do not.
 */
const MAX_HEIGHT_SHARE = 0.08;

/** The engine's English label, used when the dictionary has none. */
// i18n-neutral: the engine's own words, for a page whose dictionary has not arrived
const TOGGLE_FALLBACK = "Toggle attribution";

const TOGGLE_KEY = "maplibre.AttributionControl.ToggleAttribution";

/** The part of a style layer the control reads. */
interface LayerLike {
    source?: unknown;
    minzoom?: number;
    maxzoom?: number;
}

/** The part of the native map the control uses — all of it public engine API. */
interface AttributionMapLike {
    getLayersOrder(): string[];
    getLayer(id: string): LayerLike | undefined;
    getLayoutProperty(id: string, name: string): unknown;
    getSource(id: string): { attribution?: unknown } | undefined;
    getTerrain(): { source?: unknown } | null;
    getZoom(): number;
    getCanvasContainer(): HTMLElement;
    getContainer(): HTMLElement;
    on(type: string, listener: (e?: unknown) => void): unknown;
    off(type: string, listener: (e?: unknown) => void): unknown;
}

interface DataEventLike {
    type?: string;
    dataType?: string;
    sourceDataType?: string;
}

/** A layer is drawn at `zoom` unless its zoom range or its visibility hides it (the engine's rule). */
function _isShown(map: AttributionMapLike, id: string, layer: LayerLike, zoom: number): boolean {
    if (layer.minzoom && zoom < layer.minzoom) return false;
    if (layer.maxzoom && zoom >= layer.maxzoom) return false;
    return map.getLayoutProperty(id, "visibility") !== "none";
}

/** The ids of the sources a shown layer draws from, plus the terrain's. */
function _usedSourceIds(map: AttributionMapLike): string[] {
    const ids: string[] = [];
    const add = (id: unknown): void => {
        if (typeof id === "string" && id !== "" && !ids.includes(id)) ids.push(id);
    };
    const zoom = map.getZoom();
    for (const id of map.getLayersOrder()) {
        const layer = map.getLayer(id);
        if (layer && _isShown(map, id, layer, zoom)) add(layer.source);
    }
    add(map.getTerrain()?.source);
    return ids;
}

/**
 * The credits to show, in the engine's order and with its reductions: blank ones dropped, and
 * one contained in another dropped (shortest first, so a substring never survives its superset).
 *
 * @param map - The native map.
 * @returns The raw credits, as declared on the sources.
 */
function collectCredits(map: AttributionMapLike): string[] {
    let credits: string[] = [];
    for (const id of _usedSourceIds(map)) {
        const credit = map.getSource(id)?.attribution;
        if (typeof credit === "string" && !credits.includes(credit)) credits.push(credit);
    }
    credits = credits.filter((c) => c.trim() !== "");
    credits.sort((a, b) => a.length - b.length);
    return credits.filter(
        (credit, i) => !credits.slice(i + 1).some((longer) => longer.includes(credit))
    );
}

/**
 * The core's credit control — an engine `IControl`, placed bottom-right like the engine's own.
 *
 * @example
 * ```ts
 * nativeMap.addControl(new CoreAttributionControl(), "bottom-right");
 * ```
 */
export class CoreAttributionControl {
    private _map: AttributionMapLike | null = null;
    private _container: HTMLDetailsElement | null = null;
    private _inner: HTMLElement | null = null;
    private _shown: string | undefined;
    /** The user folded or unfolded the compact credit: its height no longer decides. */
    private _chosen = false;

    /** @returns `"bottom-right"`, the engine's place for its credit. */
    getDefaultPosition(): "bottom-right" {
        return "bottom-right";
    }

    /**
     * Builds the control and starts following the map's sources.
     *
     * @param map - The native map.
     * @returns The control's element, for the engine to place.
     */
    onAdd(map: AttributionMapLike): HTMLElement {
        this._map = map;
        const container = document.createElement("details");
        container.className = "maplibregl-ctrl maplibregl-ctrl-attrib";
        const button = document.createElement("summary");
        button.className = "maplibregl-ctrl-attrib-button";
        const label = getLabel(TOGGLE_KEY);
        const text = label !== TOGGLE_KEY ? label : TOGGLE_FALLBACK;
        button.title = text;
        button.setAttribute("aria-label", text);
        button.addEventListener("click", this._toggle);
        const inner = document.createElement("div");
        inner.className = "maplibregl-ctrl-attrib-inner";
        container.append(button, inner);
        this._container = container;
        this._inner = inner;

        this._update();
        this._updateCompact();

        map.on("styledata", this._onData);
        map.on("sourcedata", this._onData);
        map.on("terrain", this._onData);
        map.on("resize", this._updateCompact);
        map.on("drag", this._minimize);
        trackMapCleanup(map, () => this.onRemove());
        return container;
    }

    /** Stops following the map and removes the element. Safe to call twice. */
    onRemove(): void {
        const map = this._map;
        if (!map) return;
        map.off("styledata", this._onData);
        map.off("sourcedata", this._onData);
        map.off("terrain", this._onData);
        map.off("resize", this._updateCompact);
        map.off("drag", this._minimize);
        this._container?.remove();
        this._map = null;
        this._container = null;
        this._inner = null;
        this._shown = undefined;
    }

    private readonly _onData = (e?: unknown): void => {
        const ev = (e ?? {}) as DataEventLike;
        if (
            ev.type === "terrain" ||
            ev.dataType === "style" ||
            (ev.dataType === "source" &&
                (ev.sourceDataType === "metadata" || ev.sourceDataType === "visibility"))
        ) {
            this._update();
        }
    };

    private _update(): void {
        const map = this._map;
        const container = this._container;
        const inner = this._inner;
        if (!map || !container || !inner) return;
        let credits: string[];
        try {
            credits = collectCredits(map);
        } catch {
            // No style yet: nothing to credit until it arrives (its `styledata` calls back).
            return;
        }
        const key = credits.join(" | ");
        if (key === this._shown) return;
        this._shown = key;

        const fragment = document.createDocumentFragment();
        let first = true;
        for (const credit of credits) {
            const nodes = buildCreditFragment(credit);
            if (!nodes.hasChildNodes()) continue;
            if (!first) fragment.append(" | ");
            fragment.append(nodes);
            first = false;
        }
        inner.replaceChildren(fragment);
        container.classList.toggle("maplibregl-attrib-empty", first);
        this._updateCompact();
    }

    private readonly _updateCompact = (): void => {
        const map = this._map;
        const c = this._container;
        if (!map || !c) return;
        if (map.getCanvasContainer().offsetWidth <= COMPACT_MAX_WIDTH_PX) {
            if (
                !c.classList.contains("maplibregl-compact") &&
                !c.classList.contains("maplibregl-attrib-empty")
            ) {
                c.setAttribute("open", "");
                c.classList.add("maplibregl-compact", "maplibregl-compact-show");
            }
            this._foldIfTall(map, c);
        } else {
            this._chosen = false;
            c.setAttribute("open", "");
            c.classList.remove("maplibregl-compact", "maplibregl-compact-show");
        }
    };

    /**
     * Folds the compact credit when, expanded, it takes too much of the map's height, and expands
     * it again when it no longer does. Measured expanded: a folded credit has no height to read.
     */
    private _foldIfTall(map: AttributionMapLike, c: HTMLDetailsElement): void {
        if (this._chosen || !c.classList.contains("maplibregl-compact")) return;
        c.classList.add("maplibregl-compact-show");
        if (c.offsetHeight > map.getContainer().clientHeight * MAX_HEIGHT_SHARE)
            c.classList.remove("maplibregl-compact-show");
    }

    private readonly _minimize = (): void => {
        const c = this._container;
        if (!c?.classList.contains("maplibregl-compact")) return;
        this._chosen = true;
        c.classList.remove("maplibregl-compact-show");
    };

    private readonly _toggle = (): void => {
        const c = this._container;
        if (!c?.classList.contains("maplibregl-compact")) return;
        this._chosen = true;
        if (c.classList.contains("maplibregl-compact-show")) {
            c.setAttribute("open", "");
            c.classList.remove("maplibregl-compact-show");
        } else {
            c.classList.add("maplibregl-compact-show");
            c.removeAttribute("open");
        }
    };
}
