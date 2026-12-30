/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Map-access capability — the list of the entities drawn in the view.
 *
 * The contents of a pane of the interface: a search field, a status line, then one group per layer of the
 * map whose entries are buttons — a drawing aid of another layer (the markers at the ends of a
 * route) has no group. Activating an entity opens its info surface the way a click
 * would, the focus coming back to the entry when the surface closes; activating a cluster
 * zooms until it splits, and the list follows.
 *
 * An entry that takes the focus hovers its entity on the map (`entry-hover.ts`), so the info
 * tooltip a pointer user gets is shown to a keyboard user too.
 *
 * The list is rebuilt a short while after each move ends (`moveend` plus a settling delay,
 * so the clusters of the new zoom are drawn), and again whenever the map is `idle` (drawn,
 * nothing loading), which also covers a filter or a layer switched on or off. `idle` alone
 * is not enough: a source or a tile that never finishes loading keeps it from ever firing.
 * The number of entities is announced once per move, through the shared polite region,
 * never on each rebuild.
 *
 * Loaded on first use (`import()` from the lifecycle).
 */

import type { IMapAdapter } from "../../../contracts/map-adapter.contract.js";
import { announce } from "../../../kernel/shared/index.js";
import { getLabel } from "../../../utils/i18n/i18n.js";
import { getMapAccessConfig } from "../config.js";
import { getMapAdapter } from "../map-ref.js";
import { openFeature } from "../open-feature.js";
import { isListedLayer, layerLabel, opensOnActivation, titleOf } from "../profile-seam.js";
import { buildEntityList, type EntityEntry, type EntityListModel } from "./entity-groups.js";
import { renderGroups, renderStatus } from "./feature-list-dom.js";
import { wireEntryHover } from "./entry-hover.js";

const ROOT_ID = "gl-map-access";
const SEARCH_ID = "gl-map-access-search";
/** Delay after `moveend` before the view is read: the new zoom's clusters are being drawn. */
const SETTLE_MS = 400;

interface ListState {
    adapter: IMapAdapter;
    root: HTMLElement;
    search: HTMLInputElement;
    status: HTMLElement;
    groups: HTMLElement;
    entries: Map<string, EntityEntry>;
    /** A move began since the last announcement. */
    moved: boolean;
    /** The layer whose first entry takes the focus after a cluster expansion. */
    focusLayerAfterRebuild: string | null;
    /**
     * What the list last showed. An unchanged list is not rebuilt: replacing the buttons
     * would detach the one an open info surface gives the focus back to.
     */
    signature: string;
    /** Pending read after a move ended, cleared by a new move or the close. */
    settleTimer: ReturnType<typeof setTimeout> | null;
    onIdle: () => void;
    onMoveStart: () => void;
    onMoveEnd: () => void;
}

let _state: ListState | null = null;

/** The labels the model needs, from the i18n tables and the profile. */
const LABELLING = {
    layerLabel,
    titleOf,
    untitled: (rank: number) => getLabel("map_access.entity.untitled", String(rank)),
    cluster: (count: number) => getLabel("map_access.cluster", String(count)),
    opens: opensOnActivation,
};

/** `true` while the list is open. */
export function isFeatureListOpen(): boolean {
    return _state !== null;
}

/** Builds the list's skeleton, unattached. */
function _buildShell(): Pick<ListState, "root" | "search" | "status" | "groups"> {
    const root = document.createElement("section");
    root.id = ROOT_ID;
    root.className = "gl-map-access";
    root.setAttribute("aria-label", getLabel("map_access.panel.title"));

    const label = document.createElement("label");
    label.className = "gl-map-access__search-label";
    label.htmlFor = SEARCH_ID;
    label.textContent = getLabel("map_access.search.label");
    const search = document.createElement("input");
    search.type = "search";
    search.id = SEARCH_ID;
    search.className = "gl-map-access__search";
    search.autocomplete = "off";

    const status = document.createElement("p");
    status.className = "gl-map-access__status";

    const groups = document.createElement("div");
    groups.className = "gl-map-access__groups";

    root.append(label, search, status, groups);
    return { root, search, status, groups };
}

/**
 * Reads the model for the current view: the entities of the layers of the map, without those
 * of a drawing aid nobody named (`isListedLayer`).
 */
function _model(state: ListState): EntityListModel {
    const listed = new Map<string, boolean>();
    const entities = (state.adapter.queryRenderedEntities?.() ?? []).filter((entity) => {
        let keep = listed.get(entity.layerId);
        if (keep === undefined) listed.set(entity.layerId, (keep = isListedLayer(entity.layerId)));
        return keep;
    });
    return buildEntityList(entities, LABELLING, state.search.value, getMapAccessConfig().maxListed);
}

/**
 * Says how many entities the view holds — the same sentence as the status line. Under a
 * search, the matches are counted apart from the clusters kept listed (they may hold one).
 */
function _countSentence(model: EntityListModel, searching: boolean): string {
    if (model.total === 0) return getLabel("map_access.count.none");
    if (model.shown < model.total) {
        return getLabel("map_access.truncated", String(model.shown), String(model.total));
    }
    if (searching) {
        return model.clusters > 0
            ? getLabel(
                  "map_access.search.result.clusters",
                  String(model.entities),
                  String(model.clusters)
              )
            : getLabel("map_access.search.result", String(model.entities));
    }
    return model.entities === 1
        ? getLabel("map_access.count.one")
        : getLabel("map_access.count", String(model.entities));
}

/** What the list shows, as a comparable string. */
function _signature(model: EntityListModel): string {
    return model.groups
        .map(
            (g) =>
                `${g.layerLabel}\u0001${g.entries.map((e) => `${e.key}\u0002${e.label}\u0002${e.inert ? 1 : 0}`).join("\u0003")}`
        )
        .join("\u0004");
}

/** Where the focus goes once the list is rebuilt: same entry, else same layer, else search. */
function _restoreFocus(
    state: ListState,
    focusedKey: string | null,
    focusedLayer: string | null
): void {
    const byKey = focusedKey
        ? state.groups.querySelector<HTMLElement>(`[data-key="${CSS.escape(focusedKey)}"]`)
        : null;
    if (byKey) {
        byKey.focus();
        return;
    }
    const layer = state.focusLayerAfterRebuild ?? focusedLayer;
    state.focusLayerAfterRebuild = null;
    if (!layer) return;
    const first =
        state.groups.querySelector<HTMLElement>(`button[data-layer="${CSS.escape(layer)}"]`) ??
        state.groups.querySelector<HTMLElement>("button[data-key]");
    (first ?? state.search).focus();
}

/** Rebuilds the list, keeping the focus on the same entry when it is still drawn. */
function _rebuild(state: ListState, announceCount: boolean): void {
    const active = document.activeElement as HTMLElement | null;
    const inGroups = !!active && state.groups.contains(active);
    const focusedKey = inGroups ? (active.dataset["key"] ?? null) : null;
    const focusedLayer = inGroups ? (active.dataset["layer"] ?? null) : null;

    const model = _model(state);
    const signature = _signature(model);
    if (signature !== state.signature) {
        state.signature = signature;
        state.entries = renderGroups(state.groups, model, _onActivate);
    }
    const sentence = _countSentence(model, state.search.value.trim() !== "");
    renderStatus(state.status, sentence);
    if (inGroups || state.focusLayerAfterRebuild) _restoreFocus(state, focusedKey, focusedLayer);
    if (announceCount) announce(sentence, { key: "map-access:count" });
}

/** Activation of an entry: open the entity, or expand the cluster. */
function _onActivate(key: string, button: HTMLElement): void {
    const state = _state;
    const entry = state?.entries.get(key);
    if (!state || !entry) return;
    const e = entry.entity;
    if (e.kind === "feature") {
        openFeature(e.layerId, e.featureId, {
            returnFocusTo: button,
            lngLat: e.lngLat,
            fallbackProperties: e.properties,
        });
        return;
    }
    const adapter = state.adapter;
    state.focusLayerAfterRebuild = e.layerId;
    const fly = (zoom: number) => adapter.flyTo(e.lngLat, zoom);
    const expansion = adapter.getClusterExpansionZoom?.(e.layerId, e.clusterId);
    if (!expansion) {
        fly(adapter.getZoom() + 2);
        return;
    }
    expansion.then(fly).catch(() => fly(adapter.getZoom() + 2));
}

/** Drops the read scheduled after a move. */
function _clearSettle(state: ListState): void {
    if (state.settleTimer !== null) clearTimeout(state.settleTimer);
    state.settleTimer = null;
}

/** Builds the list and follows the map. Built already, it does nothing. */
export function openFeatureList(): void {
    const adapter = getMapAdapter();
    if (_state || !adapter || typeof document === "undefined") return;
    const shell = _buildShell();
    const state: ListState = {
        ...shell,
        adapter,
        entries: new Map(),
        moved: false,
        focusLayerAfterRebuild: null,
        signature: "",
        settleTimer: null,
        onIdle: () => {
            _clearSettle(state);
            const announceCount = state.moved;
            state.moved = false;
            _rebuild(state, announceCount);
        },
        onMoveStart: () => {
            _clearSettle(state);
            state.moved = true;
        },
        onMoveEnd: () => {
            _clearSettle(state);
            state.settleTimer = setTimeout(state.onIdle, SETTLE_MS);
        },
    };
    _state = state;
    shell.search.addEventListener("input", () => _rebuild(state, false));
    wireEntryHover(shell.groups, adapter, () => state.entries);
    // The interface takes it from here into its pane.
    document.body.append(shell.root);
    adapter.on("idle", state.onIdle);
    adapter.on("movestart", state.onMoveStart);
    adapter.on("moveend", state.onMoveEnd);
    _rebuild(state, true);
}

/** Takes the list away and stops following the map. */
export function closeFeatureList(): void {
    const state = _state;
    if (!state) return;
    _state = null;
    _clearSettle(state);
    try {
        state.adapter.off("idle", state.onIdle);
        state.adapter.off("movestart", state.onMoveStart);
        state.adapter.off("moveend", state.onMoveEnd);
    } catch {
        // A destroyed map refuses the unsubscription; its listeners died with it.
    }
    state.root.remove();
}
