/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Map-access capability — the entity list's model, without DOM.
 *
 * Turns the entities the engine draws into the groups the list shows: one group per
 * layer, in layer-label order, each entry carrying the label a reader sees. A text query
 * narrows the entries; a cap bounds how many are shown.
 *
 * Pure: the layer label and the title of an entity are injected, so the rules here are
 * tested without a map, a profile or a global.
 */

import { getActiveLang } from "../../../utils/i18n/i18n.js";
import type { GeoLeafRenderedEntity } from "../../../contracts/map-adapter.contract.js";

/** One entry of the list: an entity, or a cluster bubble standing for several. */
export interface EntityEntry {
    /** Stable identity across rebuilds — what keeps the focus on the same entry. */
    readonly key: string;
    /** The rendered entity the entry stands for. */
    readonly entity: GeoLeafRenderedEntity;
    /** What the reader sees and hears. */
    readonly label: string;
    /**
     * `true` for an entity whose layer answers no click: it is read in the list, and activating
     * it would open nothing — so it is not offered as a button. Never `true` for a cluster.
     */
    readonly inert: boolean;
}

/** One layer's entries. */
interface EntityGroup {
    readonly layerId: string;
    readonly layerLabel: string;
    readonly entries: readonly EntityEntry[];
}

/** The list as shown, and what was left out. */
export interface EntityListModel {
    readonly groups: readonly EntityGroup[];
    /** Entries shown, across all groups. */
    readonly shown: number;
    /** Entries matching the query before the cap. */
    readonly total: number;
    /**
     * Entities those entries stand for, before the cap: a cluster weighs its members when
     * nothing is searched, and nothing under a search (its members are unknown, it only may
     * hold a match).
     */
    readonly entities: number;
    /** Cluster entries among `total`. */
    readonly clusters: number;
}

/** What the model needs from the profile, injected. */
export interface EntityLabelling {
    /** A layer's display label. */
    layerLabel(layerId: string): string;
    /** An entity's title, or `null` when its layer declares none it carries. */
    titleOf(layerId: string, properties: Record<string, unknown>): string | null;
    /** Label of an entity that has no title, from its rank in its layer (1-based). */
    untitled(rank: number): string;
    /** Label of a cluster bubble standing for `count` entities. */
    cluster(count: number): string;
    /** Whether activating an entity can open anything. */
    opens(layerId: string, properties: Record<string, unknown>): boolean;
}

/** Folds case and accents, so « eglise » finds « Église ». */
export function foldForSearch(text: string): string {
    return text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
}

/**
 * Identity of an entity across rebuilds of the list. Superposed entities without an identifier
 * share it: the list then tells them apart by their rank (`_withOwnKeys`).
 */
export function entityKey(e: GeoLeafRenderedEntity): string {
    if (e.kind === "cluster") return `${e.layerId}|c|${e.clusterId}`;
    if (e.featureId !== null) return `${e.layerId}|f|${String(e.featureId)}`;
    return `${e.layerId}|p|${e.lngLat.lng.toFixed(6)},${e.lngLat.lat.toFixed(6)}`;
}

/**
 * Gives each entry a key of its own: a key names the entity its row opens, so two rows sharing
 * one would open the same entity. The rank is taken in the sorted list, so that it does not
 * depend on the order the engine drew them in.
 */
function _withOwnKeys(entries: readonly EntityEntry[]): EntityEntry[] {
    const uses = new Map<string, number>();
    return entries.map((entry) => {
        const rank = (uses.get(entry.key) ?? 0) + 1;
        uses.set(entry.key, rank);
        return rank === 1 ? entry : { ...entry, key: `${entry.key}|${rank}` };
    });
}

/** Builds the labelled entries of one layer, clusters last, sorted by label. */
function _entriesOf(
    layerId: string,
    entities: readonly GeoLeafRenderedEntity[],
    labelling: EntityLabelling
): EntityEntry[] {
    const collator = new Intl.Collator(getActiveLang(), { numeric: true, sensitivity: "base" });
    const features: EntityEntry[] = [];
    const clusters: EntityEntry[] = [];
    let untitled = 0;
    for (const entity of entities) {
        if (entity.kind === "cluster") {
            clusters.push({
                key: entityKey(entity),
                entity,
                label: labelling.cluster(entity.count),
                inert: false,
            });
            continue;
        }
        const title = labelling.titleOf(layerId, entity.properties);
        const label = title ?? labelling.untitled(++untitled);
        const inert = !labelling.opens(layerId, entity.properties);
        features.push({ key: entityKey(entity), entity, label, inert });
    }
    features.sort((a, b) => collator.compare(a.label, b.label));
    clusters.sort((a, b) =>
        b.entity.kind === "cluster" && a.entity.kind === "cluster"
            ? b.entity.count - a.entity.count
            : 0
    );
    return _withOwnKeys([...features, ...clusters]);
}

/**
 * Builds the list model: groups by layer, narrowed by `query`, at most `cap` entries.
 *
 * Clusters are kept whatever the query: their members are unknown until expanded, and
 * hiding them would hide entities that may match.
 */
export function buildEntityList(
    entities: readonly GeoLeafRenderedEntity[],
    labelling: EntityLabelling,
    query: string,
    cap: number
): EntityListModel {
    const byLayer = new Map<string, GeoLeafRenderedEntity[]>();
    for (const e of entities) {
        const bucket = byLayer.get(e.layerId);
        if (bucket) bucket.push(e);
        else byLayer.set(e.layerId, [e]);
    }
    const needle = foldForSearch(query);
    const collator = new Intl.Collator(getActiveLang(), { numeric: true, sensitivity: "base" });
    const groups = [...byLayer.entries()]
        .map(([layerId, list]) => ({
            layerId,
            layerLabel: labelling.layerLabel(layerId),
            entries: _entriesOf(layerId, list, labelling).filter(
                (en) =>
                    !needle ||
                    en.entity.kind === "cluster" ||
                    foldForSearch(en.label).includes(needle)
            ),
        }))
        .filter((g) => g.entries.length > 0)
        .sort((a, b) => collator.compare(a.layerLabel, b.layerLabel));

    const total = groups.reduce((n, g) => n + g.entries.length, 0);
    let entityCount = 0;
    let clusters = 0;
    for (const en of groups.flatMap((g) => g.entries)) {
        if (en.entity.kind === "feature") entityCount += 1;
        else {
            clusters += 1;
            if (!needle) entityCount += en.entity.count;
        }
    }
    let budget = Math.max(0, Math.floor(cap));
    const capped: EntityGroup[] = [];
    for (const g of groups) {
        if (budget === 0) break;
        const entries = g.entries.slice(0, budget);
        budget -= entries.length;
        capped.push({ ...g, entries });
    }
    const shown = capped.reduce((n, g) => n + g.entries.length, 0);
    return { groups: capped, shown, total, entities: entityCount, clusters };
}
