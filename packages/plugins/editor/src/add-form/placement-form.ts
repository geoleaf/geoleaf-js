/*!
 * @geoleaf-plugins/editor — The form of a point given by its position
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The capture-to-form path behind `GeoLeaf.Editor.AddForm`, and the form
 * opened at the user's own position when the profile asks for it.
 *
 * A point drawn on the map takes the other path: `events.ts` opens its form. This one is for a
 * position that no gesture gave — a host's, the device's, or an entry found again after a reload.
 *
 * ## Three measured constraints this module must hold
 *
 * 1. **The persistence wiring cannot come from `events.ts`.** Its `_wiring` is
 *    only set by `initEventsBridge`, called at Terra Draw's **lazy** load.
 *    Placing a POI without ever arming a tool would have given a mute save.
 *    The wiring is therefore **injected** by `entry.ts`, which has it from
 *    `_initOnMapReady`.
 * 2. **The placement callback is REPEATED.** `placement-mode.ts` keeps the
 *    marker after the tap (`keepMarker: true`) and its `dragend` **replays the
 *    callback** so dragging corrects the position. The form must therefore
 *    **not** reopen: the pending geometry updates, read **at save time**.
 *    ⚠️ `addpoi` did not have this case — not because it handled it, but
 *    because its affordance was **dead**: its `deactivate()` removed the
 *    marker right after the callback (`poi-placement.ts`), while the
 *    comment two lines above announced "user can adjust with draggable
 *    marker".
 * 3. **The temporary marker does not belong to the form.** It survives the
 *    tap; closing the form — success **as well as** cancellation — is what
 *    must remove it, otherwise it stays on the map designating nothing.
 */
import type { Geometry } from "geojson";
import { readUserPosition } from "@geoleaf/host-runtime";
import type { ModalOpenOptions } from "../modal/editor-form-modal.js";
import type { EditorWiringContext } from "../events.js";
import { buildSubmitContext } from "../events.js";
import { submitFeature } from "../persistence/submit.js";
import { applyComputedFields } from "../drawing/geo-compute.js";
import { PlacementMode } from "../drawing/placement-mode.js";
import { getEditorConfig, accuracyFieldOf } from "../config.js";
import { _getLabel, _notify } from "../internal.js";
import { beginDraft } from "../draft-state.js";
import { trackLocalDraft } from "../local-draft.js";

/** A geographic position, in the shape both the core and the placement mode use. */
export interface LatLng {
    lat: number;
    lng: number;
    /**
     * Horizontal accuracy in metres, present only when the position came from the device's
     * geolocation.
     *
     * ⚠️ This field was MISSING from the local type, and the omission was load-bearing: the
     * core's `GeolocationStateSnapshot` carries `accuracy`, but reading it re-typed
     * the snapshot to `{ lat; lng }` when reading it, so the value was invisible to the
     * compiler and dropped without a word. A field position with no recorded precision
     * cannot be told apart from a surveyed one.
     */
    accuracy?: number;
}

/** Collaborators injected by `entry.ts` — see constraint 1 in the module header. */
export interface AddFormDeps {
    /**
     * Opens the attribute form modal (injected to avoid a circular import), and returns how
     * to force it closed — which fires its cancel.
     */
    openForm: (options: ModalOpenOptions) => (() => void) | undefined;
    /**
     * Yields the live persistence wiring, or null when the map is unavailable.
     *
     * ⚠️ A provider, not a value: `entry.ts` rebuilds the wiring from module state that is
     * read at call time, so a snapshot taken at init would freeze a null.
     */
    getWiring: () => EditorWiringContext | null;
}

let _deps: AddFormDeps | null = null;

/**
 * The position the form will save, kept mutable so a marker drag corrects it without
 * reopening the modal (constraint 2). `null` when no capture is in flight.
 */
let _pending: LatLng | null = null;

/**
 * Wires the capture flow. Called from `entry.ts` at map-ready, before any tool is armed.
 *
 * @param deps - See {@link AddFormDeps}.
 */
export function initAddForm(deps: AddFormDeps): void {
    _deps = deps;
}

/** Drops the injected collaborators and any capture in flight. Mirrors `destroy()`. */
export function destroyAddForm(): void {
    _deps = null;
    _pending = null;
}

/** Builds the GeoJSON Point the form will persist, from the pending position. */
function _pendingGeometry(): Geometry {
    const at = _pending;
    return { type: "Point", coordinates: [at?.lng ?? 0, at?.lat ?? 0] };
}

/** Retires the temporary placement marker and ends the capture. */
function _endCapture(): void {
    _pending = null;
    PlacementMode.clearMarker();
}

/**
 * Opens the attribute form for a new Point at `latlng`.
 *
 * Re-entrant by design: while a capture is in flight, a second call only moves the
 * pending position — which is what a marker drag produces (constraint 2).
 *
 * @param latlng - Where the new feature sits.
 *
 * @example
 * ```ts
 * const api = buildAddFormApi();
 * api.openAddForm({ lat: -21.11, lng: 55.53 });
 * ```
 */
export function openAddForm(latlng: LatLng): void {
    openCaptureForm(latlng);
}

/**
 * {@link openAddForm}, with the values of an entry found again when there are some.
 *
 * @param latlng - Where the new feature sits.
 * @param restore - The layer and the values to put back.
 * @example
 * openCaptureForm({ lat: -21.11, lng: 55.53 }, { layerId: "bancs", values: { nom: "Banc" } });
 */
export function openCaptureForm(latlng: LatLng, restore?: ModalOpenOptions["restore"]): void {
    const wasCapturing = _pending !== null;
    _pending = {
        lat: latlng.lat,
        lng: latlng.lng,
        ...(latlng.accuracy !== undefined && { accuracy: latlng.accuracy }),
    };
    // A drag correction: the modal is already open on this capture, and reopening it
    // would discard whatever the user has typed.
    if (wasCapturing) return;

    const deps = _deps;
    if (!deps) {
        _notify("error", _getLabel("editor.addform.unavailable"));
        return;
    }

    // A capture is a draft until its form saves or cancels — one with no id, since nothing
    // was drawn: the host abandons it with `discardDraft()` and no argument.
    // Kept across a reload while its form is open — at the position the marker has THEN.
    const forgetKept = trackLocalDraft(() =>
        _pending
            ? {
                  kind: "capture",
                  geometryType: "Point",
                  geometry: _pendingGeometry(),
                  ...(_pending.accuracy !== undefined && { accuracy: _pending.accuracy }),
              }
            : null
    );
    const draft = beginDraft(null, _endCapture, forgetKept);
    draft.opened(
        deps.openForm({
            // The title names the gesture — the dialog had no accessible name, its `h2` empty.
            // The schema is resolved per target layer inside the modal, by the layer dropdown and
            // `getSchemaForLayer`. Same contract as a Terra Draw create.
            title: _getLabel("editor.modal.title.create"),
            schema: [],
            geometryType: "Point",
            initialValues: {},
            computeValues: (schema) => applyComputedFields(schema, _pendingGeometry()),
            ...(restore && { restore }),
            onSave: (values, layerId) => {
                const wiring = deps.getWiring();
                if (!wiring) {
                    // Loud, never silent: the entry is still in the form, and the user can retry.
                    _notify("error", _getLabel("editor.addform.unavailable"));
                    return Promise.reject(new Error("[editor/add-form] No persistence wiring"));
                }
                // `_pendingGeometry()` is read HERE, not captured above: a marker dragged while
                // the form was open must save at its corrected position.
                return draft.saving(
                    submitFeature(buildSubmitContext(wiring), {
                        feature: {
                            geometry: _pendingGeometry(),
                            properties: _withAccuracy(values, layerId),
                        },
                        layerId,
                        isUpdate: false,
                    }).then(_endCapture)
                );
            },
            // Nothing was drawn on the map, so there is no Terra Draw feature to remove and no
            // undo entry to discard — only the temporary marker to retire (`_endCapture`).
            onCancel: draft.abandon,
        })
    );
}

/**
 * Opens the form at the user's own position, when the profile asks for it and the application
 * follows one.
 *
 * @returns `false` when the point is to be placed on the map.
 */
export function openFormAtUserPosition(): boolean {
    if (getEditorConfig().poiAddDefaultPosition !== "geolocation") return false;
    // Read through the core's shape, `accuracy` included: re-typed to `{ lat; lng }`, the
    // precision of every position taken from the device was dropped without a word.
    const position = readUserPosition();
    if (!position) return false;
    openAddForm(position);
    return true;
}

/**
 * Adds the capture's GPS accuracy to the saved properties, when the profile asked for it.
 *
 * 🛑 IT IS DECLARATIVE, AND IT HAS TO BE. `buildCollectionBody` only copies the keys the
 * layer's `write.properties` whitelists, so a property nobody declared is dropped on the
 * wire — writing one under a magic name would look like it worked and reach no server.
 * `edition.accuracyField` names the property to fill; unset, nothing is written.
 *
 * @param values  - The form's values.
 * @param layerId - Target layer, whose profile config carries the field name.
 * @returns the values, with the accuracy added when there is both a field and a measure.
 */
function _withAccuracy(values: Record<string, unknown>, layerId: string): Record<string, unknown> {
    const accuracy = _pending?.accuracy;
    if (accuracy === undefined) return values;
    const field = accuracyFieldOf(layerId);
    if (!field) return values;
    return { ...values, [field]: accuracy };
}

/** The `GeoLeaf.Editor.AddForm` surface. */
export interface AddFormApi {
    openAddForm(latlng: LatLng): void;
}

/**
 * @returns the add-form slice mounted at `GeoLeaf.Editor.AddForm`.
 *
 * ⚠️ A built object, like `buildPlacementApi`: `check-facade-purity.cjs` only
 * accepts a thin delegate in `public-api.ts`, never a nested literal.
 */
export function buildAddFormApi(): AddFormApi {
    return { openAddForm };
}
