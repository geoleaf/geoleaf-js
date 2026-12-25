/*!
 * @geoleaf-plugins/editor — Entry point
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import "./css/geoleaf-editor.css";
import { buildPublicApi, toggleEditorMenu, setDestroyHook } from "./public-api.js";
import { destroyEditor } from "./editor-api.js";
import { wireOncePerMap } from "./map-wiring.js";
import { registerEditorSlots } from "./toolbar-slots.js";
import { getEditorConfig } from "./config.js";
// UI plumbing belongs to `host-runtime`, capture to `field-renderer`.
import { getGeoLeaf, Log, onToolbarAction, confirmDialog } from "@geoleaf/host-runtime";
import type { EditorConfig, EditorMap } from "./types.js";
import {
    initEditorMenu,
    updateUndoRedoState,
    getEditorActiveTool,
    setEditorActiveTool,
    deactivateActiveTool,
} from "./sub-menu/floating-menu.js";
import { openQueueDetail, prepareQueueDetail } from "./sub-menu/queue-window.js";
import { startQueueBadge, stopQueueBadge } from "./sub-menu/queue-badge.js";
import { createEditorFormModal } from "./modal/editor-form-modal.js";
import {
    destroyLocalDraft,
    hasLocalDraft,
    initLocalDraft,
    loadLocalDraftEngine,
    registerLocalDraftForget,
} from "./local-draft.js";
import type { ModalOpenOptions } from "./modal/editor-form-modal.js";
import { createLayerDropdown } from "./modal/layer-dropdown.js";
import { attributesToFormSchema } from "./modal/attributes-to-form.js";
import { dispatchEditorEvent } from "./editor-events.js";
import { createTerraDrawAdapter } from "./drawing/terra-draw-adapter.js";
import { loadOnce } from "./drawing/load-once.js";
import { whenMapLoaded } from "./drawing/when-map-loaded.js";
import type { TerraDrawAdapterInstance } from "./drawing/terra-draw-adapter.js";
import { adapterCallbacks, initEventsBridge, dispatchFeatureConflict } from "./events.js";
import type { EditorWiringContext } from "./events.js";
import {
    initLayerPicker,
    destroyLayerPicker,
    selectHostFeature,
} from "./selection/layer-picker.js";
import {
    getSelection,
    clearSelection,
    isHostFeatureWithoutIdentity,
} from "./selection/selection-state.js";
import { createPersistenceAdapter } from "./persistence/adapter-factory.js";
import { registerSyncHandler, registerBeforeDrainStep } from "./persistence/sync-handler.js";
import {
    initImageUpload,
    destroyImageUpload,
    retryPendingImages,
} from "./persistence/image-store.js";
import { destroyOptionLists, initOptionLists } from "./persistence/option-lists.js";
import { sessionFeatureCount, resetSessionTracking } from "./persistence/session-export.js";
import { initAddForm, destroyAddForm, startPoiCapture } from "./add-form/placement-form.js";
import type { EditorPersistenceAdapter } from "./persistence/adapter-interface.js";
import { DEFAULT_CONFLICT_STRATEGY } from "./persistence/conflict-strategies.js";
import {
    hideHostFeature,
    showHostFeature,
    commitHostGeometry,
    addHostFeature,
    reloadHostFeature,
    removeHostFeature,
    resetHostReconcile,
    type HostReconcileDeps,
} from "./selection/host-reconcile.js";
import {
    initUndoStack,
    sealOperations,
    pushOperation,
    undo,
    redo,
    canUndo,
    canRedo,
    clearHistory,
    topUndoType,
    topRedoType,
} from "./history/undo-stack.js";
import { attachShortcuts, detachShortcuts } from "./history/shortcuts.js";
import { attachSelectionKeys, detachSelectionKeys } from "./selection/selection-keys.js";
import {
    _getNativeMap,
    _getBaseLayers,
    _setExclusiveMode,
    _getMapFacade,
    _notify,
    _getLabel,
    activatedByKey,
} from "./internal.js";
import langFr from "./lang/lang-fr.js";
import langEn from "./lang/lang-en.js";
import langEs from "./lang/lang-es.js";
import langPt from "./lang/lang-pt.js";
import langIt from "./lang/lang-it.js";
import langDe from "./lang/lang-de.js";
import { registerBuiltinComponents, type FieldConfig } from "@geoleaf/field-renderer";
export type { EditorApi } from "./public-api.js";

// Replaced at build time by rollup/replace — must be a plain string literal.
const _VERSION = "__GEOLEAF_VERSION__";

/**
 * Returns the capture form of a profile layer, projected from `attributes.fields[]`.
 *
 * ⚠️ It used to read `formSchema`. That key was a SECOND list of fields, parallel to
 * `attributes.fields[]` and reconciled with it by nothing — the projection lives in
 * {@link attributesToFormSchema}, this stays a lookup.
 */
function _getSchemaForLayer(layerId: string): FieldConfig[] {
    const profile = getGeoLeaf()?.Config?.getActiveProfile?.() as Record<string, unknown> | null;
    const layers = (profile?.layers ?? []) as Record<string, unknown>[];
    const layer = layers.find((l) => l["id"] === layerId);
    return attributesToFormSchema(layer?.["attributes"]);
}

/**
 * Builds the form-modal options. Shared by both creation sites (lazy open +
 * boot) so they cannot drift — notably `getSchemaForLayer`, without which the
 * modal renders an empty form.
 */
function _buildModalOpts(cfg: EditorConfig) {
    return {
        ...(cfg.modal?.desktopBreakpointPx !== undefined && {
            desktopBreakpointPx: cfg.modal.desktopBreakpointPx,
        }),
        ...(cfg.modal?.maxWidthPx !== undefined && { maxWidthPx: cfg.modal.maxWidthPx }),
        ...(cfg.confirmCancelOnDirty !== undefined && {
            confirmCancelOnDirty: cfg.confirmCancelOnDirty,
        }),
        createHeaderSlot: (geomType: string | undefined) => createLayerDropdown(cfg, geomType),
        getSchemaForLayer: _getSchemaForLayer,
    };
}

// Lazy instances — created on geoleaf:ready to avoid impacting TTI.
let _formModal: ReturnType<typeof createEditorFormModal> | null = null;
let _adapter: TerraDrawAdapterInstance | null = null;
// Terra Draw is a lazy chunk, fetched on the first tool use: concurrent first clicks share one
// attempt; a failed one (chunk unreachable, no map yet) is not kept, so the next use loads again.
// Whether the browser really fetches the chunk again is not ours to decide: drawing/load-once.ts.
const _adapterLoader = loadOnce(() => _loadAdapter());
let _persistence: EditorPersistenceAdapter | null = null;
// Per-init context promoted to module scope so the extracted lifecycle helpers
// below can read it at call time (closure on the variable, never a frozen value).
let _cfg: EditorConfig | null = null;
let _reconcileDeps: HostReconcileDeps | null = null;

/**
 * Builds the persistence + host-reconciliation wiring handed to the events
 * bridge. Reconcile callbacks no-op when the map facade is unavailable.
 */
function _buildWiring(
    cfg: EditorConfig,
    adapter: EditorPersistenceAdapter,
    deps: HostReconcileDeps | null
): EditorWiringContext {
    return {
        adapter,
        strategy: cfg.persistence?.conflictResolution ?? DEFAULT_CONFLICT_STRATEGY,
        hideHost: (layerId, featureId) => {
            if (deps) hideHostFeature(deps, layerId, featureId);
        },
        showHost: (layerId) => {
            if (deps) showHostFeature(deps, layerId);
        },
        commitHost: (layerId, featureId, geometry) => {
            if (deps) commitHostGeometry(deps, layerId, featureId, geometry);
        },
        // The store alone: a creation hides no original, so it needs no map facade.
        addHost: addHostFeature,
        removeHost: (layerId, featureId) => {
            if (deps) removeHostFeature(deps, layerId, featureId);
        },
        reloadFeature: (serverData, layerId) => {
            if (deps) reloadHostFeature(deps, layerId, serverData);
        },
    };
}

/**
 * Offers the entry a reload interrupted, when one is kept for this profile.
 *
 * @returns `true` when nothing holds back an entry the user asked for; `false` when the kept one is
 *   resumed, or still waits for its answer.
 */
function _offerKeptEntry(): Promise<boolean> {
    return loadLocalDraftEngine()
        .then((engine) =>
            engine.offerLocalDraft({
                isFormOpen: () => _formModal?.isOpen() === true,
                ensureAdapter: _ensureAdapter,
                getSchema: _getSchemaForLayer,
            })
        )
        .then((outcome) => outcome === "none")
        .catch(() => true);
}

/** Opens the attribute form; returns its forced close, which fires the form's cancel. */
export function _openEditorForm(options: ModalOpenOptions): () => void {
    const modal = (_formModal ??= createEditorFormModal(_buildModalOpts(getEditorConfig())));
    modal.open(options);
    return () => modal.close(true);
}

// ── Editor lifecycle ────────────────────────────────────────────────────────
// Extracted from _initOnMapReady. ALL of these are module-level `function`
// declarations (hoisted across the whole module), never `const … = () =>`, so
// the synchronous lazy-load path (which calls startEditor() before some of them
// appear lexically) can reference them without hitting the temporal dead zone.
// They read module-level state (_adapter/_persistence/_cfg/_reconcileDeps/…) at
// call time rather than capturing a snapshot.

// Pushes button-state + dynamic tooltips to the floating menu.
function _refreshHistoryUI(): void {
    updateUndoRedoState(canUndo(), canRedo(), topUndoType(), topRedoType());
}

function _doDelete(): void {
    const snap = getSelection();
    if (!snap || !_adapter) return;
    const { terradrawId, featureId, layerId } = snap;
    // Capture the feature snapshot before removal so undo can re-add it.
    const feature = _adapter.getFeature(terradrawId);
    // 🛑 THE SELECTION IS RELEASED BEFORE THE SHAPE IS REMOVED — the order is the fix. Removing
    // a selected shape makes the drawing engine deselect it FIRST, synchronously, and the
    // deselect handler reconciles the host as for an abandoned edit: it removed this very copy
    // and showed the original back, then the engine threw on the id it no longer held — nothing
    // was deleted, without a word. After a move it committed the move instead, and the deleted
    // feature was written as updated and announced as saved. Released here, the deselect finds
    // no selection and does nothing; the original stays hidden until the deletion is answered.
    clearSelection();
    // The engine throws on an id it does not hold.
    if (feature) {
        _adapter.removeFeatures([terradrawId]);
        pushOperation({
            type: "delete",
            terradrawId,
            featureId,
            layerId,
            feature,
            ts: Date.now(),
        });
    }
    // Persist the deletion for an existing host feature; on success remove the
    // host original, on failure restore it (undo can re-add).
    if (featureId && layerId && _persistence) {
        _persistence
            .delete(featureId, layerId)
            .then(() => {
                if (_reconcileDeps) removeHostFeature(_reconcileDeps, layerId, featureId);
                // 🛑 The deletion has LEFT — server or outbox. Undo could only put the shape
                // back on screen, while the tooltip read "Annuler : suppression". The entry
                // is therefore withdrawn rather than left offering what it cannot do.
                sealOperations(terradrawId);
                _notify("success", _getLabel("editor.toast.deleted"));
            })
            .catch(() => {
                // ⚠️ NOT sealed: nothing left, the host is put back, so re-adding the shape
                // through undo is still an honest offer.
                _notify("error", _getLabel("editor.error.server"));
                if (_reconcileDeps) showHostFeature(_reconcileDeps, layerId);
            });
    }
    dispatchEditorEvent("geoleaf:editor:feature-deleted", { featureId, layerId });
}

function _onDelete(): void {
    const snap = getSelection();
    if (!snap) return;
    // An entity of a layer, without identity: nothing can address it, so the deletion would
    // remove the editing copy alone and leave the entity drawn. Said, instead of confirmed
    // and then dropped in silence.
    if (isHostFeatureWithoutIdentity(snap)) {
        _notify("error", _getLabel("editor.error.noFeatureId"));
        return;
    }
    if (_cfg?.confirmDelete === false) {
        _doDelete();
        return;
    }
    // The shared lib's `confirmDialog` replaces a 97-line local reimplementation
    // with identical DOM and classes. ⚠️ The contract changes shape: a
    // single-use promise instead of an `open/close/destroy` handle. There is
    // thus no instance left to destroy at teardown — the modal does not outlive
    // its answer.
    void confirmDialog({
        title: _getLabel("editor.modal.delete.title"),
        message: _getLabel("editor.modal.delete.body"),
        confirmLabel: _getLabel("editor.modal.btn.deleteConfirm"),
        cancelLabel: _getLabel("editor.modal.btn.cancel"),
    }).then((ok) => {
        if (ok) _doDelete();
    });
}

// Delete deletes the selection (with its confirmation); Enter leaves the select tool. The
// keys pressed in a text field or a modal dialog are left alone, and Enter on a button or a
// link is the element's — see `selection/selection-keys.ts`.
function _registerKeyHandlers(): void {
    attachSelectionKeys({
        onDelete: _onDelete,
        isSelecting: () => getEditorActiveTool() === "select",
        // Disarm select → onToolSelect(null) → setMode(null) + restore popups.
        leaveSelecting: deactivateActiveTool,
    });
}

function _initMenu(): void {
    initEditorMenu(_cfg!, {
        onToolSelect: (tool, keyboardOpener) => {
            void _keyboardTools?.then((k) => k.stopKeyboardTools());
            // Suppress core layer popups/tooltips while any editor tool is armed;
            // restore them when no tool is active (tool === null on toggle-off/close).
            _setExclusiveMode(tool != null);
            // First activation lazy-loads Terra Draw (separate chunk); subsequent
            // calls resolve instantly. Arm the mode once the adapter is ready — or, from the
            // keyboard, run the tool through the core's pointer (`keyboard-tools.ts`).
            void _ensureAdapter()
                .then(async (adapter) => {
                    if (adapter && tool && keyboardOpener) {
                        const k = await _loadKeyboardTools();
                        if (k.runKeyboardTool(adapter, tool, keyboardOpener, _keyboardDeps)) return;
                    }
                    adapter?.setMode(tool ?? null);
                })
                .catch(_onEngineUnavailable);
        },
        onUndo: undo,
        onRedo: redo,
        onDelete: _onDelete,
        onPendingBadgeClick: openQueueDetail,
    });
}

/** The keyboard runs: a chunk of their own, loaded on the first tool a key activates. */
let _keyboardTools: Promise<typeof import("./keyboard-tools.js")> | null = null;

/** Loads that chunk once; a failed load is forgotten, so the next key tries again. */
function _loadKeyboardTools(): Promise<typeof import("./keyboard-tools.js")> {
    return (_keyboardTools ??= import("./keyboard-tools.js").catch((err: unknown) => {
        _keyboardTools = null;
        throw err;
    }));
}

/** What a keyboard run asks of the entry point. */
const _keyboardDeps = {
    editExisting: (layerId: string, featureId: string) => _editExistingFeature(layerId, featureId),
    giveBack: (): void => {
        setEditorActiveTool(null);
        _setExclusiveMode(false);
    },
    leaveSelect: (): void => void deactivateActiveTool(),
};

// Lazily loads Terra Draw + creates and starts the adapter on first tool use. Declared as a
// `function` statement (not a const arrow) so the menu's onToolSelect closure can reference it
// regardless of textual position (TDZ guard — see the lifecycle note above). Shared through
// `_adapterLoader`: concurrent first-tool clicks load the engine once; a failure is not kept.
function _ensureAdapter(): Promise<TerraDrawAdapterInstance | null> {
    prepareQueueDetail(); // A capture may follow, and the network may go.
    return _adapterLoader.get();
}

/** The engine's chunk could not be loaded: say so, and disarm the tool nothing would drive. */
function _onEngineUnavailable(err: unknown): void {
    console.warn("[editor] Drawing engine could not be loaded; the page may need a reload.", err);
    setEditorActiveTool(null);
    _setExclusiveMode(false);
}

/**
 * Opens an existing host feature for editing — what "modify the existing one" does.
 *
 * Arms the select tool (loading Terra Draw on first use) and hands the feature to the
 * picker. ⚠️ The tool must be armed BOTH in the menu and on the adapter: the first syncs the
 * button, the second is what makes Terra Draw's selection interactive. Setting only one
 * leaves the feature loaded but not draggable, which reads as "nothing happened".
 *
 * @param layerId   - Profile layer the feature belongs to.
 * @param featureId - Host identity of the feature.
 * @returns whether the feature was really opened.
 */
async function _editExistingFeature(layerId: string, featureId: string): Promise<boolean> {
    const adapter = await _ensureAdapter().catch((err: unknown) => {
        _onEngineUnavailable(err);
        return null;
    });
    if (!adapter) return false;
    setEditorActiveTool("select");
    _setExclusiveMode(true);
    adapter.setMode("select");
    return selectHostFeature(layerId, featureId);
}

async function _loadAdapter(): Promise<TerraDrawAdapterInstance | null> {
    const map = _getNativeMap();
    if (!map || !_cfg) return null;
    const adapter = await createTerraDrawAdapter(map, _cfg, adapterCallbacks);
    _adapter = adapter;
    await _startAdapter(adapter, map, _buildWiring(_cfg, _persistence!, _reconcileDeps));
    return adapter;
}

// Activates the adapter once the map is loaded. Terra Draw is only loaded on first tool
// activation — long after geoleaf:app:ready — but tiles can still be in flight then (a panel
// that resized the map, a pan): the wait covers them, failed tiles included.
async function _startAdapter(
    adapter: TerraDrawAdapterInstance,
    map: EditorMap,
    wiring: EditorWiringContext
): Promise<void> {
    if (typeof map.loaded === "function") await whenMapLoaded(map);
    adapter.start();
    initEventsBridge(adapter, _openEditorForm, wiring);
    initLayerPicker(adapter, map, {
        onHostFeatureSelected: (layerId, featureId) => wiring.hideHost(layerId, featureId),
    });
    // Undo/redo: custom stack drives the UI; shortcuts dispatch to it.
    initUndoStack(adapter, _cfg!, _refreshHistoryUI);
    attachShortcuts({ onUndo: undo, onRedo: redo });
    // Defensive: if the raster basemap source was lost in the boot race
    // (deferred setBaseLayer vs Terra Draw layers), re-apply it now that the
    // style is stable.
    try {
        _getBaseLayers()?.refreshBasemap?.();
    } catch {
        /* older core */
    }
}

function _initTerraDraw(): void {
    const map = _getNativeMap();
    const facade = _getMapFacade();
    _reconcileDeps = facade && map ? { facade } : null;
    if (!map) return;
    _persistence = createPersistenceAdapter(_cfg!, {
        onConflict: dispatchFeatureConflict,
    });
    // Built eagerly, before the user touches a drawing tool; the drawing engine itself is
    // loaded lazily on first tool activation (_ensureAdapter). The CORE drains the outbox.
    // 🛑 THE IMAGE RETRY MUST RUN BEFORE THE DRAIN — and it is now the CORE that holds
    // that order, for every caller and not just this plugin's own wrapper. Full motive on
    // `registerBeforeDrainStep`.
    initImageUpload(() => _formModal?.isOpen() === true);
    initOptionLists();
    registerBeforeDrainStep(retryPendingImages);
    // 🛑 NO `initSyncReplay` ANY MORE — the core arms the drain. This plugin's `online`
    // listener was the repo's ONLY automatic trigger, so an application without the editor
    // never emptied its queue, and this plugin being lazily loaded, a session reopened with
    // captures owed drained only once the editor came back. See
    // `capabilities/offline/write/outbox-drain-triggers.ts`.
    // The `Sync` seam handler, which `offline-ui`'s replay button reads under
    // the `"poi"` identifier. ⚠️ Made UNCONDITIONAL: it used to yield to
    // `addpoi`, and the takeover lived in the bridge, which left with it. Full
    // motive on `registerSyncHandler`.
    registerSyncHandler();
    // The "add a POI" flow. ⚠️ Wiring goes through a PROVIDER, never a value: it
    // rebuilds at call time from `_cfg` / `_persistence` / `_reconcileDeps`, the
    // last two just set above. A snapshot taken here would freeze the state of a
    // boot where the map is not there yet.
    initAddForm({
        openForm: _openEditorForm,
        getWiring: () =>
            _cfg && _persistence ? _buildWiring(_cfg, _persistence, _reconcileDeps) : null,
        editExisting: _editExistingFeature,
    });
}

function _registerDestroyHook(): void {
    setDestroyHook(() => {
        try {
            // FIRST: an open form's cancel removes its shape through the drawing engine.
            _formModal?.destroy();
            stopQueueBadge();
            // Restore core popups/tooltips if the editor is destroyed while a tool is armed.
            _setExclusiveMode(false);
            detachShortcuts();
            detachSelectionKeys();
            registerBeforeDrainStep(null);
            destroyImageUpload();
            destroyOptionLists();
            destroyAddForm();
            destroyLocalDraft();
            void _keyboardTools?.then((k) => k.stopKeyboardTools());
            resetSessionTracking();
            clearHistory();
            destroyLayerPicker();
            resetHostReconcile();
            _adapter?.destroy();
        } finally {
            // Released whatever a step above met — a host may have destroyed the map first. A
            // teardown that stopped before forgetting the engine `_adapterLoader` caches handed
            // the NEXT wiring the engine of the map that went away.
            _adapter = null;
            _adapterLoader.reset();
            _formModal = null;
            _persistence = null;
            _reconcileDeps = null;
            _cfg = null;
        }
    });
}

// 0 — Register all field-renderer components.
//
// One call, not 23. The registry is a module singleton, so hand-rolled
// per-plugin lists made the available field types depend on WHICH PLUGINS were loaded:
// this plugin listed all 23, plugin-addpoi listed 10, and an addpoi form silently fell
// back to `text` for the other 13 unless the editor happened to be loaded too.
registerBuiltinComponents();

// This plugin's part of "forget this device": the entries kept across a reload.
registerLocalDraftForget();

// 1 — Register i18n dictionaries FIRST so labels resolve during boot (pill button).
getGeoLeaf()?.I18n?.registerDict?.("editor", {
    fr: langFr,
    en: langEn,
    es: langEs,
    pt: langPt,
    it: langIt,
    de: langDe,
});

// 2 — Mount GeoLeaf.Editor namespace (only when the core is present).
const _gl = getGeoLeaf();
if (_gl) {
    _gl.Editor = buildPublicApi();
}

// 3 — Register in the plugin registry.
getGeoLeaf()?.plugins?.register?.("editor", {
    version: _VERSION,
    requires: [],
    optional: ["offline-ui"],
    label: "Éditeur géométrique",
    healthCheck: () => typeof getGeoLeaf()?.Editor === "object",
});

// 4 & 5 — Register the module, the slots + wire event listeners (skipped if enabled === false).
// The three SLOTS below are declared only on the EAGER path — before `boot()`, where these calls
// are the ONLY declaration (an integrator has no `init.js`). After `init()` the toolbar is already
// built: they would be stored, not drawn before the next mount, and each would log a warning whose
// intended reader has already done what it recommends elsewhere. `!== true` so a host without
// `isInitialized` still gets its slots.
if (getEditorConfig().enabled !== false) {
    // ── The SLOT DECLARATIONS only — guarded since 21/08/2026 (eager path is their only
    // reader: after init() the toolbar is built and a stored slot is never drawn). `!== true`
    // so a host without `isInitialized` still gets its slots.
    // ⚠️ Scope fixed on 25/08/2026: this guard once wrapped the WHOLE block below — listeners
    // and map-ready wiring included — so on the LAZY path (isInitialized === true) the plugin
    // mounted its API and never wired its UI: no root, no handler, no error. The guard must
    // cover the registers alone; everything after it runs on BOTH paths.
    //
    // ── The `editor` module carries the TEARDOWN, on BOTH paths (1.5.7). `GeoLeaf.mount()`
    // unmounts the application by destroying the core's module registry: this `destroy()` is
    // how that reaches the editor, and it is the teardown `GeoLeaf.Editor.destroy()` runs. It
    // was a no-op, and the lazy path registered nothing. The slot is joined on the eager path
    // only (`registerPluginModule`, `@geoleaf/host-runtime`).
    registerEditorSlots();

    if (typeof document !== "undefined") {
        onToolbarAction(["editor", "poi-add", "editor-export-session"], (detail) => {
            if (detail.action === "editor") {
                toggleEditorMenu(detail.element);
                // Entering the editor: an entry a reload interrupted is offered back.
                if (hasLocalDraft()) void _offerKeptEntry();
            }
            if (detail.action === "poi-add") {
                // ⚠️ The button's visual state is handed to the flow:
                // `startPoiCapture` only releases it when capture ends WITHOUT
                // opening the form. The core did the same with `aria-disabled`,
                // but from the kernel.
                const el = detail.element;
                // From the keyboard, the position is asked of the core's pointer: the toolbar
                // says nothing of the gesture, but a button activated by a key shows its focus.
                const capture = (): void => {
                    el?.classList.add("gl-map-toolbar__btn--active");
                    startPoiCapture(
                        null,
                        () => el?.classList.remove("gl-map-toolbar__btn--active"),
                        el && activatedByKey(el) ? el : undefined
                    );
                };
                // An entry a reload interrupted is offered first; declined or discarded, the
                // capture asked for starts. Left unanswered, or the offer still up, nothing does.
                if (hasLocalDraft()) {
                    void _offerKeptEntry().then((free) => {
                        if (free) capture();
                    });
                } else capture();
            }
            if (detail.action === "editor-export-session") {
                // ⚠️ The "no entity" message goes through i18n. The source
                // hard-coded it, in French, in a plugin published in six
                // languages.
                if (sessionFeatureCount() === 0) {
                    _notify("info", _getLabel("editor.export.empty"));
                    return;
                }
                // The file's making is fetched on demand: a gesture of the end of a session.
                void import("./persistence/session-export-file.js")
                    .then((m) => m.exportSessionFeatures())
                    .then((n) => {
                        _notify(
                            "success",
                            _getLabel(
                                n === 1 ? "editor.export.done_one" : "editor.export.done"
                            ).replace("{count}", String(n))
                        );
                    })
                    .catch((err: unknown) => {
                        Log.warn("[GeoLeaf.Editor] the session export failed:", err);
                    });
            }
        });

        // The drawing engine is not started here — it loads on first tool use
        // (_ensureAdapter) — so the eager/lazy boot timing does not matter for
        // Terra Draw; only the menu / persistence / queue wiring is set up.
        function _wire(): void {
            _cfg = getEditorConfig();
            _formModal = createEditorFormModal(_buildModalOpts(_cfg));
            initLocalDraft({
                loadEngine: () => import("./local-draft-engine.js"),
                readForm: () => _formModal?.getState() ?? null,
                getSchema: _getSchemaForLayer,
            });
            _initTerraDraw();
            _registerKeyHandlers();
            _initMenu();
            startQueueBadge();
            _registerDestroyHook();
        }

        // 🛑 WIRED ONCE PER MAP, and the listener stays for the life of the page (1.5.7): an
        // application mounted again boots on a second map. It was `{ once: true }` — see
        // `map-wiring.ts` for the two defects that carried, and what tells the cases apart.
        const _initOnMapReady = wireOncePerMap({
            getMap: _getNativeMap,
            wire: _wire,
            unwire: destroyEditor,
        });

        // Normal boot path: listen for map:ready (eager — app:ready not yet fired).
        document.addEventListener("geoleaf:map:ready", _initOnMapReady);
        // Lazy-load fallback: if loaded after geoleaf:map:ready has already fired,
        // _getNativeMap() is non-null — set up the editor wiring immediately.
        if (_getNativeMap()) {
            _initOnMapReady();
        }
    }
}
