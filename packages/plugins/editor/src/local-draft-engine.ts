/*!
 * @geoleaf-plugins/editor — The entry kept across a reload: writing it, judging it, offering it
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The part of the local draft that does NOT boot with the editor (`local-draft.ts` says why):
 * fetched when a creation form opens, or when an entry is found at the entry into the editor.
 *
 * - **Listening** to the page leaving, from the first creation form opened.
 * - **Writing** an entry when the page leaves: text, numbers, booleans and lists of those, the
 *   ids of the fields left out, the fingerprint of the layer's schema.
 * - **Judging** one before it is offered: unreadable, layer no longer editable, schema changed —
 *   discarded and erased, with its reason.
 * - **Offering** it: "Resume your entry?". Accepted, its geometry is put back — the shape given
 *   to the drawing engine, or the capture's marker — its form reopens on its layer with its
 *   values, and a message says so, naming the fields that were not kept. Declined, it is erased;
 *   a dialog dismissed without an answer erases nothing, starts nothing, and the offer comes back.
 *
 * An entry has ONE key of the store, held here from its first write — or from its resumption — to
 * its end: what a form writes and erases is its own, never another entry kept beside it.
 *
 * Its labels come with it, in the six languages: they are registered when the chunk loads.
 */

import type { FieldConfig } from "@geoleaf/field-renderer";
import { chooseDialog, getGeoLeaf, Log } from "@geoleaf/host-runtime";

import type { TerraDrawAdapterInstance } from "./drawing/terra-draw-adapter.js";
import { _getLabel, _notify } from "./internal.js";
import DRAFT_LABELS from "./lang/draft-labels.js";
import { resumeCapture, resumeDrawnShape } from "./local-draft-restore.js";
import {
    purgeLocalDraft,
    readLocalDraft,
    schemaFingerprint,
    writeLocalDraft,
} from "./local-draft-store.js";
import {
    localDraftDeps,
    type LocalDraft,
    type LocalDraftDeps,
    type LocalDraftSource,
} from "./local-draft.js";

// Registered as the chunk lands: the offer and its outcomes, in the six languages.
getGeoLeaf()?.I18n?.registerDict?.("editor-draft", DRAFT_LABELS);

const _isScalar = (value: unknown): boolean =>
    typeof value === "string" ||
    typeof value === "boolean" ||
    (typeof value === "number" && Number.isFinite(value));

/** Whether a value is kept: text, a number, a boolean, or a list of those. */
function _isKept(value: unknown): boolean {
    return _isScalar(value) || (Array.isArray(value) && value.every(_isScalar));
}

/** Splits the form's values into those kept and the ids of those left out. */
function _keptValues(values: Record<string, unknown>): {
    kept: Record<string, unknown>;
    dropped: string[];
} {
    const kept: [string, unknown][] = [];
    const dropped: string[] = [];
    for (const [id, value] of Object.entries(values)) {
        if (_isKept(value)) kept.push([id, value]);
        else if (value !== null && value !== undefined) dropped.push(id);
    }
    return { kept: Object.fromEntries(kept), dropped };
}

type SourceReader = () => LocalDraftSource | null;

let _source: SourceReader | null = null;
/** The key each tracked entry was written under. */
const _keys = new Map<SourceReader, string>();
/** The key of the entry being resumed, until its form is tracked and takes it. */
let _resumedKey: string | null = null;
let _listening = false;

/** The open, typed-in form as a draft, or `null` when there is nothing to keep. */
function _entryNow(read: SourceReader): LocalDraft | null {
    const deps: LocalDraftDeps | null = localDraftDeps();
    const source = read();
    const form = deps?.readForm();
    if (!deps || !source || !form?.dirty || !form.layerId) return null;
    const { kept, dropped } = _keptValues(form.values);
    return {
        ...source,
        layerId: form.layerId,
        values: kept,
        fingerprint: schemaFingerprint(deps.getSchema(form.layerId)),
        dropped,
    };
}

/** Writes the open, typed-in form to the session store. Silent: the page is leaving. */
function _keep(): void {
    const read = _source;
    const draft = read && _entryNow(read);
    if (!draft) return;
    try {
        const key = writeLocalDraft(draft, _keys.get(read) ?? null);
        if (key) _keys.set(read, key);
    } catch (err) {
        // A full or refused store: the entry is not kept, as before this module existed.
        Log.debug("[GeoLeaf.Editor] the entry in progress could not be kept:", err);
    }
}

function _onVisibility(): void {
    if (document.visibilityState === "hidden") _keep();
}

/**
 * Starts keeping the entry the open form belongs to, when the page leaves.
 *
 * @param read - Reads the entry's geometry NOW — a marker dragged, a shape redone.
 * @example
 * keepFrom(() => ({ kind: "capture", geometryType: "Point", geometry }));
 */
export function keepFrom(read: SourceReader): void {
    _source = read;
    if (_resumedKey) _keys.set(read, _resumedKey);
    _resumedKey = null;
    if (_listening) return;
    _listening = true;
    window.addEventListener("pagehide", _keep);
    document.addEventListener("visibilitychange", _onVisibility);
}

/**
 * The entry's draft ended — saved, or abandoned: it is no longer tracked, and what was kept of
 * it is erased. An entry that was never written leaves the store as it is.
 *
 * @param read - The reader given to {@link keepFrom}.
 * @example
 * endKept(read);
 */
export function endKept(read: SourceReader): void {
    if (_source === read) _source = null;
    const key = _keys.get(read);
    if (key) purgeLocalDraft(key);
    _keys.delete(read);
}

/**
 * Stops listening to the page leaving. What is already kept stays: the tab may come back.
 *
 * @example
 * stopKeeping();
 */
export function stopKeeping(): void {
    _source = null;
    _keys.clear();
    if (!_listening) return;
    _listening = false;
    window.removeEventListener("pagehide", _keep);
    document.removeEventListener("visibilitychange", _onVisibility);
}

/** What the offer needs of the editor. */
interface ResumeDeps {
    /** A form already open: nothing is offered over it. */
    isFormOpen: () => boolean;
    /** Loads and starts the drawing engine, for a kept shape. */
    ensureAdapter: () => Promise<TerraDrawAdapterInstance | null>;
    /** A layer's form schema, for the labels of the fields that were not kept. */
    getSchema: (layerId: string) => FieldConfig[];
}

let _offering = false;

/** "Entry resumed", followed by the labels of the fields to fill in again when there are some. */
function _resumedMessage(kept: LocalDraft, schema: readonly FieldConfig[]): string {
    const missing = kept.dropped.map((id) => schema.find((f) => f.id === id)?.label ?? id);
    return missing.length === 0
        ? _getLabel("editor.draft.resumed")
        : _getLabel("editor.draft.resumedMissing").replace("{fields}", missing.join(", "));
}

/** Puts the entry's geometry back and reopens its form. `false` when nothing was opened. */
async function _resume(kept: LocalDraft, key: string, deps: ResumeDeps): Promise<boolean> {
    const adapter = kept.kind === "capture" ? null : await deps.ensureAdapter();
    if (kept.kind !== "capture" && !adapter) return false;
    // Set in the same turn as the form is opened: it is that form's tracking which takes the key.
    _resumedKey = key;
    const wasOpened = adapter ? resumeDrawnShape(adapter, kept) : resumeCapture(kept);
    // The tracking is one microtask away. Past it, a key nobody took is given to nobody.
    await Promise.resolve();
    _resumedKey = null;
    return wasOpened;
}

/**
 * What became of the offer, for the caller that was about to start an entry:
 *
 * - `resumed` — the entry kept is back, its form is opening;
 * - `none` — nothing holds the caller back: no entry kept, one discarded or declined, or a form
 *   already open;
 * - `waiting` — the entry stays kept and was not answered for: the dialog was dismissed, is
 *   still up, or the entry could not be put back. Nothing is to be started.
 */
type OfferOutcome = "resumed" | "none" | "waiting";

/**
 * Offers the first entry kept for the active profile, when there is one.
 *
 * @param deps - See {@link ResumeDeps}.
 * @returns See {@link OfferOutcome}.
 * @example
 * if ((await offerLocalDraft(deps)) === "none") startPoiCapture();
 */
export async function offerLocalDraft(deps: ResumeDeps): Promise<OfferOutcome> {
    if (_offering) return "waiting";
    if (deps.isFormOpen()) return "none";
    const found = readLocalDraft();
    if (!found) return "none";
    if ("discarded" in found) {
        _notify("warn", _getLabel(`editor.draft.discarded.${found.discarded}`));
        return "none";
    }
    _offering = true;
    try {
        // Three outcomes, not two: resumed, declined — which erases the entry — and a dialog
        // merely dismissed (Escape), which erases nothing: the entry is offered again later.
        const answer = await chooseDialog({
            message: _getLabel("editor.draft.resume.confirm"),
            choices: [
                { id: "decline", label: _getLabel("editor.draft.resume.decline"), tone: "danger" },
                { id: "resume", label: _getLabel("editor.draft.resume.accept"), tone: "primary" },
            ],
            dismissValue: null,
        });
        if (answer === "decline") {
            purgeLocalDraft(found.key);
            return "none";
        }
        if (answer !== "resume") return "waiting";
        if (deps.isFormOpen() || !(await _resume(found.draft, found.key, deps))) {
            // Kept: the engine may load at the next try.
            _notify("error", _getLabel("editor.addform.unavailable"));
            return "waiting";
        }
        _notify("info", _resumedMessage(found.draft, deps.getSchema(found.draft.layerId)));
        return "resumed";
    } finally {
        _offering = false;
    }
}
