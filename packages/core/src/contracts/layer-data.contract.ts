/*!
 * GeoLeaf Core — Layer data seam (public contract)
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Public contract for the `GeoLeaf.Layers` kernel seam — generic per-layer
 * feature access & mutation, promoted from the internal `GeoJSONCore` store.
 *
 * `GeoLeaf.Layers` is the single, engine-agnostic surface through which plugins
 * (feature CRUD, offline replay) and in-core capabilities (filter, search) read
 * and mutate a layer's features by `layerId` — with no knowledge of "POI".
 * ⚠️ The two use cases were named by their PLUGIN until the 19/08/2026, and both plugins
 * have since been removed or renamed. A contract described by its callers dates with them;
 * described by its use cases, it stays true. Reads are a promotion of the existing per-layer store; the unit
 * mutations, ephemeral feature-state and dedup-merge are the seam's additions.
 *
 * TS strict, no `any`.
 */

/**
 * Ephemeral GPU-side feature-state (sync badge, hover, selection). Applied via
 * `map.setFeatureState()` and therefore requiring `promoteId` on the source.
 *
 * **A durable flag must ALSO be baked on the feature property** (see `patchFeature`).
 * That has always been the rule; what changed with R6 is the reason it matters.
 *
 * ⚠️ **This said "it is cleared by any source data rebuild (`setData`/`updateLayerData`)",
 * and that is no longer true of every write.** A whole-collection write still clears it.
 * A UNIT mutation now reaches the engine as a diff (`IMapAdapter.applyDataDiff`), which
 * updates features in place and leaves feature-state standing. The two writes therefore no
 * longer agree on this, and the difference is observable.
 *
 * The consequence to know before relying on it: the sync badge paints
 * `coalesce(feature-state.syncStatus, properties._syncStatus)` — **feature-state wins**.
 * While every write cleared it, the baked property was effectively authoritative; it no
 * longer is. Nothing in this repo sets that feature-state today (the only caller of
 * `setFeatureState` is this public passthrough), so no shipped behaviour changes — which
 * is precisely why no clearing was added: it would guard a caller that does not exist and
 * cost an engine call per mutation. An integrator who does set it must now clear it
 * themselves, and this paragraph is the notice.
 */
export interface LayerFeatureState {
    /** `"pending"` → sync badge stroke; `"synced"`/absent → cleared. */
    syncStatus?: string;
    /** Hover halo. */
    hover?: boolean;
    /** Selection halo. */
    selected?: boolean;
    [key: string]: unknown;
}

/**
 * Who last asked for a layer's visibility, as the centralized state records it.
 *
 * A union rather than an enum on purpose: `contracts/` is a **type-pure** surface
 * (gated), so it cannot export a runtime value — and it does not need to. The four
 * names are what makes {@link LayerDataApi.setVisibility} readable at the call site;
 * a caller writing `"system"` gets them checked without anything new being shipped.
 *
 * `"zoom"` is written by the engine when a scale threshold takes over, and is listed
 * for completeness — a caller has no reason to claim it.
 */
export type VisibilitySource = "user" | "theme" | "zoom" | "system";

/**
 * Which style a layer currently wears, as {@link LayerDataApi.getStyle} reports it.
 *
 * Both fields are `string | null` and never absent: a caller must handle "no style
 * applied yet" anyway, and an optional field would let it read `undefined` as a value.
 *
 * ⚠️ `label` is `null` when the applied style has no display name — including the case
 * where the underlying field holds a map-label CONFIG object rather than a name, which
 * the style-file format allows. A name is returned only when it is one.
 */
export interface LayerStyleInfo {
    /** Identifier of the applied style file (`style.id`), or `null` when it carries none. */
    id: string | null;
    /** Display name of the applied style, or `null` when it carries none. */
    label: string | null;
}

/**
 * A layer definition, in the shape a profile's layer entry carries.
 *
 * This is deliberately the SAME object an integrator already writes in a profile
 * — `id` and an optional `label`, then a source (`url`, `dataFile`, or a `data`
 * block), plus the optional style, clustering, geometry and per-layer capability
 * blocks. It is declared here rather than invented so that a layer created at
 * runtime and a layer declared in a profile are described by one contract, and so
 * the JSON Schema that validates profiles keeps describing both.
 *
 * Only `id` is required, exactly as in the profile schema; every other key is
 * optional and reaches the loader untouched.
 */
export interface LayerDefinition {
    /** Unique layer identifier. */
    id: string;
    /** Display label; falls back to `id` when absent. */
    label?: string;
    /** Absolute or origin-relative URL of the layer's GeoJSON. */
    url?: string;
    /** Profile-relative data file, resolved against the active profile. */
    dataFile?: string;
    /**
     * Raw source data supplied by the caller, INSTEAD of a URL to resolve — the
     * same shape a fetched `url` would yield (it goes through the same mapping and
     * conversion). Supplying it makes `url`/`dataFile` unnecessary.
     *
     * 🛑 **A payload is RUNTIME-ONLY: a profile may declare this key, but only
     * empty.** The interface's contract is that a runtime layer and a profile
     * layer are described once; this key is the deliberate exception, and the
     * motive is that a profile is a **static document** — features inlined there
     * would be data frozen into configuration, which is the defect `dataFile`
     * exists to avoid. What a profile may declare is a layer **born empty**: an
     * empty `FeatureCollection`, in its layer file (`configFile`), that makes the
     * layer exist at boot without any request, its features written afterwards
     * with `Layers.setData`. ⚠️ The limit
     * is **mechanical, not merely documented**: `layer-config.schema.json` admits
     * `inlineData` as a `FeatureCollection` whose `features` holds no item, and
     * refuses any other value. No schema runs at load time: the loader reads
     * whatever a definition carries, profile or runtime.
     *
     * 📌 Consumed once and not retained: the loader deletes its internal copy
     * after conversion, so a large collection is not held by the stored layer
     * definition.
     */
    inlineData?: unknown;
    /** Data-source block (`dataUrl`, `vectorTiles`, `directory`…). */
    data?: Record<string, unknown>;
    /** Style references (`default`, `available`, `directory`). */
    styles?: Record<string, unknown>;
    /**
     * Map labels declared on the layer itself — the same object, with the same meaning, as a
     * style file's `label` (`enabled` required; `field`, `visibleByDefault`, `font`, `color`,
     * `opacity`, `buffer`, `offset`). A style that carries its own `label` object keeps priority;
     * this block applies otherwise, including when the default style file is missing.
     * `visibleByDefault` defaults to `false`, as in a style file. Since 3.7.0.
     */
    labels?: {
        enabled: boolean;
        field?: string;
        visibleByDefault?: boolean;
        [key: string]: unknown;
    };
    /**
     * `false` keeps the layer out of the layer manager, and out of it only: the layer still
     * loads, follows its theme's visibility, keeps its legend and stays drivable through
     * `GeoLeaf.GeoJSON.showLayer` / `hideLayer`. It is simply not offered as a toggle — for a
     * snapping support or a computation layer. Absent or `true` lists it. Since 3.9.0.
     */
    showInLayerManager?: boolean;
    /**
     * `false` puts the layer out of the themes' reach: applying a theme neither hides it for
     * not listing it nor changes its visibility or style when it lists it. For a technical
     * layer whose visibility no theme decides (a clustering support, a computation layer). Its
     * visibility stays drivable through `GeoLeaf.GeoJSON.showLayer` / `hideLayer`. Absent or
     * `true`: the themes drive it. Since 3.19.0.
     */
    themeable?: boolean;
    /**
     * Makes the layer findable by `GeoLeaf.Layers.search`, on the feature's id and on the
     * listed `fields` — property names, bare (`"ref"`) or dotted (`"properties.ref"`). A layer
     * without this block is never searched. Since 3.10.0.
     */
    searchable?: { fields: string[] };
    /** Point-clustering configuration. */
    clustering?: Record<string, unknown>;
    /** Geometry type, when it cannot be inferred from the features. */
    geometry?: string;
    /** Id of the plugin that renders this layer, when it is plugin-backed. */
    plugin?: string;
    /** `false` skips the layer, as in a profile. */
    active?: boolean;
    [key: string]: unknown;
}

/** What {@link LayerDataApi.search} accepts beside the query. */
export interface LayerSearchOptions {
    /** Most results returned, best first. Default 10. */
    limit?: number;
    /** Restricts the search to these layers. Default: every layer declaring `searchable`. */
    layerIds?: readonly string[];
}

/**
 * One feature found by {@link LayerDataApi.search}.
 *
 * Its first three fields — `label`, `lat`, `lng`, and `bounds` when present — are the shape of
 * an address-search result, deliberately: a search box listing addresses and features side by
 * side, or a route computed to either, needs no second branch. The rest names the feature, so
 * that {@link LayerDataApi.focus} can frame and select it.
 */
export interface FeatureMatch {
    /** What to display: the first non-empty declared field, else the feature's id. */
    label: string;
    /**
     * Latitude of a position standing for the feature — the point itself, a line's middle
     * vertex, or the centre of anything else's bounding box.
     */
    lat: number;
    /** Longitude of the same position. */
    lng: number;
    /** Bounding box of a line or a polygon, to frame it; absent for a point. */
    bounds?: { north: number; south: number; east: number; west: number };
    /** Layer the feature belongs to. */
    layerId: string;
    /** That layer's display label. */
    layerLabel: string;
    /**
     * The feature's id (`properties.id`, else `id`), or `null` when it carries none — such a
     * feature can be framed from `bounds` or `lat`/`lng`, but not selected.
     */
    featureId: string | null;
    /**
     * The theme to open to see it, when it is not on the map shown — set by
     * {@link LayerDataApi.searchAll} alone. {@link LayerDataApi.reveal} opens it.
     */
    themeId?: string;
    /** Where that is, in words: the layer's label, then the theme's. Set with `themeId`. */
    detail?: string;
}

/** What {@link LayerDataApi.focus} accepts beside the feature. */
export interface LayerFocusOptions {
    /** Zoom a POINT is shown at. Default 17. A line or a polygon is fitted, whatever this says. */
    zoom?: number;
}

/** What {@link LayerDataApi.create} hands back once a layer is on the map. */
export interface CreatedLayer {
    /** The layer's id — the one it can now be addressed by. */
    id: string;
    /** The label it was mounted under. */
    label: string;
    /** Features loaded, when the source yielded a countable body. */
    featureCount?: number;
}

/**
 * The object mounted on `GeoLeaf.Layers`. Reads promote the per-layer
 * `GeoJSONCore` store; the base-dataset writes, unit mutations, visible-subset,
 * reactive paint and merge are the seam's own surface.
 */
export interface LayerDataApi {
    // ── read (GeoJSONCore promotion) ──

    /** All features of a layer (empty array when the layer is unknown). */
    getFeatures(layerId: string): GeoJSON.Feature[];
    /** A single feature by its stable id (`feature.id` or `properties.id`), or `null`. */
    getFeatureById(layerId: string, id: string | number): GeoJSON.Feature | null;
    /** Number of features currently held for a layer. */
    getFeatureCount(layerId: string): number;
    /** Ids of every layer known to the store. */
    listLayerIds(): string[];
    /** `true` when a layer with this id exists in the store. */
    hasLayer(layerId: string): boolean;
    /**
     * Finds features by reference in the layers the map holds — with no network.
     *
     * Searches the layers that declare `searchable`, on the feature's id and the declared
     * fields. Accents, case and word order are ignored, with the filter's own rule. Best
     * first: an exact id, then an exact value, then an id or value starting with the query,
     * then every word found somewhere — and last, the same once the words of the layer's label
     * are set aside: « gare de Rennes » finds « Rennes » in « Gares de voyageurs ».
     *
     * ⚠️ It reads what the map holds, and only that. A layer read from the device store is
     * held, so this works off-network for what was prepared. A layer never loaded —
     * `active: false`, not yet switched on — holds nothing, and a vector-tile layer keeps no
     * feature: neither is found.
     *
     * @param query - What the user typed. A blank query finds nothing.
     * @param opts - `limit` and `layerIds`.
     * @returns The matches, best first, at most `limit`.
     * @example
     * const [hit] = GeoLeaf?.Layers?.search("PT-4472") ?? [];
     * if (hit) console.log(hit.label, hit.layerId, hit.featureId);
     */
    search(query: string, opts?: LayerSearchOptions): FeatureMatch[];
    /**
     * Finds features by reference in every map of the profile, those never opened included.
     *
     * To what {@link LayerDataApi.search} finds, it adds the objects named in the index a built
     * profile declares (`searchIndexFile` in its `profile.json`), requested at the first call and
     * kept. A result that is not on the map shown carries `themeId`, and `detail` to say so; such
     * results take half of `limit` at most. Without an index, without a network, or past two
     * seconds of waiting, it answers with the layers the map holds.
     *
     * ⚠️ The index is written at build time: what was added to a layer since is found only once the
     * map holds that layer.
     *
     * @param query - What the user typed. A blank query finds nothing.
     * @param opts - `limit` and `layerIds`.
     * @returns The matches, best first, at most `limit`. Never rejects.
     * @example
     * const [hit] = (await GeoLeaf?.Layers?.searchAll("gare de Rennes")) ?? [];
     * if (hit) await GeoLeaf?.Layers?.reveal(hit);
     */
    searchAll(query: string, opts?: LayerSearchOptions): Promise<FeatureMatch[]>;
    /**
     * Shows what a search found: frames it, opens its theme when it is on another one, then
     * selects it.
     *
     * The place is framed first and the theme opened without its own view, so the camera moves
     * once. A result chosen while another still waits for its theme replaces it.
     *
     * @param match - A result of {@link LayerDataApi.search} or {@link LayerDataApi.searchAll}.
     * @returns `true` once shown; `false` when there is no map, when the theme could not be
     *   opened, or when another choice was made meanwhile. Never rejects.
     * @example
     * const [hit] = (await GeoLeaf?.Layers?.searchAll("gare de Rennes")) ?? [];
     * if (hit) await GeoLeaf?.Layers?.reveal(hit);
     */
    reveal(match: FeatureMatch): Promise<boolean>;
    /**
     * Brings one feature into view and selects it — the gesture a search result or a list
     * row ends with.
     *
     * A point is flown to (`opts.zoom`, default 17); a line or a polygon is fitted. The
     * feature's `selected` feature-state is then set, and the previously focused feature, on
     * whatever layer, is cleared first: one selection per map.
     *
     * ⚠️ Selection is addressed by `properties.id`: a feature without one is framed, not
     * selected. A whole-collection write to its layer (`setData`, a filter re-feed) clears
     * the selection.
     *
     * @param layerId - The feature's layer.
     * @param id - Its id (`feature.id` or `properties.id`).
     * @param opts - `zoom` for a point.
     * @returns `true` once framed; `false` — and nothing moved — when the layer does not hold
     *   that feature, or there is no map.
     * @example
     * const [hit] = GeoLeaf?.Layers?.search("PT-4472") ?? [];
     * if (hit?.featureId) GeoLeaf?.Layers?.focus(hit.layerId, hit.featureId);
     */
    focus(layerId: string, id: string | number, opts?: LayerFocusOptions): boolean;

    // ── visibility reads ──
    //
    // ⚠️ TWO accessors, and the split IS the design. The underlying state holds a
    // physical flag and an intent flag, and they disagree exactly when it matters:
    // a layer outside its zoom range is wanted but not painted. Handing out the raw
    // state made the two indistinguishable at the call site, and reading the
    // physical one to drive a toggle is a defect that has already been committed.
    // The user's own write is not repeated here — `GeoJSON.showLayer` / `hideLayer` /
    // `toggleLayer` already carry it, hard-wiring `"user"`. What `setVisibility` below
    // adds is the ONLY thing they cannot express: attributing the change to something
    // other than the user.

    /**
     * `true` when the layer is painted on the map right now.
     *
     * This is the PHYSICAL state. A zoom range can force it `false` while the layer
     * is still switched on, so use it to answer "what is on screen" — never to
     * decide what a toggle should show.
     */
    isVisible(layerId: string): boolean;
    /**
     * `true` when the layer is switched on, whatever the map is currently painting.
     *
     * This is the INTENT — what the user or the active theme asked for. It is what a
     * visibility toggle must reflect, since it does not flip on its own when the
     * viewer zooms out of the layer's range.
     */
    isEnabled(layerId: string): boolean;
    /**
     * `true` when a USER action last set this layer's visibility — as opposed to a
     * theme, a zoom threshold or the initial load.
     *
     * ⚠️ Distinct from {@link LayerDataApi.isEnabled}, and the two are easy to
     * confuse: `isEnabled` says WHAT is wanted, this says WHO wanted it. A theme that
     * switches a layer on leaves `isEnabled` true and this false. Read it to decide
     * whether an automatic rule may still override the layer, never to paint a toggle.
     */
    isUserOverridden(layerId: string): boolean;
    /**
     * WHO last set this layer's visibility — `"user"`, `"theme"`, `"zoom"` or `"system"` —
     * or `null` for a layer the store does not know.
     *
     * ⚠️ This is the PULL route, and it exists only because the push one cannot answer
     * for the past. `source` already leaves the core on every change, typed, through the
     * `geoleaf:layer:toggle` event; a consumer subscribed from the start can keep its own
     * table. What no subscription gives is the source of the state as it stands NOW, to a
     * caller that mounted afterwards — a panel rebuilt on navigation, a host re-attaching
     * to a live map. That is the only gap this fills.
     *
     * 🛑 Distinct from {@link LayerDataApi.isUserOverridden}, which answers "is the user's
     * own decision still standing?" — a boolean over one source. This names the source
     * itself, so `"theme"` and `"zoom"` stop being indistinguishable from each other, which
     * is exactly what a caller reconstructing the value from `isUserOverridden` loses.
     *
     * ⚠️ **The recorded source lags a refused write**, and the contract says so rather than
     * pretending otherwise: the manager writes the source only when the physical change goes
     * through, while the intent flags are written unconditionally. A write refused because a
     * higher-ranking source holds the layer leaves the previous source in place — which is
     * the correct answer to "who decided what is displayed", and the wrong one to "who asked
     * last". Read it as the former.
     */
    getVisibilitySource(layerId: string): VisibilitySource | null;

    // ── style read ──

    /**
     * WHICH style is applied to a layer right now — or `null` for a layer the store does
     * not know, and for one no style has been applied to yet.
     *
     * 🛑 **A projection, and the narrowness is the contract.** The runtime entry holds a
     * `currentStyle` whose SHAPE depends on which writer spoke last: applying a style
     * assigns the flattened paint handed to the adapter, which carries no `id` and no
     * `label`, while the style selector restores the full style document over it. A
     * consumer reading that field directly gets one or the other and cannot tell which —
     * a defect already shipped once, where the labels toggle greyed out for good. This
     * returns the two fields that survive both writers, normalised.
     *
     * ⚠️ **The paint is deliberately not exposed.** `style` and `styleRules` are the part
     * whose shape is unstable, and published subpaths are added, never removed: engraving
     * them in the contract would make the instability permanent. A caller needing to draw
     * from the style should say what for — that is a separate decision, not an omission.
     */
    getStyle(layerId: string): LayerStyleInfo | null;

    // ── visibility write ──

    /**
     * Sets a layer's visibility, **naming the source** of the change.
     *
     * 🛑 `source` is REQUIRED, and that is what keeps this from being a second door
     * to an existing room. `GeoJSON.showLayer` / `hideLayer` / `toggleLayer` already
     * carry the user's own actions and hard-wire `"user"`; this route exists only for
     * a caller that must attribute the change to something else — restoring a saved
     * state as `"system"`, applying its own rule as `"theme"`. Needing no attribution
     * means needing the existing trio, not this.
     *
     * The physical state is recomputed against the current zoom before returning, so
     * a layer outside its range stays unpainted while its intent is recorded — the
     * same two-step the existing writes perform.
     *
     * @param layerId - Id of the layer to switch.
     * @param visible - The intent to record.
     * @param source - Who is asking. See {@link VisibilitySource}.
     * @returns `true` when the state actually changed; `false` when the layer is
     *   unknown, or when it already held that intent from a source that outranks
     *   this one.
     */
    setVisibility(layerId: string, visible: boolean, source: VisibilitySource): boolean;

    // ── base dataset write ──

    /**
     * Creates and renders a layer the active profile does not declare, from a
     * definition supplied by the caller.
     *
     * The definition takes the same shape a profile's layer entry carries and
     * travels the same loading path, so the result is indistinguishable from a
     * profile-declared layer once mounted, and a relative `dataFile` resolves
     * against the active profile.
     *
     * ⚠️ This is a CREATE, not an upsert: an id that already names a layer is
     * refused rather than silently overwritten. The two operations have different
     * consequences and only one of them is reversible by the caller. To rewrite the
     * features of a layer that exists, use {@link LayerDataApi.setData}.
     *
     * The created layer is registered with the layer manager, so it gets its row
     * like any profile-declared layer — not only a rendering on the map.
     *
     * @param def - The layer definition. `id` is required.
     * @returns The created layer, or `null` when the definition named no resolvable
     *   source or was skipped by `active: false` (the reason is logged).
     * @throws When `def.id` is missing, or already names a layer.
     */
    create(def: LayerDefinition): Promise<CreatedLayer | null>;

    /**
     * Replaces a layer's base features, re-renders the source, and emits.
     *
     * On a layer that declares a `join`, the features receive their joined fields, written into
     * them, and the layer's join report is published again. The table read at the layer's load
     * is reused: the features reach the map joined, in one write. When that table is not read
     * yet, the features are written at once without the joined fields, then written again once
     * joined — unless a later call replaced them meanwhile. Since 3.26.2: the joined fields were
     * lost before.
     */
    setData(layerId: string, features: GeoJSON.Feature[]): void;
    /** Empties a layer (equivalent to `setData(layerId, [])`). */
    clear(layerId: string): void;

    /**
     * Computes a layer's style again on the features it holds now, and draws it. A graduated
     * style (`classes`) and proportional symbols (`proportional`) are computed when the style is
     * applied — at the layer's load, at a style switch, by a theme — and do not move afterwards
     * on their own, so that the map does not shift under the reader. A caller that wrote the
     * features with values the style reads asks for it here.
     *
     * The style is resolved again from its document as declared, applied like a style switch,
     * and the layer's legend is loaded again. Since 3.27.0.
     *
     * @param layerId - The layer's id.
     * @returns `true` once the style is computed again and drawn; `false`, touching nothing,
     *   when the layer is unknown, when its style declares neither `classes` nor `proportional`,
     *   when the map cannot take it, or when a later call or a style switch overtook this one.
     * @example
     * GeoLeaf.Layers.setData("departements", withCounts);
     * await GeoLeaf.Layers.restyle("departements"); // → true
     */
    restyle(layerId: string): Promise<boolean>;

    // ── unit mutations (per-feature CRUD) ──

    /**
     * Appends one feature to the base dataset. On a layer that declares a `join`, the feature
     * receives its joined fields, as with {@link LayerDataApi.setData}, and the layer's join
     * report is left as it was. Since 3.26.2.
     */
    addFeature(layerId: string, feature: GeoJSON.Feature): void;
    /** Removes one feature by id; returns `true` when a feature was removed. */
    removeFeature(layerId: string, id: string | number): boolean;
    /** Re-keys a feature (temp id → server id) on both `feature.id` and `properties.id`. */
    updateFeatureId(layerId: string, oldId: string | number, newId: string | number): void;
    /**
     * Merges `patch` into a feature's `properties` (baked — persists across
     * source rebuilds). Silent by default (no source rebuild); pass
     * `{ rerender: true }` to re-render immediately.
     */
    patchFeature(
        layerId: string,
        id: string | number,
        patch: Record<string, unknown>,
        opts?: { rerender?: boolean }
    ): void;

    // ── filtered display WITHOUT mutating the base (filter capability) ──

    /**
     * Displays only the features matching `predicate`, WITHOUT mutating the base
     * dataset — the subset is re-derived from the full base on each apply (GPU
     * `setFilter` id-match, JS predicate fallback).
     *
     * Every geometry is filtered alike, lines included. A vector-tile layer keeps
     * no feature in memory, so the predicate has nothing to run on and the layer
     * is left as it is.
     */
    setVisibleSubset(layerId: string, predicate: (f: GeoJSON.Feature) => boolean): void;
    /**
     * Shows again what the subset hid — and lifts the panel's filter with it, which writes the
     * same place. Features hidden by `hideFeatures` stay hidden.
     */
    clearVisibleSubset(layerId: string): void;
    /**
     * The features the last filter pass kept in a layer — the panel's filter or
     * `setVisibleSubset`, which write the same place — so that a view beside the map (a table,
     * a list, a count) shows the same entities as the map.
     *
     * `null` says the layer shows everything it holds: nothing is filtered, the layer is
     * unknown, or its data was written since the last pass (the subset described the data as
     * it was; an active panel filter is replayed on such a write, and the subset comes back
     * with `geoleaf:filters:applied`). An empty list says the filter keeps nothing. Features
     * hidden by `hideFeatures` are not taken out: they are still in the layer's filter.
     *
     * Read it on `geoleaf:filters:applied`; fall back on `getFeatures` when it is `null`.
     * That event is the filter panel's: `setVisibleSubset` emits nothing, so a host that calls
     * it refreshes its own views — a listener may answer the event by setting a subset, and an
     * event of ours would then loop.
     *
     * @param layerId - The layer's id.
     * @returns A copy of the kept features, in the layer's order, or `null`.
     * @example
     * ```ts
     * const rows = GeoLeaf.Layers.getVisibleSubset("shelters") ?? GeoLeaf.Layers.getFeatures("shelters");
     * ```
     */
    getVisibleSubset(layerId: string): GeoJSON.Feature[] | null;
    /**
     * Reads the features of a layer the active profile declares, whether the map has loaded
     * it or not — for a computation over a layer of a theme that is not open. Nothing is
     * drawn: no source, no style, no entry in the layer panel.
     *
     * A layer the map already holds answers with its current features, as `getFeatures`.
     * Otherwise the layer's collection is read from where the profile says it is:
     *
     * - **Read**: a GeoJSON collection from the layer's data file, from a remote address
     *   (`data.dataUrl`), or carried inline. The per-source mapping (`data.mapping`) and the
     *   conversion to GeoJSON are applied as when the layer is shown.
     * - **Refused**, with a `LayerNotReadableError` whose `reason` names the cause: a layer
     *   the profile does not declare, or declares without a source to read (`undeclared`), one
     *   loaded by a plugin (`plugin`), walked from an OGC API (`ogcApi`), drawn from vector
     *   tiles or a raster (`vectorTiles`, `raster`), or read from the device's store
     *   (`offline`); `unavailable` when no reader is registered yet.
     * - **Not applied**: the layer's attribute join — the features are the source's own.
     *
     * The read is bounded: the byte ceiling of every remote read (50 MB), 30 s at most —
     * `timeoutMs` shortens that delay, it does not lengthen it — and the caller's `signal`.
     * The source's answer is kept five minutes for the layer's first display, so the theme that
     * then shows it does not ask the network again. Each call reads the source again: a caller
     * that asks often keeps the features itself.
     *
     * @param layerId - The layer's id.
     * @param options - `signal` aborts the read; `timeoutMs` shortens its delay.
     * @returns The features. The promise rejects with a `LayerNotReadableError`, with the
     *   signal's reason when aborted, with a `TimeoutError` past the delay, or with the error
     *   of the read (HTTP status, `ResponseTooLargeError`).
     * @example
     * ```ts
     * const controller = new AbortController();
     * const sites = await GeoLeaf.Layers.readDeclared("sites", { signal: controller.signal });
     * ```
     */
    readDeclared(
        layerId: string,
        options?: { signal?: AbortSignal; timeoutMs?: number }
    ): Promise<GeoJSON.Feature[]>;
    /**
     * Hides the listed features from the map, WITHOUT touching the store or the layer's
     * filter — for a feature being edited, whose copy is drawn elsewhere meanwhile.
     * `null` (or an empty list) shows them again.
     *
     * Composed with the layer's filter, never substituted for it: the layer shows what passes
     * that filter and is not hidden. (The panel's filter and `setVisibleSubset` share one place
     * — the last of the two to write wins; the hidden set alone is kept apart.) On a clustered
     * layer, a hidden point still counts in its cluster's bubble: clustering is done by the
     * source, before any filter. Until 3.12.0 the editor hid its original by REPLACING the
     * layer's filter: selecting a feature under an active filter put every filtered-out feature
     * back on the map, and releasing it cleared the filter outright. One hidden set per layer:
     * a second call replaces the first. Features are matched on `properties.id`, compared as
     * strings — the key a GeoJSON source promotes to its feature id — and, on a vector-tile
     * layer, on the tile's own feature id too.
     *
     * @param layerId - The layer.
     * @param ids - The features to hide, or `null` to show them again.
     * @example
     * GeoLeaf?.Layers?.hideFeatures("sites", ["PT-42"]);
     * GeoLeaf?.Layers?.hideFeatures("sites", null);
     */
    hideFeatures(layerId: string, ids: readonly (string | number)[] | null): void;

    // ── reactive paint (sync badge, hover/select) — adapter.setFeatureState passthrough ──

    /** Sets ephemeral feature-state on a feature (requires `promoteId` on the source). */
    setFeatureState(layerId: string, id: string | number, state: LayerFeatureState): void;

    // ── offline replay merge (plugin-storage) — normalize-free, dedup by id ──

    /**
     * Upserts features into the base dataset, de-duplicated by id. On a layer that declares a
     * `join`, the incoming features receive their joined fields, as with
     * {@link LayerDataApi.setData}; the layer's join report is left as it was, since its counts
     * cover the whole layer. Since 3.26.2.
     */
    mergeFeatures(layerId: string, features: readonly GeoJSON.Feature[]): void;
}
