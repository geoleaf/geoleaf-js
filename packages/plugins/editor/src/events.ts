/*!
 * @geoleaf-plugins/editor — Terra Draw events bridge
 * © 2026 Mattieu Pottier — MIT License
 *
 * Pattern: `adapterCallbacks` is passed as the `callbacks` argument to
 * `createTerraDrawAdapter`. Terra Draw resolves these properties at event
 * fire time, not at registration time, so `initEventsBridge` can safely
 * update them after the adapter is created.
 * https://geoleaf.dev
 */
import type { Geometry } from "geojson";
import { getGeoLeaf, Log } from "@geoleaf/host-runtime";
// SINGLE, typed emission point — see `editor-events.ts` for the false green
// that made it necessary (three of nine emitters escaped typing).
import { dispatchEditorEvent } from "./editor-events.js";
import type { GeoJSONStoreGeometries } from "terra-draw";
import type {
    TerraDrawAdapterInstance,
    TerraDrawAdapterCallbacks,
} from "./drawing/terra-draw-adapter.js";
import type { ModalOpenOptions } from "./modal/editor-form-modal.js";
import { getEditorConfig } from "./config.js";
import { _notify, _getLabel } from "./internal.js";
import {
    getSelection,
    setSelection,
    clearSelection,
    type SelectionSnapshot,
} from "./selection/selection-state.js";
import { vertexCount, applyComputedFields } from "./drawing/geo-compute.js";
import { settleDrawnPoint } from "./drawing/drawn-point.js";
import {
    pushOperation,
    discardOperations,
    sealOperations,
    currentTerradrawId,
    type OperationType,
} from "./history/undo-stack.js";
import { beginDraft } from "./draft-state.js";
import { trackLocalDraft, type LocalDraft } from "./local-draft.js";
import { submitFeature, type SubmitContext, type SubmitOutcome } from "./persistence/submit.js";
import type { ConflictStrategy } from "./persistence/conflict-resolution.js";
import type {
    ConflictEventDetail,
    EditorFeature,
    EditorPersistenceAdapter,
} from "./persistence/adapter-interface.js";

/**
 * Persistence + host-reconciliation collaborators, injected by entry.ts at
 * `initEventsBridge`. Absent in unit harnesses that only exercise geometry
 * events — every persistence path guards on its presence.
 */
export interface EditorWiringContext {
    adapter: EditorPersistenceAdapter;
    strategy: ConflictStrategy;
    /** Hides the host original while its copy is edited. */
    hideHost: (layerId: string, featureId: string) => void;
    /** Restores a hidden host original (clears the filter). */
    showHost: (layerId: string) => void;
    /** Opens an entity of a layer for editing; `false` when it could not be. */
    editExisting?: (layerId: string, featureId: string) => Promise<boolean>;
    /** Commits a geometry to the host source feature. */
    commitHost: (layerId: string, featureId: string, geometry: unknown) => void;
    /** Puts a created feature into its host layer; `true` when the layer now holds it. */
    addHost?: SubmitContext["addHost"];
    /** Removes the host source feature. */
    removeHost: (layerId: string, featureId: string) => void;
    /** Repaints the host feature from the server state (server-wins). */
    reloadFeature: (serverData: unknown, layerId: string) => void;
}

// ---------------------------------------------------------------------------
// Terra Draw FinishActions vocabulary
// ---------------------------------------------------------------------------
//
// These are the `action` values carried by Terra Draw's "finish" event
// (terra-draw `FinishActions`, common.d.ts). They are NOT the "change" event's
// store-change type ("create" | "update" | "delete" | "styling", store.d.ts):
// that type carries no gesture information and fires once per coordinate update
// — i.e. repeatedly while dragging. Undo therefore keys off "finish", which
// emits exactly once per completed gesture, so one drag = one undo entry.

/** Genuine drawing completion (creation flow). */
const ACTION_DRAW = "draw";

/**
 * Maps a select-mode finish action to the undo {@link OperationType} it
 * produces. `draw` is intentionally absent — it is the creation flow, handled
 * separately. Exported so the anti-drift test can cross-check these keys against
 * terra-draw's `FinishActions` enum and fail if the two ever diverge again.
 */
export const EDIT_ACTION_OP: Readonly<Record<string, OperationType>> = {
    dragFeature: "move",
    dragCoordinate: "move",
    dragCoordinateResize: "move",
    edit: "move",
    insertMidpoint: "vertex-add",
    deleteCoordinate: "vertex-del",
};

// ---------------------------------------------------------------------------
// Callback bridge — passed to createTerraDrawAdapter as the callbacks object.
// Properties are looked up dynamically at call time, so initEventsBridge can
// update them after the adapter is instantiated.
// ---------------------------------------------------------------------------

/**
 * The live callback set the Terra Draw adapter invokes, mutated in place by
 * `initEventsBridge`.
 *
 * ⚠️ Deliberately a mutable singleton rather than a value passed at construction: the adapter
 * is created lazily, before the bridge has anything to wire, so the four members start as
 * no-ops and are replaced later. Reassigning this binding instead of mutating its members
 * would leave the adapter holding the original object.
 */
export const adapterCallbacks: TerraDrawAdapterCallbacks = {
    onFinish: () => {},
    onChange: () => {},
    onSelect: () => {},
    onDeselect: () => {},
};

/** Opens the attribute form, and returns how to force it closed (firing its cancel). */
type OpenForm = (options: ModalOpenOptions) => (() => void) | undefined;

// Persistence wiring + per-selection dirty flag (set when a host feature's
// geometry is edited; drives commit-vs-restore on deselect).
let _wiring: EditorWiringContext | null = null;
/** The form opener of the current bridge — what a resumed shape opens its form with. */
let _openForm: OpenForm | null = null;
let _editDirty = false;

// ---------------------------------------------------------------------------
// Initializer
// ---------------------------------------------------------------------------

/**
 * Wires Terra Draw adapter events to editor UI actions.
 * Must be called after `adapter.start()`.
 *
 * @param adapter  - The active TerraDrawAdapterInstance.
 * @param openForm - Opens the attribute form modal (injected from entry.ts to
 *                   avoid a circular import) and returns how to force it closed.
 * @param wiring   - Optional host hooks (layer resolution, persistence). When omitted the
 *                   bridge runs standalone: draws are handled, but nothing is written back
 *                   to a host layer.
 */
export function initEventsBridge(
    adapter: TerraDrawAdapterInstance,
    openForm: OpenForm,
    wiring?: EditorWiringContext
): void {
    _wiring = wiring ?? null;
    _openForm = openForm;
    adapterCallbacks.onFinish = (id, geometryType, action) =>
        _handleFinish(adapter, openForm, id, geometryType, action);
    // Undo is finish-driven (see EDIT_ACTION_OP): the "change" event carries no
    // gesture type and fires per coordinate update, so it is not consumed here.
    adapterCallbacks.onChange = () => {};
    adapterCallbacks.onSelect = (id) => _handleSelect(adapter, id);
    adapterCallbacks.onDeselect = (_id) => _handleDeselect(adapter);
}

/** Emits `geoleaf:editor:feature-conflict`. Wired as the adapter's onConflict. */
export function dispatchFeatureConflict(detail: ConflictEventDetail): void {
    dispatchEditorEvent("geoleaf:editor:feature-conflict", detail);
}

// ---------------------------------------------------------------------------
// Event handlers
// ---------------------------------------------------------------------------

/**
 * Terra Draw fires "finish" for BOTH a drawing completion (action "draw") and
 * every edit gesture in select mode (dragFeature / dragCoordinate /
 * dragCoordinateResize / insertMidpoint / deleteCoordinate). A genuine draw
 * completion opens the creation flow; every other action is a geometry edit
 * that is recorded on the undo stack.
 */
function _handleFinish(
    adapter: TerraDrawAdapterInstance,
    openForm: OpenForm,
    id: string,
    geometryType: string,
    action: string
): void {
    if (action === ACTION_DRAW) {
        const shape = { id, geometryType };
        if (geometryType === "Point") _settlePoint(adapter, openForm, shape);
        else _handleCreate(adapter, openForm, shape);
        return;
    }
    const opType = EDIT_ACTION_OP[action];
    if (opType) _handleEdit(adapter, opType);
}

/** A shape whose creation form is to open. */
interface DrawnShape {
    /** Its id in the drawing engine. */
    readonly id: string;
    readonly geometryType: string;
    /** The layer and the values of an entry found again after a reload. */
    readonly restore?: ModalOpenOptions["restore"];
}

/** Opens the form of a point just drawn, unless it is already on the map — `drawing/drawn-point.ts`. */
function _settlePoint(
    adapter: TerraDrawAdapterInstance,
    openForm: OpenForm,
    shape: DrawnShape
): void {
    settleDrawnPoint(adapter, shape.id, {
        create: () => _handleCreate(adapter, openForm, shape),
        discard: () => _discardDrawn(adapter, shape.id),
        editExisting: async (layerId, featureId) =>
            (await _wiring?.editExisting?.(layerId, featureId)) ?? false,
    });
}

function _handleCreate(
    adapter: TerraDrawAdapterInstance,
    openForm: OpenForm,
    { id, geometryType, restore }: DrawnShape
): void {
    const feature = adapter.getFeature(id);
    if (!feature || !feature.geometry) return;

    // Return cursor to normal immediately after the feature is closed.
    adapter.setMode(null);

    // Record the creation so it can be undone (geometry is already on the map).
    pushOperation({ type: "create", terradrawId: id, feature, ts: Date.now() });

    // The shape is a draft until its form saves or cancels. Begun BEFORE the host is told,
    // so a host that abandons it from its listener finds it — and the form then never opens.
    // Kept across a reload while its form is open: read by its CURRENT id and geometry, since
    // an undo and a redo while the form is open give the shape a new id.
    const forgetKept = trackLocalDraft(() => {
        const now = adapter.getFeature(currentTerradrawId(id));
        return now?.geometry
            ? {
                  kind: "shape",
                  geometryType,
                  geometry: now.geometry,
                  properties: { ...now.properties },
              }
            : null;
    });
    const draft = beginDraft(id, () => _discardDrawn(adapter, id), forgetKept);

    // Notify host-page listeners.
    // ⚠️ `id` is inserted CONDITIONALLY rather than passed as-is. The drawing
    // engine declares it `id?: string | number | undefined`; forwarding it
    // unchanged would force the contract to widen its own property, which
    // `check-exact-optional-debt` refuses — a key present with `undefined`
    // overwrites a default in a spread merge. It is also what the JSON
    // round-trip would do anyway: `JSON.stringify` drops the key.
    const { id: drawnId, ...drawnRest } = feature;
    dispatchEditorEvent("geoleaf:editor:feature-created", {
        feature: { ...drawnRest, ...(drawnId !== undefined && { id: drawnId }) },
        geometryType,
    });
    if (draft.ended) return;

    // Open the attribute form so the user can fill in properties.
    // The layer dropdown header in the modal lets the user pick the target layer.
    draft.opened(
        openForm({
            // Names the gesture: an empty title left the dialog without an accessible name.
            title: _getLabel("editor.modal.title.create"),
            schema: [], // schema resolved per target layer by the modal's getSchemaForLayer
            geometryType,
            initialValues: {},
            // The schema is resolved per target layer inside the modal, so the ids of
            // the `computed` fields are not knowable here — the modal calls back with
            // the resolved schema instead, on open and on every layer change.
            computeValues: (schema) => applyComputedFields(schema, feature.geometry),
            // An entry found again after a reload: its layer chosen, its values put back.
            ...(restore && { restore }),
            // Returns the persistence promise so the modal stays open (spinner) until
            // it settles: closes on success, stays open on error for a retry.
            onSave: (values, layerId) => {
                // Nothing to write without persistence: the form closes as a save, the shape
                // stays, and the draft ends with it.
                if (!_wiring) return draft.saving(Promise.resolve());
                return draft.saving(
                    submitFeature(buildSubmitContext(_wiring), {
                        feature: _toEditorFeature(feature, values),
                        layerId,
                        isUpdate: false,
                    }).then((outcome) => _settleCreated(adapter, id, outcome))
                );
            },
            // Removes the drawn geometry and its undo entries (`_discardDrawn`).
            onCancel: draft.abandon,
        })
    );
}

/**
 * Opens the creation form of a shape the drawing engine was just given back, with the layer and
 * the values of the entry it comes from. From there it is a draft like any other: Cancel removes
 * it, Save submits it.
 *
 * @param adapter - The drawing engine, started.
 * @param id - The shape's id in the drawing engine.
 * @param kept - The entry the shape comes from.
 * @returns `false` when no bridge is wired: nothing was opened.
 * @example
 * if (!resumeCreate(adapter, id, kept)) adapter.removeFeatures([id]);
 */
export function resumeCreate(
    adapter: TerraDrawAdapterInstance,
    id: string,
    kept: Pick<LocalDraft, "geometryType" | "layerId" | "values">
): boolean {
    if (!_openForm) return false;
    // A point found again was asked about before the reload: its form reopens at once.
    _handleCreate(adapter, _openForm, {
        id,
        geometryType: kept.geometryType,
        restore: { layerId: kept.layerId, values: kept.values },
    });
    return true;
}

/**
 * Closes the drawing side of a creation whose write has left.
 *
 * Submitted — so the `create` entry stops being offered: undoing it would have wiped the shape
 * off the screen and left the write where it was. And when the host layer now holds the
 * feature, the shape is HANDED OVER: the layer draws it, and it becomes a feature like any
 * other — selected through the layer, under its identity, so moving or deleting it reaches the
 * outbox or the server. Kept as a drawing, it was selectable with no identity at all: its moves
 * were never persisted, and deleting it left its creation queued, back at the next load.
 *
 * ⚠️ By its CURRENT id: a redo while the form was open gave the shape a new one.
 * ⚠️ Never throws: the write is done, and a failure here would reopen a form whose "retry"
 * would write the feature twice.
 */
function _settleCreated(
    adapter: TerraDrawAdapterInstance,
    drawnId: string,
    outcome: SubmitOutcome | null
): void {
    const id = currentTerradrawId(drawnId);
    sealOperations(id);
    if (!outcome?.hosted) return;
    try {
        // A selection still naming the shape would make the next delete remove an id the
        // drawing engine no longer holds — which it throws on.
        if (getSelection()?.terradrawId === id) clearSelection();
        if (adapter.getFeature(id)) adapter.removeFeatures([id]);
    } catch (err) {
        Log.warn("[GeoLeaf.Editor] The layer holds the new feature, but its drawing stayed:", err);
    }
}

/**
 * Removes an abandoned draft's shape and its history.
 *
 * The shape may already be gone — an undo reached the stack while the form was open — and
 * the drawing engine throws on an id it does not hold, so it is looked up first. It may also
 * have been redrawn under a new id (a redo), hence the current one.
 */
function _discardDrawn(adapter: TerraDrawAdapterInstance, drawnId: string): void {
    const id = currentTerradrawId(drawnId);
    if (adapter.getFeature(id)) adapter.removeFeatures([id]);
    discardOperations(id);
}

function _handleSelect(adapter: TerraDrawAdapterInstance, id: string): void {
    const feature = adapter.getFeature(id);
    if (!feature?.geometry) return;

    // A fresh selection starts clean — only later geometry edits mark it dirty.
    _editDirty = false;

    const geom = feature.geometry as unknown as Geometry;
    const existing = getSelection();

    if (existing) {
        // layer-picker already populated featureId/layerId — just sync terradrawId + geom snapshot.
        setSelection({ ...existing, terradrawId: id, originalGeom: geom });
    } else {
        // Native Terra Draw selection: feature was drawn this session (no host layer id).
        setSelection({ terradrawId: id, featureId: "", layerId: "", originalGeom: geom });
    }
}

/**
 * On deselect (Enter / click-away / mode switch), reconcile the host original:
 *  - dirty host feature → commit the geometry edit (update) + drop the copy;
 *  - clean host feature → restore the original + drop the copy;
 *  - session-drawn feature (no host id) → just clear the selection.
 * Always clears the selection and the dirty flag.
 */
function _handleDeselect(adapter: TerraDrawAdapterInstance): void {
    const snap = getSelection();
    if (snap && snap.featureId && _wiring) {
        const feature = adapter.getFeature(snap.terradrawId);
        if (_editDirty && feature?.geometry) {
            _commitEditedHost(adapter, snap, feature.geometry);
        } else {
            adapter.removeFeatures([snap.terradrawId]);
            _wiring.showHost(snap.layerId);
        }
    }
    clearSelection();
    _editDirty = false;
}

/**
 * Persists an edited host feature on deselect: PUT update → commit host geometry
 * + drop the Terra Draw copy. On hard failure, optimistically commits locally so
 * the edit stays visible (durable offline retry lands in S11); on conflict the
 * resolution flow repaints the host.
 */
function _commitEditedHost(
    adapter: TerraDrawAdapterInstance,
    snap: SelectionSnapshot,
    geom: Geometry
): void {
    if (!_wiring) return;
    const { terradrawId, featureId, layerId } = snap;
    const editorFeature: EditorFeature = {
        id: featureId,
        geometry: geom,
        properties: _hostProps(adapter, snap),
    };
    void submitFeature(buildSubmitContext(_wiring), {
        feature: editorFeature,
        layerId,
        isUpdate: true,
    })
        .then(() => {
            adapter.removeFeatures([terradrawId]);
            // The geometry gestures behind this update are now committed; keeping them
            // undoable would offer to move a shape back on screen only.
            sealOperations(terradrawId);
        })
        .catch(() => {
            // ⚠️ NOT sealed on failure, deliberately: nothing left, so the gestures are
            // still genuinely undoable and taking them away would lose real work.
            _wiring?.commitHost(layerId, featureId, geom);
            adapter.removeFeatures([terradrawId]);
        });
}

/**
 * Records a completed select-mode edit gesture on the undo stack and emits the
 * matching public event. Reads the post-gesture geometry from the store and the
 * pre-gesture geometry from the selection snapshot (advanced after each gesture
 * so chained edits stack correctly).
 */
function _handleEdit(adapter: TerraDrawAdapterInstance, opType: OperationType): void {
    const snap = getSelection();
    if (!snap) return;

    const feature = adapter.getFeature(snap.terradrawId);
    if (!feature?.geometry) return;

    const geom = feature.geometry as unknown as Geometry;

    // A vertex deletion that breaks the minimum-vertex invariant is rolled back
    // and not recorded (the coordinate is already gone from the store at finish).
    if (opType === "vertex-del" && _rollbackIfBelowMinVertices(adapter, snap, geom)) return;

    _pushGeomOp(opType, snap.terradrawId, snap.featureId, snap.layerId, snap.originalGeom, geom);
    _dispatchEditEvent(opType, snap, geom);

    // Mark the selection dirty so deselect commits the edit to the host source.
    if (snap.featureId) _editDirty = true;

    // Advance the snapshot so the next gesture compares against the latest geometry.
    setSelection({ ...snap, originalGeom: geom });
}

/**
 * Restores the snapshot geometry when a coordinate deletion would drop the
 * feature below its minimum vertex count. Returns true when a rollback happened
 * (so the caller skips recording an undo entry), false otherwise.
 */
function _rollbackIfBelowMinVertices(
    adapter: TerraDrawAdapterInstance,
    snap: SelectionSnapshot,
    geom: Geometry
): boolean {
    if (geom.type === "Point") return false;
    const cfg = getEditorConfig();
    const min =
        geom.type === "LineString"
            ? (cfg.minVerticesLineString ?? 2)
            : (cfg.minVerticesPolygon ?? 3);
    if (vertexCount(geom) >= min) return false;

    adapter.updateFeatureGeometry(
        snap.terradrawId,
        snap.originalGeom as unknown as Parameters<
            TerraDrawAdapterInstance["updateFeatureGeometry"]
        >[1]
    );
    _showMinVerticesWarning();
    return true;
}

/** Emits the public event matching a recorded edit operation. */
function _dispatchEditEvent(opType: OperationType, snap: SelectionSnapshot, geom: Geometry): void {
    const { featureId, layerId } = snap;
    if (opType === "vertex-add") {
        dispatchEditorEvent("geoleaf:editor:vertex-added", {
            featureId,
            layerId,
            vertexCount: vertexCount(geom),
            newGeom: geom,
        });
    } else if (opType === "vertex-del") {
        dispatchEditorEvent("geoleaf:editor:vertex-deleted", {
            featureId,
            layerId,
            vertexCount: vertexCount(geom),
            newGeom: geom,
        });
    } else {
        // "move" — whole-feature drag or single-vertex drag.
        dispatchEditorEvent("geoleaf:editor:feature-moved", {
            featureId,
            layerId,
            oldGeom: snap.originalGeom,
            newGeom: geom,
        });
    }
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Builds the persistence {@link SubmitContext} from the injected wiring. */
/**
 * Projects a wiring context onto the narrower {@link SubmitContext} the persistence
 * layer consumes.
 *
 * ⚠️ Exported for `add-form/placement-form.ts` — the placement path submits the very same
 * way as a Terra Draw create, but it must NOT read this module's `_wiring`: that field is
 * only set by {@link initEventsBridge}, which runs when the drawing engine is lazily
 * loaded on first tool use. A user who taps "add a POI" without ever arming a tool would
 * hit a null wiring and lose the entry in silence — a silent-loss class that already cost once.
 * The placement path therefore builds its wiring from `entry.ts`, which has it at boot.
 *
 * @param wiring - The live wiring context.
 * @returns the submit context bound to it.
 */
export function buildSubmitContext(wiring: EditorWiringContext): SubmitContext {
    return {
        adapter: wiring.adapter,
        strategy: wiring.strategy,
        commitHost: wiring.commitHost,
        ...(wiring.addHost && { addHost: wiring.addHost }),
        reloadFeature: wiring.reloadFeature,
        dispatchSaved: (detail) => dispatchEditorEvent("geoleaf:editor:feature-saved", detail),
    };
}

/** Maps a Terra Draw feature + form values to an {@link EditorFeature} (create). */
function _toEditorFeature(
    feature: { geometry: unknown; properties?: Record<string, unknown> },
    values: Record<string, unknown>
): EditorFeature {
    return { geometry: feature.geometry as Geometry, properties: values };
}

/**
 * Keys a host feature's copy carries that are not its attributes: the drawing engine's own
 * (`mode`, `selected`) and the pending badge the restore of queued edits bakes
 * (`_syncStatus`). Sent back with an edit, a layer declaring no property whitelist would push
 * them to the server as columns.
 */
const _NOT_ATTRIBUTES = ["mode", "selected", "_syncStatus"] as const;

/**
 * The attributes a host feature holds NOW on its layer, or `null` when the layer cannot say.
 *
 * Never throws: an unreadable layer falls back to the drawing engine's copy.
 */
function _layerProps(layerId: string, featureId: string): Record<string, unknown> | null {
    try {
        const held = getGeoLeaf()?.Layers?.getFeatureById?.(layerId, featureId) as
            { properties?: Record<string, unknown> | null } | null | undefined;
        return held?.properties ?? null;
    } catch (e) {
        Log.debug("[editor/events] Layer unreadable, attributes taken from the copy:", e);
        return null;
    }
}

/**
 * Reads a host feature's persisted attributes, without the keys that are not attributes.
 *
 * 🛑 FROM THE LAYER, AS IT IS WHEN THE EDIT IS VALIDATED. The drawing engine works on a copy
 * taken when the feature was selected, and a geometry edit changes no attribute — but the
 * entity can change under the selection: a photo delivered meanwhile rewrites the stored
 * entity and the layer's copy, not the engine's. Built from that copy, the update sent the
 * delivered photo's token back and lost its address. The engine's copy is the fallback, for a
 * layer that cannot be read.
 */
function _hostProps(
    adapter: TerraDrawAdapterInstance,
    snap: Pick<SelectionSnapshot, "terradrawId" | "featureId" | "layerId">
): Record<string, unknown> {
    const current =
        _layerProps(snap.layerId, snap.featureId) ??
        adapter.getFeature(snap.terradrawId)?.properties;
    const props = { ...(current ?? {}) } as Record<string, unknown>;
    for (const key of _NOT_ATTRIBUTES) delete props[key];
    return props;
}

/**
 * Records a geometry mutation on the undo stack. Called only after the
 * guard-rail check passes, so a vertex deletion rolled back for violating the
 * minimum-vertex invariant never produces an undo entry (no double rollback).
 */
function _pushGeomOp(
    type: OperationType,
    terradrawId: string,
    featureId: string,
    layerId: string,
    oldGeom: Geometry,
    newGeom: Geometry
): void {
    pushOperation({
        type,
        terradrawId,
        featureId,
        layerId,
        oldGeom: oldGeom as unknown as GeoJSONStoreGeometries,
        newGeom: newGeom as unknown as GeoJSONStoreGeometries,
        ts: Date.now(),
    });
}

function _showMinVerticesWarning(): void {
    _notify("warn", _getLabel("editor.error.minVertices"));
}
