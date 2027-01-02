/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * GeoLeaf Contract — EventBus (public type boundary)
 *
 * Formal TypeScript types for the GeoLeaf DOM event bus.
 * The implementation lives in `kernel/events/event-bus.ts`.
 */

import type { JoinReport } from "./join.contract.ts";

// ── Detail payload types ─────────────────────────────────────────────────────

/**
 * Detail payload for `geoleaf:poi:click`.
 *
 * 🛑 **DECLARED, NEVER EMITTED — the only key of the map in that state.** Measured on
 * 17/08/2026: of the 49 events in `GeoLeafEventMap`, 48 are named by emitting code;
 * this one is named by none. Subscribing to `geoleaf:poi:click` therefore triggers
 * nothing today, whatever the interaction.
 *
 * ⚠️ **The `source` field has no referent anymore.** Its two values used to distinguish a
 * click coming from a popup from a direct click on the marker; the POI subsystem was
 * dissolved and nobody computes that distinction anymore. **It is not removed** — the
 * interface has been published on npm since 12/08/2026, and removal would break any
 * consumer reading `e.detail.source`. It is **documented as referent-less**, which is
 * reversible where deletion is not.
 *
 * 📌 To react to a POI click today, the event that actually fires is
 * `geoleaf:poi:panel:open` (see {@link GeoLeafPoiPanelOpenDetail}).
 *
 * Re-measure rather than copy — this sentence becomes false the day an emitter is
 * wired. The command, written WITHOUT a directory glob on purpose:
 *
 * ```bash
 * grep -rn --include=*.ts "geoleaf:poi:click" packages
 * ```
 *
 * ⚠️ Do not reintroduce a path like `packages/<star>/src` here: the star-slash
 * sequence **closes the block comment**, and the file stops compiling. Measured in this
 * very file on 17/08/2026 — 14 gates fell at once, all cascading from `Build`, because
 * a sentence documenting a re-measure command had terminated itself.
 */
export interface GeoLeafPoiClickDetail {
    poiId: string;
    layerId: string;
    /** ⚠️ Referent-less since the POI subsystem was dissolved. See the header above. */
    source: "popup" | "direct";
}

/** Detail payload for `geoleaf:poi:panel:open` */
export interface GeoLeafPoiPanelOpenDetail {
    poiId: string;
    poiName: string;
}

/** Detail payload for `geoleaf:poi:panel:close` */
export interface GeoLeafPoiPanelCloseDetail {
    poiId: string;
}

/**
 * Detail payload for `geoleaf:panel:opened` and `geoleaf:panel:closed`.
 *
 * 🛑 **Not the panel of `geoleaf:poi:panel:*` above.** This pair speaks of the panels of the
 * interface — layers, filters, legend, a plugin's own —, that one of the card opened by clicking
 * a feature. One is identified by a panel, the other by a feature: two distinct payloads.
 */
export interface GeoLeafPanelToggleDetail {
    /** Panel identifier — `"layers"`, `"filters"`, `"legend"`, or the one a module registered. */
    tabId: string;
}

/** Detail payload for `geoleaf:layer:toggle` */
export interface GeoLeafLayerToggleDetail {
    layerId: string;
    visible: boolean;
    source: "user" | "theme" | "zoom" | "system";
}

/**
 * Detail payload for `geoleaf:filters:applied`.
 *
 * A filter pass has just run over the loaded layers: the map and the panel's "no feature
 * matches" line are up to date. `reason` says what asked for the pass.
 *
 * - `"filter"` — the filter itself was applied: Apply, Reset, a control of the panel changed,
 *   or a call to `GeoLeaf.Filter.applyFilter` / `applyNow` / `reset`. ⚠️ Not a proof that the
 *   state DIFFERS from the previous pass: Apply pressed twice emits twice.
 * - `"data"` — the SAME filter replayed because a layer's store changed
 *   (`geoleaf:layer:updated`) while a filter is active. The filter's state has not moved; what
 *   it keeps may have. Emitted since 3.15.0, told apart since 3.16.0.
 *
 * 🛑 **Do not rewrite a layer in answer to `"data"`.** A write fires `geoleaf:layer:updated`,
 * which replays the pass, which emits this event again: a listener that reloads its data and
 * writes it back on every `geoleaf:filters:applied` loops without end. Reload on `"filter"`.
 */
export interface GeoLeafFiltersAppliedDetail {
    /** What asked for the pass: the filter being applied, or a layer's store being written. */
    reason: "filter" | "data";
}

/**
 * Detail payload for `geoleaf:layer:updated`.
 *
 * Dispatched once per mutation of a layer's store. Through `GeoLeaf.Layers`: `setData`,
 * `clear`, `addFeature`, `removeFeature` (when it removed something), `updateFeatureId`,
 * `mergeFeatures`, and `patchFeature` with `{ rerender: true }`. And, since 3.15.0, by every
 * writer of a WHOLE collection around it — a real-time layer's ticks, an OGC layer's
 * auto-refresh, a direct `GeoLeaf.GeoJSON.updateLayerData`: they rewrote the store unannounced
 * before.
 *
 * NOT by a silent `patchFeature`, which changes state only; NOT by the loading of a layer
 * (`geoleaf:geojson:layers-loaded` says that); NOT by a filter or `setVisibleSubset`, which
 * change what is DRAWN, never what the store holds; and not by a plugin that feeds its source
 * without writing the store.
 *
 * What derives from the store listens to it: the open table, the active filter.
 */
export interface GeoLeafLayerUpdatedDetail {
    /** GeoLeaf layer id whose store just changed. */
    layerId: string;
}

/**
 * Detail payload for `geoleaf:layer:added`.
 *
 * Dispatched once per GeoLeaf layer right after its MapLibre source + sub-layers
 * are created (GeoJSON layers and POI cluster groups). Lets capability plugins
 * (e.g. taxonomy) apply per-layer paint/layout once the layer exists, without polling.
 */
export interface GeoLeafLayerAddedDetail {
    /** GeoLeaf layer id that was just added to the map. */
    layerId: string;
    /** MapLibre source id backing the layer (`gl-src-<layerId>` by default). */
    sourceId: string;
    /**
     * GeoJSON geometry-type vocabulary present on the layer
     * (e.g. `["Polygon"]`, `["Point"]`, `["LineString", "Polygon"]`).
     */
    geometryTypes: readonly string[];
}

/**
 * Minimal structural view of a GeoJSON geometry carried on feature-interaction
 * events. Kept structural (not the full `GeoJSONGeometry` union) so the contract
 * stays dependency-free and the payload survives the event bus' JSON clone.
 */
export interface GeoLeafFeatureGeometry {
    /** Geometry type, e.g. `"Point"`, `"LineString"`, `"Polygon"`. */
    type: string;
    /** Raw coordinate array (shape depends on `type`). */
    coordinates?: unknown;
}

/**
 * Detail payload for `geoleaf:feature:click`.
 *
 * Dispatched when a user clicks an interactive GeoJSON / vector-tile feature.
 * Cluster aggregates are excluded. `geoleaf:poi:click` is not the POI counterpart of this
 * event: it is declared in the map and emitted by nothing (see its detail type above).
 * Lets the `feature-info` capability open the popup / side-panel without the
 * kernel knowing how attributes are rendered.
 */
export interface GeoLeafFeatureClickDetail {
    /** GeoLeaf layer id the feature belongs to. */
    layerId: string;
    /** Stable feature id, or `null` when the source has none. */
    featureId: string | number | null;
    /** Feature properties (attribute bag). */
    properties: Record<string, unknown>;
    /** Feature geometry, or `null` when unavailable. */
    geometry: GeoLeafFeatureGeometry | null;
    /** Geographic position of the click. */
    lngLat: { lat: number; lng: number };
    /** Pixel coordinates within the map container at the click point. */
    point: { x: number; y: number };
}

/**
 * Detail payload for `geoleaf:feature:hover`.
 *
 * Dispatched on pointer move (`phase: "move"`) and leave (`phase: "leave"`) over
 * an interactive GeoJSON / vector-tile feature — and, for the keyboard, when an entry of the
 * map-access entity list takes the focus (`"move"`) or loses it (`"leave"`), with a `zIndex`
 * above every layer. `zIndex` lets a consumer show only the topmost overlapping layer's
 * tooltip. On `"leave"`, feature fields are reset (`featureId: null`, empty `properties`).
 */
export interface GeoLeafFeatureHoverDetail {
    /** GeoLeaf layer id the feature belongs to. */
    layerId: string;
    /** Stable feature id, or `null`. */
    featureId: string | number | null;
    /** Feature properties (empty on `"leave"`). */
    properties: Record<string, unknown>;
    /** Pointer position. */
    lngLat: { lat: number; lng: number };
    /** Pixel coordinates within the map container at the pointer position. */
    point: { x: number; y: number };
    /** Layer stacking order — for tooltip priority across overlapping layers. */
    zIndex: number;
    /** `"move"` while hovering, `"leave"` when the pointer exits the feature. */
    phase: "move" | "leave";
}

/** Detail payload for `geoleaf:filter:apply` */
export interface GeoLeafFilterApplyDetail {
    layerIds: string[];
    geometryType?: string;
    activeCount: number;
}

/** Detail payload for `geoleaf:filter:reset` */
export interface GeoLeafFilterResetDetail {
    layerIds?: string[];
}

/** Detail payload for `geoleaf:map:move` */
export interface GeoLeafMapMoveDetail {
    center: { lat: number; lng: number };
    zoom: number;
}

/** Detail payload for `geoleaf:map:zoom` */
export interface GeoLeafMapZoomDetail {
    zoom: number;
    oldZoom: number;
    center: { lat: number; lng: number };
}

/** Detail payload for `geoleaf:plugin:loaded` */
export interface GeoLeafPluginLoadedDetail {
    name: string;
    version: string | null;
}

/** Detail payload for `geoleaf:plugin:lazy-loaded` */
export interface GeoLeafPluginLazyLoadedDetail {
    name: string;
}

/** Detail payload for `geoleaf:plugin:failed` */
export interface GeoLeafPluginFailedDetail {
    name: string;
    error: string;
}

// ── Editor seam (plugin-emitted) ───────────────────────────────────
//
// ⚠️ These ten shapes are NOT exported, unlike the `*Detail` types above — and the
// asymmetry is measured, not stylistic. Those have real, named consumers; these would
// have none: the plugin reaches them through `GeoLeafEventMap[K]`, and an integrator
// does the same (`GeoLeafEventMap["geoleaf:editor:feature-saved"]`), an indexed access
// that cannot diverge from the map. Exporting them would have added ten public names
// nobody calls — `check-orphan-exports` indeed reported them as ten regressions when
// tried. Same arbitration as `AttributeCaptureWidget` in the capture contract.

/**
 * Minimal structural view of a feature as the editor plugin hands it around.
 *
 * ⚠️ Structural rather than imported: `packages/core/src/` must never reference
 * `@geoleaf-plugins/*` (règle `no-plugin-in-core`), and `contracts/` is a type-only
 * surface. The plugin's own `EditorFeature` / `SavedFeature` stay assignable to these
 * shapes — and that is not left to goodwill: the editor IMPORTS these types rather than
 * re-declaring them, the same move `entry.ts` already makes for the toolbar seam after
 * seven plugins carried four divergent forms of it.
 */
interface GeoLeafEditorFeature {
    /** Host-layer feature id. Absent for a brand-new feature (assigned on save). */
    id?: string;
    geometry: GeoLeafFeatureGeometry;
    /** Attribute bag from the capture form. */
    properties: Record<string, unknown>;
}

/**
 * A feature as it comes off the DRAWING engine, before any attribute is captured.
 *
 * ⚠️ Distinct from {@link GeoLeafEditorFeature}, and the distinction is MEASURED, not
 * stylistic: `geoleaf:editor:feature-created` carries a full GeoJSON `Feature` whose `id`
 * is `string | number` (the drawing engine's own identifier), whereas the persistence
 * shape carries a host-layer id that is always a string. The first draft of this contract
 * used one type for both — the compiler refused it on the first typecheck, which is the
 * whole point of typing the emitters against the map rather than beside it.
 */
interface GeoLeafEditorDrawnFeature {
    type: "Feature";
    /**
     * Drawing-engine identifier — NOT the host-layer feature id.
     *
     * ⚠️ STRICT optional, not `| undefined`. `@types/geojson` does declare
     * `id?: string | number | undefined` on `Feature`, and mirroring that compiled — but
     * `check-exact-optional-debt` (EOD-01) refused it with the right argument: the key
     * could then be PRESENT while holding `undefined`, and overwrite a default in a
     * spread merge. The emission site therefore inserts `id` conditionally
     * (`editor/src/events.ts`), which also keeps the payload faithful to what a JSON
     * round-trip would do — `JSON.stringify` drops an `undefined`, it does not carry it.
     */
    id?: string | number;
    geometry: GeoLeafFeatureGeometry;
    properties: Record<string, unknown>;
}

/** Detail payload for `geoleaf:editor:feature-created`. */
interface GeoLeafEditorFeatureCreatedDetail {
    /** The freshly drawn feature, before any attribute is captured. */
    feature: GeoLeafEditorDrawnFeature;
    /** Canonical GeoJSON geometry type, e.g. `"Point"`. */
    geometryType: string;
}

/** Detail payload for `geoleaf:editor:feature-saved`. */
interface GeoLeafEditorFeatureSavedDetail {
    /**
     * The identity the layer holds the feature under: the server's when the write reached it;
     * for a write the offline outbox holds, its client identity (`loc:…`) — kept by the layer
     * for the rest of the session, the next load naming it by its server id once pushed.
     * Empty when neither exists: a backend answering a creation without an id.
     */
    featureId: string;
    layerId: string;
    /**
     * The feature as the write returned it: CONFIRMED by the backend — and possibly different
     * from what was sent — when the write reached it; echoed as sent when the outbox holds it.
     */
    saved: GeoLeafEditorFeature & {
        id: string;
        layerId: string;
        /** Optimistic-concurrency token, when the backend exposes one. */
        version?: string | number;
    };
    /** `false` for a creation, `true` for a modification. */
    isUpdate: boolean;
}

/** Detail payload for `geoleaf:editor:feature-deleted`. */
interface GeoLeafEditorFeatureDeletedDetail {
    featureId: string;
    layerId: string;
}

/**
 * Detail payload for `geoleaf:editor:feature-conflict`.
 *
 * Emitted when the backend answers 409: the local edit and the server state are both
 * carried so a host can arbitrate without re-fetching.
 */
interface GeoLeafEditorFeatureConflictDetail {
    featureId: string;
    layerId: string;
    /** The local edit the user attempted to persist. */
    localFeature: GeoLeafEditorFeature;
    /** The server's current state of the feature (parsed 409 body). */
    serverData: unknown;
}

/** Detail payload for `geoleaf:editor:feature-moved`. */
interface GeoLeafEditorFeatureMovedDetail {
    featureId: string;
    layerId: string;
    /** Geometry captured at selection time — what an undo would restore. */
    oldGeom: GeoLeafFeatureGeometry;
    newGeom: GeoLeafFeatureGeometry;
}

/** Detail payload for `geoleaf:editor:vertex-added` and `geoleaf:editor:vertex-deleted`. */
interface GeoLeafEditorVertexChangedDetail {
    featureId: string;
    layerId: string;
    /** Vertex count AFTER the change. */
    vertexCount: number;
    newGeom: GeoLeafFeatureGeometry;
}

/** Detail payload for `geoleaf:editor:feature-sync-queued`. */
interface GeoLeafEditorSyncQueuedDetail {
    /** Operation kind — `"create"`, `"update"` or `"delete"`. */
    kind: string;
    layerId: string;
    /** Identifier of the queue entry, for correlation with the flush report. */
    entryId: string;
}

/**
 * Detail payload for `geoleaf:offline:outbox-queued` — an edit reached the write queue.
 *
 * 🛑 **Its twin, and for the same reason**: see {@link GeoLeafOutboxDrainedDetail}. Between
 * the two, the core can now describe its whole write cycle — something entered, something
 * left — without a plugin having to speak for it.
 *
 * ⚠️ **Emitted on coalescence and on annulment too.** A merge changes what will be sent, and
 * an annulled create/delete pair lowers the depth: both are changes an indicator must not
 * miss. `queued` says whether a NEW entry was appended; `annulled` whether the pair
 * cancelled out.
 */
interface GeoLeafOutboxQueuedDetail {
    layerId: string;
    localId: string;
    kind: "create" | "update" | "delete";
    /** `true` when a new entry was appended, `false` when the edit merged into one. */
    queued: boolean;
    /** `true` when a create and its delete cancelled out — the queue got SHORTER. */
    annulled: boolean;
}

/**
 * Detail payload for `geoleaf:offline:outbox-drained` — a drain pass just finished.
 *
 * 🛑 **THE CORE'S OWN CHANNEL, AND ITS ABSENCE IS WHAT MADE THE QUEUE A PLUGIN
 * CONCERN.** Until it existed, the only signal that the write queue had moved was
 * `geoleaf:editor:feature-sync-flushed`, emitted by the editor plugin. Anything wanting
 * to show what is still owed to the server therefore depended on a plugin being loaded
 * — including the core itself, which paints nothing without it. The drain lives in the
 * core (`capabilities/offline/write/push-engine.ts`); its announcement belongs there too.
 *
 * ⚠️ **These are the numbers of the PASS, never the remaining depth.** `pushed + failed`
 * does not describe the queue afterwards: entries can quarantine mid-pass, and deferred
 * ones were never touched. A listener that needs the depth reads it — the editor's
 * pending badge already does exactly that.
 *
 * Emitted on `document`, on **every completed pass including the empty one**: a listener
 * told only about non-empty drains cannot tell "nothing was owed" from "nobody drained".
 *
 * ⚠️ NOT exported, like its `geoleaf:editor:*` neighbours and unlike
 * `GeoLeafCacheEvictedDetail`: nothing imports it BY NAME today, and an export with no
 * importer is what `check-orphan-exports` counts. Integrators reach it through
 * `GeoLeafEventMap["geoleaf:offline:outbox-drained"]`, which is the same type. It becomes
 * an export the day a module imports it — not a day earlier.
 */
interface GeoLeafOutboxDrainedDetail {
    /** Entries the pass actually took in hand. */
    attempted: number;
    /** Entries the server accepted, hence removed from the queue. */
    pushed: number;
    /** Entries left owed, their attempt counter spent. */
    failed: number;
    /** Entries walked past, their retry delay not yet elapsed. */
    deferred: number;
    /** Conflicts detected then settled by `lastWriteWins`. */
    conflicts: number;
    /**
     * What stopped the pass before the end of the queue, or `null`.
     *
     * - `authRequired` — a write was answered 401: the session is over. The automatic
     *   triggers pause until a person sends or requeues.
     */
    haltedBy: "authRequired" | null;
    /**
     * Captures walked past because their layer declares `write.auth: "bearer"` and no session
     * is open: nothing was sent for them, they stay queued, and the pass went on with the
     * rest. The triggers keep running — the periodic tick included. The sync strip reads this
     * count to say a sign-in is required.
     */
    heldForSession: number;
    /**
     * Captures walked past because another session made them: their layer declares
     * `write.auth: "bearer"` and the session reader names a different subject than the one
     * they were stamped with. Nothing was sent for them; they leave under their own session.
     */
    heldForOwner: number;
}

/**
 * Detail payload for `geoleaf:offline:quarantine-exited` — entries left quarantine.
 *
 * The third voice of the write cycle, after {@link GeoLeafOutboxQueuedDetail} (something
 * entered) and {@link GeoLeafOutboxDrainedDetail} (a pass ended): an entry SET ASIDE left by
 * one of its two exits. Without it, `Storage.requeueQuarantined()`, `requeueAll()` and
 * `discardQuarantined()` changed the queue in silence — a counter of the entries set aside
 * stayed stale, and a requeue on a calm queue sent nothing before the next trigger.
 *
 * Emitted on `document`, **once per gesture**: a `requeueAll()` that brings forty entries back
 * is one event carrying forty entries. **A gesture that moved nothing is not announced** — a
 * refusal, or a `requeueAll()` with nothing to requeue.
 *
 * A capture held for another person's session and discarded is announced here too
 * (`exit: "discarded"`): it changes the same counts, and the same windows read it.
 *
 * ⚠️ A `requeued` exit also asks the drain for a pass: requeueing is asking to send. A
 * `discarded` one does not — nothing is left to send.
 *
 * ⚠️ NOT exported, like its two neighbours and for the same reason: integrators reach it
 * through `GeoLeafEventMap["geoleaf:offline:quarantine-exited"]`.
 */
interface GeoLeafQuarantineExitedDetail {
    /** Which exit was taken: back in the queue, or destroyed on the operator's confirmation. */
    exit: "requeued" | "discarded";
    /** The entity each departed entry edits, in the order they left. Never empty. */
    entries: ReadonlyArray<{ layerId: string; localId: string }>;
}

/**
 * Detail payload for `geoleaf:offline:write-conflict`.
 *
 * 🛑 **THE DRAIN ONLY EVER SAID A NUMBER.** {@link GeoLeafOutboxDrainedDetail} carries a
 * `conflicts` tally, which tells a banner that something was settled and tells no one WHAT.
 * The repository's other conflict signal, `geoleaf:editor:feature-conflict`, belongs to the
 * editor's ONLINE adapter and its 409 — it never fires for a queued write. A host wanting to
 * show what was crushed had no signal at all.
 *
 * ⚠️ Emitted AFTER the overwrite landed, once per settled conflict, and it carries the
 * crushed row so a host can act without re-reading the store.
 *
 * ⚠️ NOT exported, like its neighbours: integrators reach it through
 * `GeoLeafEventMap["geoleaf:offline:write-conflict"]`, which is the same type.
 */
interface GeoLeafOfflineWriteConflictDetail {
    layerId: string;
    localId: string;
    /** The row's server identity, when the record had one. */
    serverId: string | null;
    kind: "create" | "update" | "delete";
    /** The queue entry the conflict came from. */
    entryId: string;
    /** When it was settled, milliseconds since epoch. */
    detectedAt: number;
    /** The marker the local edit was based on — the filter that matched nothing. */
    baseVersion: { kind: "timestamp"; value: string } | null;
    /** The marker the crushed row carried. `null` unless `readOutcome` is `"read"`. */
    serverVersion: { kind: "timestamp"; value: string } | null;
    /** The crushed row, as the server returned it. `null` unless `readOutcome` is `"read"`. */
    serverFeature: Record<string, unknown> | null;
    /**
     * What the re-read could establish — `"read"`, `"absent"` (the server holds no such row),
     * or `"unreadable"` (it could not conclude, and the overwrite happened anyway).
     */
    readOutcome: "read" | "absent" | "unreadable";
    /** The policy that settled it. */
    settledBy: "lastWriteWins";
}

/** Detail payload for `geoleaf:editor:feature-sync-flushed`. */
interface GeoLeafEditorSyncFlushedDetail {
    pushed: number;
    failed: number;
}

/**
 * Payload of `geoleaf:geolocation:statechange` — the position watch started or stopped.
 *
 * ⚠️ **Emitted on the MAP CONTAINER, not through the bus** (`capabilities/geolocation/geolocation.ts`),
 * with `bubbles: true` — it therefore bubbles up to `document` and can be listened to both ways.
 *
 * 🛑 It was named `gl:geoloc:statechange` until 16/08/2026, and that name made it
 * **invisible to EM-01**, whose recognition is anchored on `^geoleaf:`. This was not a
 * debt recorded anywhere: it was a blind spot that showed up in no count. The
 * `docs/specs/capacites/geolocation.md` sheet even documented it as deliberate — an
 * accurate fact can describe a blindness without fixing it.
 */
export interface GeoLeafGeolocationStateChangeDetail {
    /** `true` when the watch starts, `false` when it stops. */
    active: boolean;
}

/**
 * Detail payload for `geoleaf:offline:pull-progress` — one page of a layer pull landed.
 *
 * 🛑 **A SEPARATE EVENT FROM `geoleaf:cache:progress`, and the motive is measured.** The
 * tile/resource download reports through `cache/progress-tracker.ts`, whose state is a
 * MODULE-LEVEL singleton re-initialised per run. The feature pull runs after that run has
 * already emitted its 100 %: feeding the same tracker would either reset a finished bar or
 * make two producers share one mutable state. Two phases of one gesture, two signals.
 *
 * ⚠️ **`total` is the SOURCE's total only when the source served it.** OGC API Features
 * carries `numberMatched`; a server omitting it leaves the loader with nothing but its own
 * running count, and `total` then equals `current` — a bar that fills as it goes rather
 * than a fraction of a known whole. `totalIsKnown` says which of the two the consumer is
 * looking at, because a progress bar that reaches 100 % three times is worse than one that
 * never announces a percentage.
 */
export interface GeoLeafOfflinePullProgressDetail {
    /** Layer being pulled. */
    layerId: string;
    /** Entities written so far, this page included. */
    current: number;
    /** The source's total when known, otherwise `current` — see `totalIsKnown`. */
    total: number;
    /** `false` when the server served no `numberMatched`: `total` is then a running count. */
    totalIsKnown: boolean;
    /** 0-100, already scaled — consumers display it, they do not recompute it. */
    percentage: number;
}

/**
 * Detail payload for `geoleaf:cache:evicted` — a cache made room for itself.
 *
 * 🛑 THERE ARE **TWO** PRODUCERS, AND THAT IS DELIBERATE. The pattern recommended
 * elsewhere — a single emission point guarded by a test, precedent `editor-events.ts` —
 * is not reachable here: the two stores evict from different contexts, and no code can
 * be shared between them.
 *
 * | Producer | Store | What triggers it |
 * |---|---|---|
 * | `capabilities/offline/cache/cache-manager.ts` (`_enforceCacheQuota`) | IndexedDB | end of a profile download, `maxCacheBytes` budget exceeded |
 * | `kernel/storage/sw-core.js` → `kernel/storage/sw-register.ts` | Cache API | origin-quota pressure, or a write refused for quota |
 *
 * The second goes through a `postMessage`: a Service Worker has no `document`, and it is
 * copied verbatim into the deploy variants — it can import neither this contract nor the
 * bus. `sw-register.ts` is the only place that re-establishes the signal on `document`.
 *
 * ⚠️ `freedBytes` is **absent on the Cache API side**, and that is not an oversight: the
 * Cache API exposes no entry size. `offline-ui` already omits the size when missing —
 * fabricating a number would be worse than staying silent.
 */
export interface GeoLeafCacheEvictedDetail {
    /** Number of records ACTUALLY removed. */
    evicted: number;
    /** Bytes reclaimed — known on the IndexedDB side only. */
    freedBytes?: number;
    /** Store size before eviction (bytes on IndexedDB, entry count on Cache API). */
    totalBefore?: number;
    /** Store size after eviction, same unit as {@link totalBefore}. */
    totalAfter?: number;
    /** Which store evicted. Absent = IndexedDB, the historical shape. */
    store?: "indexeddb" | "cache-api";
    /**
     * Why. `pressure` = the ORIGIN quota is close to saturation; `quota` = a write was
     * refused. The worker's routine trim does not emit — it runs on every pan, and one
     * toast per map move teaches users to stop reading them.
     */
    reason?: "pressure" | "quota";
}

/**
 * Detail payload for `geoleaf:popup:action`.
 *
 * Dispatched when a user clicks a popup or side-panel action button (`type: "action"` in
 * `popup.fields`). Listen via `GeoLeaf.events.on("geoleaf:popup:action", …)`.
 *
 * ## The payload is NOT JSON — and that is the point
 *
 * Five fields are plain data; `button`, `setBusy` and `close` are a live DOM node and two
 * closures. The key therefore lives in {@link GeoLeafRawEventMap}, not in the sanitising bus,
 * which would have delivered them as `{}` and `undefined` **without any error**.
 *
 * ⚠️ **Consequence for subscribers, and it is the only breaking part of this change:**
 * `JSON.stringify(e.detail)` now **throws** (circular DOM reference), and passing the detail to
 * `postMessage` / a `Worker` throws `DataCloneError`. Copy the fields you need instead:
 * `const { actionId, layerId, featureId, properties } = e.detail;`
 *
 * ## Attack surface, stated rather than implied
 *
 * This is a `document` event: any script on the page can hear it, and therefore any script can
 * now call `close()` or `setBusy()` on the popup. That is a real widening — and an acceptable
 * one, because the same script can already do
 * `document.querySelector(".gl-poi-popup__action").click()`. The confidentiality rule on
 * `properties` below is what actually guards this channel, and it is unchanged.
 *
 * @example Handle an action, showing progress and closing on success. Subscribe with
 * `GeoLeaf.Events.on("geoleaf:popup:action", (e) => onPopupAction(e.detail))`.
 * ```ts
 * function onPopupAction(d: GeoLeafPopupActionDetail): void {
 *     if (d.actionId !== "tickets:create-request") return;
 *     d.setBusy(true);
 *     void createRequest(d.featureId)
 *         .then(() => d.close())
 *         .finally(() => d.setBusy(false));
 * }
 * ```
 */
export interface GeoLeafPopupActionDetail {
    /** Opaque action identifier from the button config. */
    actionId: string;
    /** Layer the feature belongs to. */
    layerId: string;
    /** Feature/POI identifier (null when the source has no stable id). */
    featureId: string | number | null;
    /**
     * Whitelisted subset of feature properties, per the `payloadFields` option of the button.
     *
     * ⚠️ **Without `payloadFields`, this is `{}`** — the default goes to confidentiality, not
     * convenience, because this is a document event any script on the page can hear. There is
     * no "send everything" mode, and adding one is not a configuration gap.
     */
    properties: Record<string, unknown>;
    /** Geographic position of the popup, when available. */
    lngLat?: { lat: number; lng: number };
    /**
     * The button that was clicked, for host-owned visual state.
     *
     * Live node, not a copy: mutating it mutates what the user sees. Prefer {@link setBusy} for
     * the pending state — it keeps the busy convention in one place.
     */
    button: HTMLElement;
    /**
     * Toggles the button's pending state: `disabled`, `aria-busy`, and the
     * `gl-poi-popup__action--busy` modifier.
     *
     * Safe to call after the surface has closed — it writes to a detached node, which is inert.
     * That is why a `.finally(() => d.setBusy(false))` needs no guard.
     *
     * @param busy - `true` to enter the pending state, `false` to leave it.
     */
    setBusy(busy: boolean): void;
    /**
     * Closes the surface the button was rendered in — the popup **or** the side panel, never
     * both.
     *
     * ⚠️ This is deliberately narrower than `GeoLeaf.FeatureInfo.close()`, which closes both
     * surfaces unconditionally and emits `geoleaf:poi:panel:close` as it goes. A popup button
     * calling that would have closed an unrelated side panel and announced a panel close nobody
     * performed.
     *
     * Idempotent: closing an already-closed surface does nothing.
     */
    close(): void;
}

// ── Table seam (plugin-emitted) ──────────────────────────────────────────────
//
// Same export arbitration as the editor seam above: these shapes are NOT exported.
// The plugin reaches them through `GeoLeafEventMap[K]` — its `fireEvent` is generic over
// the map, so every emission site is checked against it — and an integrator does the same.
//
// 🛑 **Nine of these ten names are a special case in this file, and you need to know it to
// read them.** Until 13/08/2026 they were INVISIBLE to every event gate of the repo:
// `fireEvent` composed the name at runtime (`map.fire("geoleaf:" + eventName)`), so no
// complete literal existed in source, so `EVENT-MAP` could demand nothing and
// `CONSUMER-CONTRACT` had to declare them out of measurement reach. Two of them
// (`opened`, `closed`) were even classified "broken" in the downstream manifest on the
// strength of that blindness, while they were emitted AND listened to. The typing below
// is therefore not the point of the change: it is its CONSEQUENCE. The point was to make
// the gate seeing.
//
// All ten go out on `document`, and there only.

/** Minimal structural view of a feature as the `table` plugin carries it around. */
interface GeoLeafTableFeature {
    id?: string | number;
    properties?: Record<string, unknown>;
    [key: string]: unknown;
}

/**
 * Export formats of the `table` plugin.
 *
 * ⚠️ Structural mirror of its `ExportFormat` (`plugins/table/src/export.ts`), not an import:
 * `packages/core/src/` never references `@geoleaf-plugins/*`. The mirror cannot drift
 * silently — the plugin emits against `GeoLeafEventMap[K]`, so a format added there
 * without being added here does not compile.
 */
type GeoLeafTableExportFormat = "geojson" | "csv" | "kml" | "gpx" | "excel";

/** Detail payload for `geoleaf:table:layerChanged`. `null` = no layer displayed anymore. */
interface GeoLeafTableLayerChangedDetail {
    layerId: string | null;
}

/**
 * Detail payload for `geoleaf:table:sortChanged`.
 *
 * ⚠️ `direction` is `string | null`, not `"asc" | "desc" | null`: the plugin's `SortState`
 * declares it that way and the payload is emitted as-is. Narrowing here would lie about
 * what actually reaches the subscriber — a profile's `defaultSort.order` pours an
 * unvalidated value into it. Narrowing is a plugin-side change, to be made there first.
 */
interface GeoLeafTableSortChangedDetail {
    field: string | null;
    direction: string | null;
}

/** Detail payload for `geoleaf:table:selectionChanged` and `geoleaf:table:zoomToSelection`. */
interface GeoLeafTableSelectionDetail {
    layerId: string | null;
    selectedIds: string[];
}

/** Detail payload for `geoleaf:table:highlightSelection`. */
interface GeoLeafTableHighlightDetail {
    layerId: string | null;
    selectedIds: string[];
    /** `false` = the highlight was just removed. */
    active: boolean;
}

/** Detail payload for `geoleaf:table:exportSelection`. */
interface GeoLeafTableExportSelectionDetail {
    /** `""` when no layer is current — the plugin falls back to the empty string. */
    layerId: string;
    format: GeoLeafTableExportFormat;
    selectedIds: string[];
    /** The exported features, exactly as they go to the download. */
    rows: GeoLeafTableFeature[];
}

/** Detail payload for `geoleaf:table:exportLayer` and `geoleaf:table:exportRows`. */
interface GeoLeafTableExportLayerDetail {
    layerId: string;
    format: GeoLeafTableExportFormat;
    /** Number of exported features: the whole layer, or the rows the table shows. */
    count: number;
}

/**
 * Detail payload for `geoleaf:table:rowActivated`.
 *
 * Emitted when the user ACTIVATES a row: a double-click on it, or Enter while the row itself
 * has the focus. Never from the row's checkbox cell, never from the sort header. The name
 * states an intention, not a gesture — what activation opens is the subscriber's decision;
 * the table opens nothing.
 *
 * ⚠️ **A double-click leaves the selection as it was, but not silently.** Its first click
 * toggles the selection like any click (no click is delayed to wait for a second one), and
 * the activation then restores the selection and the range anchor of before that click. A
 * subscriber of `geoleaf:table:selectionChanged` therefore sees TWO emissions around a
 * double-click — the toggle, then the restore — and the second carries the initial
 * selection. Enter emits no `selectionChanged` at all.
 *
 * The payload holds no live DOM node: it is structured-cloneable as long as the layer's
 * properties are.
 */
interface GeoLeafTableRowActivatedDetail {
    /** The layer the table displays. */
    layerId: string | null;
    /**
     * The row's identifier — the one `geoleaf:table:selectionChanged` lists in `selectedIds`.
     *
     * ⚠️ Always a string, and SYNTHETIC (`__gl_row_<n>`) when the feature carries no
     * identifier of its own: it then names a row of this table, not a record. Read the
     * record's own key off `properties` in that case.
     */
    featureId: string;
    /**
     * The feature's COMPLETE properties as the table holds them — not only the displayed
     * columns. A shallow copy: nested objects are shared with the layer's data. `{}` when
     * the feature has none.
     */
    properties: Record<string, unknown>;
}

// ── Connector seam (plugin-emitted) ──────────────────────────────────────────
//
// Same export arbitration as the `editor` and `table` seams: shapes not exported,
// reached through `GeoLeafEventMap[K]`.
//
// 🛑 **These six names lived OUTSIDE the naming domain until 13/08/2026** — they were
// called `connector:*`, without the `geoleaf:` prefix. The repo's event survey is
// anchored on `^geoleaf:`, so all six were **structurally invisible** to EM-01: not an
// exemption anyone granted, a blindness nobody chose. Prefixing them brought them into
// the measured field, and EM-01 claimed all six at once — which is the only possible
// demonstration that the blindness was real.
//
// ⚠️ **They do NOT go through `dispatchGeoLeafEvent`**, and two of them cannot:
// `signup-requested` and `forgot-password-requested` are `cancelable`; their emitters
// read the return of `dispatchEvent` to call `preventDefault()` on the link. The
// sanitising bus builds its events without `cancelable` and returns `void` — routing
// them through it would kill cancellation silently. They therefore keep a raw
// `CustomEvent`, and this contract types them without claiming to carry them (cf. the
// `GeoLeafEventMap` warning: what decides membership is the PAYLOAD, not the carrier).
//
// ⚠️ **The `geoleaf:connector:*` namespace is now SHARED.** The downstream consumer
// maintains a proprietary plugin emitting six other names under this same prefix
// (`ready`, `bbox-loading`, `bbox-loaded`, `data-version-changed`, `error`,
// `auth-required`). Verified on 13/08/2026: no overlap with the six below, and again on
// 04/10/2026 when `login-failed` was added. But nothing, on either side, prevents a future
// collision — a name added here must be checked against that list.

/** Detail payload for `geoleaf:connector:token-refreshed` and `:authenticated`. */
interface GeoLeafConnectorBaseUrlDetail {
    /** Root of the backend concerned — several connectors can coexist. */
    baseUrl: string;
}

/** Detail payload for `geoleaf:connector:auth-error`. */
interface GeoLeafConnectorAuthErrorDetail {
    baseUrl: string;
    /** English, meant for logs and support — not a user-facing string. */
    error: string;
    /**
     * Why the session ended (connector 1.6.0):
     *
     * - `refused` — the server refused the renewal, or answered one that cannot renew;
     * - `responseLost` — `contract: "pair"`: the refresh token was sent and the answer never came;
     * - `hostToken` — `getToken` mode: the host had no token to give after a `401`.
     */
    cause: "refused" | "responseLost" | "hostToken";
    /** HTTP status of the refusal; absent when no server answered. */
    status?: number;
    /** The application's code for the refusal, when it declared one. */
    code?: string;
}

/**
 * Detail payload for `geoleaf:connector:login-failed` — a sign-in from the connector's login
 * window was refused, or could not conclude.
 *
 * ⚠️ Not `:auth-error`: that one says an ESTABLISHED session died. This one says no session
 * was opened, and why as far as the server said it.
 */
interface GeoLeafConnectorLoginFailedDetail {
    baseUrl: string;
    /** The failure, as a short English message — `"Invalid credentials"`, `"Network unavailable"`… */
    error: string;
    /** HTTP status of the server's answer; absent when the exchange never got one. */
    status?: number;
    /**
     * What the server said of its refusal, when it answered RFC 9457 problem details
     * (`application/problem+json`). `type`, `title` and `detail` are present only as non-empty
     * strings; `body` is the whole parsed answer, extension members included. It is the
     * server's text: render it as text.
     */
    problem?: {
        type?: string;
        title?: string;
        detail?: string;
        body: Record<string, unknown>;
    };
    /**
     * The application's code for the refusal (connector 1.6.0): the problem's `code` or `error`
     * member, or what `auth.readRefusal` read. Absent when the server gave none.
     */
    code?: string;
    /** The server's message as `auth.readRefusal` read it (connector 1.6.0). Render it as text. */
    serverMessage?: string;
}

/** Detail payload for `geoleaf:connector:credential-button-clicked`. */
interface GeoLeafConnectorCredentialClickDetail {
    baseUrl: string;
    /** State at click time — `true` = a valid token was already present. */
    authenticated: boolean;
}

/**
 * Detail payload for `geoleaf:connector:signup-requested` and `:forgot-password-requested`.
 *
 * ⚠️ Both events are **cancelable**: calling `preventDefault()` on them prevents the
 * navigation to `url`, which is the intended way for a host to open its own page.
 */
interface GeoLeafConnectorLinkRequestDetail {
    /** Configured target (`auth.signupUrl` / `auth.forgotPasswordUrl`). */
    url: string;
}

/** Detail payload for `geoleaf:guided-tour:started` and `:ended` (guided-tour 1.0.0). */
interface GeoLeafGuidedTourDetail {
    /** The chapters followed, in order. */
    chapters: readonly string[];
    /** At the end: every step was seen, the user left, or the application stopped the tour. */
    reason?: "finished" | "quit" | "stopped";
}

/** Detail payload for `geoleaf:guided-tour:step` (guided-tour 1.0.0). */
interface GeoLeafGuidedTourStepDetail {
    chapter: string;
    /** The step, as `<sub-tutorial>.<step>`. */
    step: string;
    /** Its rank in the chapter, from 1. */
    rank: number;
    count: number;
}

/**
 * Detail payload for `geoleaf:position-share:refused` (position-share 1.1.0) — the server
 * refused a position with a refusal code listed in `modules.position-share.stopOnRefusal`.
 *
 * It carries no position, no client id and nothing of the server's body but its code.
 */
interface GeoLeafPositionShareRefusedDetail {
    /** HTTP status of the refusal — `403`, or one listed in `stopOnRefusalStatus`. */
    status: number;
    /** The refusal code read in the body, one of `stopOnRefusal`. */
    code: string;
}

/**
 * Detail payload for `geoleaf:ws:message-dropped` — a message too large to be read, set aside by
 * the `websocket` plugin. The connection goes on.
 */
interface GeoLeafWsMessageDroppedDetail {
    /** The transport in use, as `GeoLeaf.Ws.init()` was given it. */
    transport: string;
    /** The channel whose subscribers missed it, as it was subscribed to. */
    channel: string;
    /** The size it went over, in bytes. */
    maxMessageBytes: number;
}

/**
 * Detail payload for `geoleaf:ws:channel-refused` (websocket 1.2.0) — one channel the server does
 * not let this connection listen to, while the connection and its other channels go on.
 */
interface GeoLeafWsChannelRefusedDetail {
    /** The transport in use, as `GeoLeaf.Ws.init()` was given it. */
    transport: string;
    /** The channel, as it was subscribed to. */
    channel: string;
    /** What is known of the refusal, the secrets of `auth` struck out. */
    message: string;
}

/**
 * Detail payload for `geoleaf:position-share:status` (position-share 1.2.0) — the state of the
 * emitter, for a host that shows it itself. Dispatched at each change of state, and at each
 * sample the server accepted (`lastSentAt` moves).
 *
 * It carries no position and no client id.
 */
interface GeoLeafPositionShareStatusDetail {
    /**
     * `idle` (never started), `waiting` (running, no fix), `sending`, `hidden` (running, held
     * while the page is hidden) or `stopped`.
     */
    state: "idle" | "waiting" | "sending" | "hidden" | "stopped";
    /** Why it stopped, when `state` is `stopped`. */
    reason?: "user" | "refused" | "permission-denied" | "unmounted";
    /** HTTP status of the refusal, when `reason` is `refused`. */
    status?: number;
    /** The refusal code, when `reason` is `refused`. */
    code?: string;
    /** Epoch milliseconds of the last sample the server accepted, `null` before the first. */
    lastSentAt: number | null;
}

/**
 * Detail payload for `geoleaf:timeline:change` (timeline 1.0.0) — the date the map shows. Dispatched
 * when the date changes, and when playback starts or stops. Also readable at any time:
 * `GeoLeaf.Timeline.getState()`.
 */
interface GeoLeafTimelineChangeDetail {
    /** The date shown, in ISO 8601 at the precision it was declared with; `null` without one. */
    date: string | null;
    /** Its place among the dates, from 0; `-1` without one. */
    index: number;
    /** How many dates the timeline holds. */
    count: number;
    /** Whether the timeline is playing. */
    isPlaying: boolean;
}

/**
 * Detail payload for `geoleaf:spatial-join:report` (spatial-join 1.0.0) — what the last run of a
 * join did. Dispatched after each run, and for each join the plugin refuses when it starts. Also
 * readable at any time: `GeoLeaf.SpatialJoin.getReport(id)`.
 */
interface GeoLeafSpatialJoinReportDetail {
    /** The join's id, as the profile declares it. */
    id: string;
    /**
     * `ok` (computed), `waiting` (a layer is not loaded yet), `refused` (the declaration cannot
     * run) or `error` (the run failed).
     */
    status: "ok" | "waiting" | "refused" | "error";
    /** Why, when `status` is not `ok`. */
    reason?: string;
    /** Point features read. */
    points: number;
    /** Contour features read. */
    contours: number;
    /** Points inside a contour. */
    assigned: number;
    /** Points inside no contour. */
    outside: number;
    /** Point features without a usable position, left out. */
    invalid: number;
    /** Contours that hold no point. */
    empty: number;
    /** Where the computation ran, `null` when it did not. */
    mode: "worker" | "main" | null;
    /** Duration of the run in milliseconds. */
    ms: number;
    /** `true` when the contours were written; `false` when their values were already these. */
    written: boolean;
    /** `true` when the contours' style was computed again on the new values. */
    restyled: boolean;
    /** Epoch milliseconds of the run. */
    at: number;
}

// ── Event map ────────────────────────────────────────────────────────────────

/**
 * Map of the GeoLeaf custom DOM events whose payload is **JSON-serialisable**.
 *
 * The membership criterion is the PAYLOAD, not the carrier — that is what makes this map's
 * boundary a real one and not a stylistic split. `dispatchGeoLeafEvent` deep-clones every
 * payload through `JSON.parse(JSON.stringify(detail))` (`kernel/events/event-bus.ts`);
 * a detail holding a DOM node, a function or a `Map` does not survive that round-trip, and
 * belongs in {@link GeoLeafRawEventMap} instead. The two maps state one rule from both ends.
 *
 * The `Events` facade subscribes to both maps (`kernel/events/facade.ts`); only emission
 * through the sanitising bus is restricted to this one.
 *
 * ⚠️ **Being listed here does NOT mean the event travels through that bus** — it means it
 * COULD. This sentence used to read « events carried by the sanitising bus », which
 * was narrower than the rule the two maps actually enforce, and it had no answer for the
 * nine `geoleaf:editor:*` events: their payloads clone perfectly, but the editor dispatches
 * them as raw `CustomEvent`s and `dispatchGeoLeafEvent` is exported to no plugin. Reading
 * the criterion as the carrier would have pushed them into the raw map, whose own warning —
 * « adding a key here is a statement that the payload CANNOT be JSON-cloned » — they
 * contradict. Arbitré par Mattieu : the payload decides, and the carrier is a separate
 * question this contract deliberately does not type.
 */
export interface GeoLeafEventMap {
    // Lifecycle
    "geoleaf:app:ready": { version?: string; timestamp?: number };
    "geoleaf:map:ready": undefined;
    /**
     * The boot could not complete. Emitted by `app/boot-failure.ts`, the first terminal
     * failure winning. A watchdog expiry is the one PROVISIONAL case: a late reveal may still
     * follow it, and `geoleaf:app:ready` is then the recovery signal.
     *
     * ⚠️ Dispatched CANCELABLE: a host that renders its own failure interface calls
     * `preventDefault()`, and the default screen is not drawn in `#gl-loader`. The payload is
     * JSON-safe, which is what places the key in this map. Subscribe BEFORE `GeoLeaf.boot()`.
     *
     * `reason: "engine"` (since 3.13.0): no MapLibre GL JS engine was found when the map was
     * built — neither `globalThis.maplibregl` nor the `maplibregl` boot option. A `switch` over
     * this union that was exhaustive before needs the new case.
     */
    "geoleaf:boot:failed": {
        reason:
            "config" | "profile" | "engine" | "webgl" | "map" | "module" | "timeout" | "internal";
        phase: "config" | "profile" | "before-boot" | "registry" | "map";
        /** English, meant for logs and support — not a user-facing string. */
        message: string;
        /**
         * The HTTP status the server answered with, when the failure is a refused request: the
         * configuration, or `profile.json`. Absent — never `undefined` — when no answer was
         * received, or when the failure is not a request's.
         */
        status?: number;
        module?: string;
        /** `true` only for `reason: "timeout"`: the boot may still complete. */
        provisional: boolean;
        timestamp: number;
    };
    /**
     * Resources the active profile DECLARES could not be obtained — an HTTP error, invalid
     * JSON, or a declared section absent from the profile bundle. A file the profile does not
     * declare is never reported. Emitted before `geoleaf:profile:loaded`; `fatal: true` means
     * `profile.json` itself failed, and `geoleaf:profile:loaded` does not follow.
     *
     * ⚠️ Cancelable, like `geoleaf:boot:failed`: `preventDefault()` suppresses the default
     * screen that names the failed resources, and the reveal then proceeds untouched.
     */
    "geoleaf:profile:failed": {
        profileId: string;
        fatal: boolean;
        failures: {
            /** `profile.json`, a `Files.*` key (`Files.uiFile`, `Files.modules.legend`) or a layer `configFile`. */
            resource: string;
            /** The requested URL, query string removed except the `t` cache token. */
            url: string;
            /** Whether the profile contract marks the resource as required. */
            required: boolean;
            message: string;
            /** The HTTP status the server answered with — absent when it never answered. */
            status?: number;
        }[];
    };
    /**
     * A module's `init()` threw during the boot, and the application goes on without it and
     * without the modules that depend on it (`skipped`). Emitted by `app/boot-failure.ts`. A
     * failure the interface cannot survive is not this event: it is `geoleaf:boot:failed` with
     * `reason: "module"`.
     *
     * ⚠️ Cancelable: `preventDefault()` suppresses the default signal — the screen that holds the
     * reveal and names the module, or the warning once the application is revealed.
     */
    "geoleaf:module:failed": {
        module: string;
        /** English, meant for logs and support — not a user-facing string. */
        message: string;
        /** The modules that did not run because they depend on it, in initialisation order. */
        skipped: string[];
        timestamp: number;
    };
    /** Emitted once when the legend control is first mounted on the map (S10 F2). */
    "geoleaf:legend:ready": { layerCount?: number };
    /**
     * Emitted after each attribute join of a layer — at its load, at a re-read from the
     * offline store, at an OGC refresh. Always emitted, whatever the outcome: a join that
     * lost territories says so here, and `GeoLeaf.Join.getReport(layerId)` keeps the last one.
     */
    "geoleaf:join:report": JoinReport;
    "geoleaf:basemap:change": { key: string; previousKey?: string | null };
    /**
     * Emitted once a theme is applied. `layerCount` counts the layers it shows: one that did not
     * load is left out. `failuresSaid` is `true` when the user has just been told which layers
     * did not load — a confirmation of one's own would contradict that message.
     */
    "geoleaf:theme:applied": {
        themeName?: string;
        layerCount?: number;
        failuresSaid?: boolean;
        /** The caller asked for no message. */
        quiet?: boolean;
    };
    /**
     * Emitted when the accent palette changes (capability `theme-palette`).
     * Distinct from `geoleaf:theme:applied` (MAP themes) and from
     * `geoleaf:ui-theme-changed` (light/dark) — the three axes are orthogonal.
     */
    "geoleaf:palette-changed": { palette: string };
    // User interaction
    "geoleaf:poi:click": GeoLeafPoiClickDetail;
    "geoleaf:poi:panel:open": GeoLeafPoiPanelOpenDetail;
    "geoleaf:poi:panel:close": GeoLeafPoiPanelCloseDetail;
    // ⚠️ `geoleaf:popup:action` lived HERE until 14/08/2026. It moved to
    // {@link GeoLeafRawEventMap} when its detail gained `button` / `setBusy` / `close`:
    // sanitisation would have delivered them as `{}` and `undefined` respectively.
    // SUBSCRIBERS see no difference (the `Events` facade accepts keys of both maps);
    // what changes is that emitting it through `dispatchGeoLeafEvent` is now type-illegal.
    "geoleaf:layer:toggle": GeoLeafLayerToggleDetail;
    "geoleaf:layer:added": GeoLeafLayerAddedDetail;
    /** A layer's store changed — see {@link GeoLeafLayerUpdatedDetail} for what does and does not fire it. */
    "geoleaf:layer:updated": GeoLeafLayerUpdatedDetail;
    "geoleaf:feature:click": GeoLeafFeatureClickDetail;
    "geoleaf:feature:hover": GeoLeafFeatureHoverDetail;
    "geoleaf:filter:apply": GeoLeafFilterApplyDetail;
    "geoleaf:filter:reset": GeoLeafFilterResetDetail;
    "geoleaf:map:move": GeoLeafMapMoveDetail;
    "geoleaf:map:zoom": GeoLeafMapZoomDetail;
    /**
     * A layer's visibility changed — **HISTORICAL form**.
     *
     * ⚠️ **`geoleaf:layer:toggle` is the CANONICAL event**, and it carries the same payload.
     * This one predates it, has internal subscribers (`permalink-sync.ts`, the `table`
     * plugin) and a declared downstream consumer — so it is typed for what it is, not
     * promoted. An integrator writing new code takes `geoleaf:layer:toggle`.
     *
     * 🛑 **The two buses do not carry the same thing, and that is measured, not assumed.**
     * `visibility-manager.ts` fires on the map on EVERY change, but re-dispatches on
     * `document` only when `source !== "zoom"` — a deliberate filter, to avoid flooding
     * subscribers during a zoom recalculation. A subscriber via `Events.on` (thus
     * `document`) will therefore **never** see `source: "zoom"`, where `map.on` does.
     *
     * The type still keeps the full union: it is exact on the map, and only too wide on
     * the document. The opposite — narrowing to three values — would become FALSE at the
     * first loosening of the filter, and silently so, an integrator's exhaustive `switch`
     * ceasing to cover a case it receives.
     */
    "geoleaf:geojson:visibility-changed": GeoLeafLayerToggleDetail;
    /**
     * A panel of the interface has just opened, by a click or by `GeoLeaf.UI.openPanel(tabId)`.
     */
    "geoleaf:panel:opened": GeoLeafPanelToggleDetail;
    /**
     * A panel of the interface has just closed.
     *
     * ⚠️ **Replacing a panel yields `closed` THEN `opened`**, in that order. Opening while nothing
     * was open yields only `opened`: there is no empty `closed`.
     */
    "geoleaf:panel:closed": GeoLeafPanelToggleDetail;
    /**
     * A filter pass has just run — because the filter was applied, or because a layer was
     * written under an active filter: see {@link GeoLeafFiltersAppliedDetail} for the two
     * reasons, and for the loop a listener must not close.
     */
    "geoleaf:filters:applied": GeoLeafFiltersAppliedDetail;
    // Service worker
    /**
     * A new service worker ACTIVATED: it now serves the pages of its scope.
     *
     * ⚠️ Not "an update is available" — see `geoleaf:sw:update-waiting` for that. This one
     * also fires at a first install, when the first worker takes the page.
     */
    "geoleaf:sw:updated": Record<string, never>;
    /**
     * A new version of the application is installed and WAITS: its service worker will not
     * take a page that is in use until `GeoLeaf.PWA.applyUpdate()` is called, or until every
     * tab it serves is closed.
     *
     * Emitted once per waiting worker — when its install completes, or when a page boots
     * onto one that was already waiting. Never at a first install. ⚠️ A listener set after
     * the boot may have missed it: read `GeoLeaf.PWA.isUpdateWaiting()` as well.
     *
     * Emitted once more for the same update when it was applied but the new worker took the
     * page too late — more than ten seconds after the gesture was passed on: the page is not
     * reloaded under its user, and the question is open again. `applyUpdate()` then reloads at
     * once. An interface that took the first gesture should ask anew rather than stay disabled.
     */
    "geoleaf:sw:update-waiting": Record<string, never>;
    // Storage — a cache made room for itself. TWO producers, see the type.
    // Typed here rather than left in the `event-map-coverage` baseline: an integrator can
    // neither discover nor check the payload of an untyped event, and this one becomes an
    // INTERFACE signal the day it triggers a toast. One fewer entry in the untyped
    // baseline (39 → 38).
    "geoleaf:cache:evicted": GeoLeafCacheEvictedDetail;
    // Storage — a drain pass finished. Typed at BIRTH rather than added to the untyped
    // baseline: the baseline only shrinks, and an event born inside it would have to be
    // paid for twice.
    // Storage — an edit reached the write queue. Typed at birth, same motive.
    "geoleaf:offline:outbox-queued": GeoLeafOutboxQueuedDetail;
    "geoleaf:offline:outbox-drained": GeoLeafOutboxDrainedDetail;
    // Storage — entries left quarantine, requeued or discarded. Typed at birth, same motive.
    "geoleaf:offline:quarantine-exited": GeoLeafQuarantineExitedDetail;
    // Storage — a conflict was settled by `lastWriteWins`, and what it crushed was kept
    // (v6 store). Typed at birth, same motive as the two above.
    "geoleaf:offline:write-conflict": GeoLeafOfflineWriteConflictDetail;
    // Storage — a page of a layer pull landed. Typed at birth, same motive: the untyped
    // baseline only shrinks, so an event born inside it would have to be paid for twice.
    "geoleaf:offline:pull-progress": GeoLeafOfflinePullProgressDetail;
    // ── Entered the domain after renaming — they were called `gl:` and `print:` ──────────
    //
    // 🛑 These three were not "untyped": they were **structurally invisible**.
    // `EVENT_LITERAL_RE` is anchored on `^geoleaf:`, so EM-01 could neither claim nor
    // count them — an off-prefix name appeared in no measure, neither as debt nor as a
    // gap. Renaming them brings them INTO the apparatus; that move is what types them,
    // not this table.
    //
    // ⚠️ `geoleaf:geolocation:statechange` is emitted on the **map container** with
    // `bubbles: true`, not through the bus — so it bubbles up to `document`. A plugin reads it
    // (`plugins/measure/src/tools/tool-gps.ts`): **it crosses the core → plugin boundary**,
    // so it is a public contract, whatever name it used to carry.
    "geoleaf:geolocation:statechange": GeoLeafGeolocationStateChangeDetail;
    // Print — bracket an off-screen render, and drive the modal's spinner.
    "geoleaf:print:render:start": Record<string, never>;
    "geoleaf:print:render:end": Record<string, never>;
    // ⚠️ NOT a synonym of `render:end`, and the distinction is the whole point: `render:end`
    // fires when the off-screen MapLibre goes idle, while the capture copy, the page
    // composition and the `toDataURL` are all still ahead — ~17 Mpx of synchronous work in
    // A3@300dpi. This one fires when `previewImg.src` actually carries an image. Whoever
    // waits for "the preview is ready" wants THIS one.
    "geoleaf:print:preview:ready": Record<string, never>;
    // Plugins
    "geoleaf:plugin:loaded": GeoLeafPluginLoadedDetail;
    "geoleaf:plugin:lazy-loaded": GeoLeafPluginLazyLoadedDetail;
    "geoleaf:plugin:failed": GeoLeafPluginFailedDetail;
    // Editor seam — the FIRST plugin-emitted events typed here, and the
    // precedent for the 39 that remain in `event-map-coverage`'s baseline. Seven of the
    // nine have no listener in this repo, which is exactly what put them on reserve:
    // an emitter without a listener is legitimate ONLY as public API, and an
    // untyped event is not public API — the integrator can neither discover it nor check
    // its payload. Typing them is what turns that defence from an intention into a fact.
    "geoleaf:editor:feature-created": GeoLeafEditorFeatureCreatedDetail;
    "geoleaf:editor:feature-saved": GeoLeafEditorFeatureSavedDetail;
    "geoleaf:editor:feature-deleted": GeoLeafEditorFeatureDeletedDetail;
    "geoleaf:editor:feature-conflict": GeoLeafEditorFeatureConflictDetail;
    "geoleaf:editor:feature-moved": GeoLeafEditorFeatureMovedDetail;
    "geoleaf:editor:vertex-added": GeoLeafEditorVertexChangedDetail;
    "geoleaf:editor:vertex-deleted": GeoLeafEditorVertexChangedDetail;
    "geoleaf:editor:feature-sync-queued": GeoLeafEditorSyncQueuedDetail;
    "geoleaf:editor:feature-sync-flushed": GeoLeafEditorSyncFlushedDetail;
    // Table seam — the first nine are the names that runtime composition kept invisible to
    // every gate; `rowActivated` was born typed. See the shape block above for what typing
    // them cost and what it uncovered.
    //
    // ⚠️ All ten are emitted on `document` AND on the MapLibre bus — do not subscribe twice.
    "geoleaf:table:opened": Record<string, never>;
    "geoleaf:table:closed": Record<string, never>;
    "geoleaf:table:layerChanged": GeoLeafTableLayerChangedDetail;
    "geoleaf:table:sortChanged": GeoLeafTableSortChangedDetail;
    "geoleaf:table:selectionChanged": GeoLeafTableSelectionDetail;
    "geoleaf:table:zoomToSelection": GeoLeafTableSelectionDetail;
    "geoleaf:table:highlightSelection": GeoLeafTableHighlightDetail;
    "geoleaf:table:exportSelection": GeoLeafTableExportSelectionDetail;
    "geoleaf:table:exportLayer": GeoLeafTableExportLayerDetail;
    /** Every displayed row was exported; with ticked rows, `geoleaf:table:exportSelection` instead. */
    "geoleaf:table:exportRows": GeoLeafTableExportLayerDetail;
    "geoleaf:table:rowActivated": GeoLeafTableRowActivatedDetail;
    // Connector seam — names that lived outside the `geoleaf:` prefix, thus outside
    // EM-01's measured field. See the shape block above: they are emitted as RAW
    // `CustomEvent`s, and two of them cannot do otherwise.
    "geoleaf:connector:token-refreshed": GeoLeafConnectorBaseUrlDetail;
    "geoleaf:connector:authenticated": GeoLeafConnectorBaseUrlDetail;
    /**
     * The session was ended deliberately — `Connector.logout()`.
     *
     * ⚠️ Its counterpart `:auth-error` says the session DIED; this one says it was
     * closed. A host that clears its own view on sign-out must be able to tell the two
     * apart: one calls for a login window, the other precisely does not.
     */
    "geoleaf:connector:signed-out": GeoLeafConnectorBaseUrlDetail;
    "geoleaf:connector:auth-error": GeoLeafConnectorAuthErrorDetail;
    /**
     * Another tab opened a session this one does not take — `auth.sharedSession: "notify"`
     * (connector 1.6.0), once per session. Reloading joins it.
     */
    "geoleaf:connector:session-available": GeoLeafConnectorBaseUrlDetail;
    /** A sign-in was refused or could not conclude — no session was opened. */
    "geoleaf:connector:login-failed": GeoLeafConnectorLoginFailedDetail;
    "geoleaf:connector:credential-button-clicked": GeoLeafConnectorCredentialClickDetail;
    /** ⚠️ **Cancelable** — `preventDefault()` prevents the navigation to `url`. */
    "geoleaf:connector:signup-requested": GeoLeafConnectorLinkRequestDetail;
    /** ⚠️ **Cancelable** — `preventDefault()` prevents the navigation to `url`. */
    "geoleaf:connector:forgot-password-requested": GeoLeafConnectorLinkRequestDetail;
    /** The guided tour began. Nothing is sent anywhere: the host listens, or nobody does. */
    "geoleaf:guided-tour:started": GeoLeafGuidedTourDetail;
    /** The guided tour shows a step. */
    "geoleaf:guided-tour:step": GeoLeafGuidedTourStepDetail;
    /** The guided tour is over, and what it changed is put back. */
    "geoleaf:guided-tour:ended": GeoLeafGuidedTourDetail;
    /**
     * The position-share emitter stopped on a refusal the profile names
     * (`modules.position-share.stopOnRefusal`) — the user turned sharing off on the server's
     * side, typically. No new attempt follows until someone starts it again.
     */
    "geoleaf:position-share:refused": GeoLeafPositionShareRefusedDetail;
    /** The server refused one channel of the `websocket` plugin. Nothing else stops. */
    "geoleaf:ws:channel-refused": GeoLeafWsChannelRefusedDetail;
    /** A message over `maxMessageBytes` was set aside by the `websocket` plugin, one event per channel. */
    "geoleaf:ws:message-dropped": GeoLeafWsMessageDroppedDetail;
    /**
     * The position-share emitter changed state — waiting, sending, hidden, stopped and why — or
     * a sample reached the server. Also readable at any time: `GeoLeaf.PositionShare.getStatus()`.
     */
    "geoleaf:position-share:status": GeoLeafPositionShareStatusDetail;
    /**
     * A spatial join ran — or was refused, or waits for a layer: its counts and where it ran.
     * Also readable at any time: `GeoLeaf.SpatialJoin.getReport(id)`.
     */
    "geoleaf:spatial-join:report": GeoLeafSpatialJoinReportDetail;
    /**
     * The timeline shows another date, or started or stopped playing. Also readable at any time:
     * `GeoLeaf.Timeline.getState()`.
     */
    "geoleaf:timeline:change": GeoLeafTimelineChangeDetail;
}

// ── Raw event map (DOM-carrying seams) ───────────────────────────────────────

/**
 * Map of the GeoLeaf DOM events that carry a **live `HTMLElement`** and are therefore
 * dispatched as raw `CustomEvent`s, never through `dispatchGeoLeafEvent`.
 *
 * ## Why a second map rather than three more keys in {@link GeoLeafEventMap}
 *
 * `dispatchGeoLeafEvent` sanitises through `JSON.parse(JSON.stringify(detail))`. Put
 * `geoleaf:toolbar:action` in the sanitised map and `dispatchGeoLeafEvent("geoleaf:toolbar:action",
 * { action, element })` becomes **type-legal and runtime-wrong**: `element` arrives at every
 * listener as `{}`. The type system would be actively inviting the bug that
 * `kernel/layer-manager/item-controls-seam.ts` already goes out of its way to warn about: it
 * describes itself as *mirroring the existing `geoleaf:toolbar:action` seam* for that reason.
 *
 * Splitting the map keeps both halves honest: listening is typed for everyone (the `Events`
 * facade accepts keys of both maps), and emission stays impossible to get wrong.
 *
 * ⚠ Adding a key here is a statement that **at least one field** of the payload cannot survive
 * `JSON.parse(JSON.stringify(…))`. If every field can, it belongs in {@link GeoLeafEventMap},
 * where it also gets a typed emitter.
 *
 * ⚠️ This sentence read "the payload **cannot** be JSON-cloned" until 14/08/2026, and
 * `geoleaf:popup:action` is the first key that makes the difference matter: five of its eight
 * fields are plain JSON, three are not (`button`, `setBusy`, `close`). The all-or-nothing wording
 * would have argued for splitting one event into two — a JSON half and a DOM half — which is
 * exactly the shape the CDC asked us not to build. **The criterion is the field, not the payload.**
 *
 * @see GeoLeafEventMap — the sanitised bus.
 */
export interface GeoLeafRawEventMap {
    /**
     * The plugin ↔ toolbar seam. Emitted by `kernel/ui/toolbar-dispatch-seam.ts`, when
     * the user runs a function of kind `"action"` from the menu.
     *
     * ⚠️ **This seam is one-way, and the direction matters.** Plugins and capabilities LISTEN;
     * they do not dispatch. The kernel-side helper `dispatchToolbarAction(action, element)` is
     * the entry point *for the kernel's own emitters* — it is deliberately NOT exported: absent
     * from `kernel/ui/index.ts`, from `kernel-exports.ts`, from the global namespace, and from
     * every published `exports` subpath. Reaching it from `capabilities/**` is refused by the
     * R.8 boundary (`eslint.config.mjs`), and widening the barrel to reach it would drag
     * `components.js` + `pill-search.js` + `theme.js` into the importer's bundle closure. That
     * trade was measured, then declined, and the decision is recorded as accepted debt in
     * the workshop's debt register — do not re-litigate it from this line.
     *
     * ⚠️ This comment called that helper "the canonical entry point" until 09/08/2026, with no
     * qualifier. The sentence was true for the kernel and false for every other reader of this
     * contract — who cannot reach it at all. A contract that names an entry point its audience
     * cannot call sends that audience looking for an export that was withheld on purpose.
     *
     * `element` is the button that was clicked — plugins read it to anchor a floating menu
     * (`editor`, `measure`, `geocoding` all do). Both fields are always set by the emitter, so
     * neither is optional here even though several listeners historically declared them so.
     */
    "geoleaf:toolbar:action": { action: string; element: HTMLElement };
    /**
     * The popup/side-panel action seam. Emitted by
     * `capabilities/feature-info/render/widget-dispatch.ts` when a user clicks a button
     * declared as `type: "action"` in `popup.fields[]`.
     *
     * **Moved here from {@link GeoLeafEventMap} on 14/08/2026**, when the detail gained
     * `button`, `setBusy()` and `close()` — the three members `GeoLeaf.Popup.registerActionHandler`
     * used to provide before ADR-07 removed it. Through the sanitising bus, `button` arrived as
     * `{}` and the two functions as `undefined`, silently: measured on the real path before the
     * move, not reasoned about.
     *
     * ⚠️ **Subscribers are unaffected** — the `Events` facade accepts keys of both maps. What the
     * move buys is that `dispatchGeoLeafEvent("geoleaf:popup:action", …)` no longer compiles.
     *
     * @see GeoLeafPopupActionDetail — the payload, and the confidentiality rule on `properties`.
     */
    "geoleaf:popup:action": GeoLeafPopupActionDetail;
    /**
     * The host ended the boot — it is not a failure. Three causes:
     * - the `beforeBoot` hook threw (typically an authentication gate): `reason` is whatever
     *   it threw;
     * - `GeoLeaf.Core.destroy()` removed the boot's map while the boot was still running (a
     *   component unmounted right after mounting): `reason` is `"destroyed"`;
     * - the application was unmounted while it was still starting — `unmount()` on the handle
     *   `GeoLeaf.mount()` returned, or a later `mount()` taking over: `reason` is
     *   `"unmounted"` (since 3.13.0).
     *
     * Emitted by `app/boot-core.ts` and `app/mount.ts`, which then hide the loading veil and draw
     * no failure screen: that interface belongs to the host.
     *
     * Lives HERE because `reason` may be whatever the hook threw — usually an `Error`, which
     * the sanitising bus would flatten to `{}`.
     */
    "geoleaf:boot:aborted": { reason: unknown };
}

/*
 * ⚠️ One other raw seam is **deliberately not** listed above: `geoleaf:layer-item:controls`
 * (`kernel/layer-manager/item-controls-seam.ts`). It is **core-internal** — its only subscriber is
 * the `labels` capability, where `toolbar:action` is a seam plugins read — and it is **already
 * typed at the emitter**, by the exported `LayerItemControlsDetail`. Copying it here would create
 * a second description to keep up by hand; pointing at the origin module would invert the layering
 * (`contracts/` imports only `contracts/`).
 */

// ── IEventBus interface ──────────────────────────────────────────────────────

/**
 * Formal typed interface for the GeoLeaf DOM event bus.
 *
 * The type parameter `TMap` maps event names to their detail payloads.
 * Defaults to `GeoLeafEventMap` for the built-in bus.
 */
export interface IEventBus<TMap = GeoLeafEventMap> {
    /**
     * Dispatches a typed custom event on `document`.
     * @param name - Event name (key of `TMap`).
     * @param detail - Typed payload matching the event's entry in `TMap`.
     */
    dispatch<K extends keyof TMap>(name: K, detail: TMap[K]): void;

    /**
     * Subscribes to a typed custom event.
     * @param event - Event name (key of `TMap`).
     * @param handler - Handler receiving a `CustomEvent` with the typed detail.
     * @returns Unsubscribe function.
     */
    on<K extends keyof TMap>(event: K, handler: (e: CustomEvent<TMap[K]>) => void): () => void;

    /**
     * Unsubscribes a previously registered handler.
     * @param event - Event name (key of `TMap`).
     * @param handler - The exact handler reference passed to `on()`.
     */
    off<K extends keyof TMap>(event: K, handler: (e: CustomEvent<TMap[K]>) => void): void;
}
