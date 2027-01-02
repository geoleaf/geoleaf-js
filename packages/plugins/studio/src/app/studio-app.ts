/*!
 * @geoleaf-plugins/studio — the application, loaded on first open
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Everything the studio does lives behind this module, which the entry loads by `import()` the
 * first time the studio opens: nothing here costs the page anything until then.
 *
 * It wires the adapters to the services and the panel to the controller — the composition
 * root. It offers back a draft saved by an earlier visit, and saves each time the panel closes.
 *
 * Closing the panel keeps the session: the author reads another panel and comes back to the work
 * as it was. The session ends with the application.
 */

import "../css/geoleaf-studio.css";

import {
    Log,
    announce,
    confirmDialog,
    enlargeSheet,
    hidePane,
    parkElements,
    registerLang,
    registerPane,
    showPane,
    tLabel,
} from "@geoleaf/host-runtime";

import {
    canKeepBytes,
    createIndexedDbAssetStore,
    createIndexedDbStore,
} from "../adapters/indexeddb-store.js";
import { deleteStudioDb, onForgottenElsewhere } from "../adapters/forget-draft.js";
import { type AssetStore, createEmptyDraft, type ProfileDraft } from "@geoleaf/profile-kit";
import {
    createAutosave,
    createMemoryAssetStore,
    restoreDraft,
    type Autosave,
    type DraftStore,
} from "../services/persistence.js";
import { formLangs } from "@geoleaf/field-renderer";
import { clearMenuPreview } from "../adapters/menu-preview.js";
import { LANGS } from "../lang/index.js";
import { SHARED_WORDS } from "../lang/shared-words.js";
import { registerFormComponents } from "../ui/param-field.js";
import { buildShell, showResumeBanner, type ShellParts } from "../ui/shell.js";

import { clearPreviews, hostViewExtent } from "../adapters/preview.js";
import { createController, type Controller } from "./controller.js";
import { openAction } from "./open-actions.js";

/** Identifier given to a profile created from nothing — renamed in the profile tab. */
const NEW_PROFILE_ID = "profil";

/** The id of the panel: the one its menu function opens. */
const PANE_ID = "studio";

/** The session, once the studio has been opened. */
interface OpenStudio {
    readonly parts: ShellParts;
    readonly autosave: Autosave;
    /** The bytes of the data files. */
    readonly bytes: AssetStore;
    readonly controller: Controller;
    readonly onPageHide: () => void;
    /** Stops hearing the other tabs. */
    readonly stopListening: () => void;
    /**
     * Whether the session started from a new, empty profile. A resumed or opened draft is work
     * in hand even before its first change, and replacing it must be confirmed.
     */
    blank: boolean;
}

/** Whether replacing the draft drops work: a change made, or a draft that was not a new one. */
function holdsWork(open: OpenStudio): boolean {
    return !open.blank || open.controller.hasHistory();
}

let current: OpenStudio | null = null;

registerFormComponents();

/**
 * Opens the studio, as it was left when it has been opened before.
 *
 * @returns Resolves to `true` once the panel is shown and any saved draft has been offered back;
 *   `false` when the page has no interface to show it.
 */
export async function openStudio(): Promise<boolean> {
    current ?? (await startSession());
    return showPane(PANE_ID);
}

async function startSession(): Promise<void> {
    // Heard from the start: a draft erased while the studio opens is not offered back.
    let isForgotten = false;
    const stopListening = onForgottenElsewhere(() => {
        isForgotten = true;
        void discardStudio();
    });
    // The studio's words and the form library's, in the one language displayed.
    const words = Promise.all([
        registerLang("studio", LANGS, SHARED_WORDS),
        registerLang("form", formLangs),
    ]);
    const store = await createStore();
    const bytes = store ? createIndexedDbAssetStore(indexedDB) : createMemoryAssetStore();
    const saved = store ? await restoreDraft(store) : null;
    await words;
    if (current) return stopListening();
    const autosave = createAutosave(store ?? memoryStore(), (error) =>
        Log.warn("[GeoLeaf.Studio] draft not saved:", error instanceof Error ? error.name : "error")
    );
    const parts = buildShell({
        newProfile: () => void newProfile(),
        openProfile: () => void openProfile(),
        undo: () => current?.controller.undo(),
        redo: () => current?.controller.redo(),
    });
    parkElements(parts.root);
    const controller = createController(parts, autosave, bytes, newDraft());
    // The page going away takes the temporary layers with it, as closing does.
    const onPageHide = (): void => {
        clearPreviews();
        clearMenuPreview();
        void autosave.flush();
    };
    window.addEventListener("pagehide", onPageHide);
    current = { parts, autosave, bytes, controller, onPageHide, stopListening, blank: true };
    if (saved && !isForgotten) offerResume(current, saved);
    else pruneBytes(bytes, null);
    registerPane({
        id: PANE_ID,
        labelKey: "studio.toolbar.button",
        selector: ".gl-studio",
        onOpen: showSession,
        onClose: () => void leavePanel(),
        isAvailable: () => current !== null,
    });
}

function showSession(): void {
    if (current && !current.parts.root.isConnected) parkElements(current.parts.root);
    // After the pane has opened: a sheet opens at half height.
    queueMicrotask(() => void enlargeSheet());
}

/** No temporary layer outlives the panel: the map is the host's again. The draft is written. */
async function leavePanel(): Promise<void> {
    clearPreviews();
    clearMenuPreview();
    await current?.autosave.flush();
}

/**
 * Closes the panel, then writes the draft.
 *
 * @returns Resolves once the draft is saved.
 */
export async function closeStudio(): Promise<void> {
    if (!current) return;
    hidePane(PANE_ID);
    await leavePanel();
}

/**
 * Ends the session: the draft is written, and offered back at the next opening.
 *
 * @returns Resolves once the draft is saved.
 */
export async function endStudio(): Promise<void> {
    await takeDown()?.autosave.flush();
}

/** Takes the studio off the page; its draft is the caller's to write or to drop. */
function takeDown(): OpenStudio | null {
    const open = current;
    if (!open) return null;
    current = null;
    open.stopListening();
    window.removeEventListener("pagehide", open.onPageHide);
    clearPreviews();
    clearMenuPreview();
    hidePane(PANE_ID);
    open.parts.root.remove();
    return open;
}

/**
 * Ends the session without writing the draft: another tab erased it from the device. The database
 * is removed once more, for a write of this tab that was under way when the other erased it.
 */
async function discardStudio(): Promise<void> {
    const open = takeDown();
    if (!open) return;
    Log.info("[GeoLeaf.Studio] closed: the draft was erased from this device in another tab");
    open.autosave.hold();
    open.autosave.release(false);
    await deleteStudioDb().catch((error: unknown) =>
        Log.warn("[GeoLeaf.Studio] the draft could not be erased:", error)
    );
}

function offerResume(open: OpenStudio, saved: ProfileDraft): void {
    const banner = open.parts.resume;
    // Until the author answers, the stored draft is the only copy of that work: nothing done
    // meanwhile on the new profile may overwrite it.
    open.autosave.hold();
    showResumeBanner(banner, saved.id, (resume) => {
        banner.hidden = true;
        banner.replaceChildren();
        if (resume) {
            open.controller.load(saved);
            open.blank = false;
            open.autosave.release(false);
        } else {
            open.autosave.release(false);
            void open.autosave.forget().then(() => {
                // Work done on the new profile while the question stood is now the draft.
                if (current === open && open.controller.hasHistory()) {
                    open.autosave.schedule(open.controller.draft());
                }
            });
        }
        pruneBytes(open.bytes, resume ? saved : null);
        open.parts.root.focus();
    });
}

/** A new profile, starting where the host map is looking — the whole world when it cannot say. */
function newDraft(): ProfileDraft {
    const view = hostViewExtent();
    return view ? createEmptyDraft(NEW_PROFILE_ID, view) : createEmptyDraft(NEW_PROFILE_ID);
}

async function newProfile(): Promise<void> {
    const open = current;
    if (!open) return;
    if (holdsWork(open)) {
        const replace = await confirmDialog({
            title: tLabel("studio.new.confirmTitle"),
            message: tLabel("studio.new.confirmText"),
            confirmLabel: tLabel("studio.new.confirm"),
            cancelLabel: tLabel("studio.new.cancel"),
            destructive: true,
        });
        if (!replace || current !== open) return;
    }
    const draft = newDraft();
    open.controller.load(draft);
    open.blank = true;
    open.autosave.schedule(draft);
    pruneBytes(open.bytes, draft);
}

async function openProfile(): Promise<void> {
    const open = current;
    if (!open || open.parts.open.getAttribute("aria-disabled") === "true") return;
    await openAction({
        hasHistory: () => holdsWork(open),
        load(draft) {
            if (current !== open) return;
            open.controller.load(draft);
            open.blank = false;
            open.autosave.schedule(draft);
            pruneBytes(open.bytes, draft);
        },
        bytes: open.bytes,
        busy(on) {
            open.parts.open.setAttribute("aria-disabled", String(on));
            open.parts.root.setAttribute("aria-busy", String(on));
        },
        say(message) {
            open.parts.statusLine.textContent = message;
            announce(message);
        },
    });
}

/**
 * Forgets the bytes no draft refers to any more. Only when a session (re)starts: a history that
 * could still undo back to a data file must find its bytes.
 */
function pruneBytes(bytes: AssetStore, draft: ProfileDraft | null): void {
    const keep = new Set(draft ? [...draft.assets.values()].map((a) => a.key) : []);
    bytes
        .prune(keep)
        .catch((error: unknown) =>
            Log.warn(
                "[GeoLeaf.Studio] data files not pruned:",
                error instanceof Error ? error.name : "error"
            )
        );
}

/**
 * The browser store, or `null` where IndexedDB is unavailable or cannot keep bytes (a private
 * window, a test page): the studio then works in memory, as long as the page lives.
 */
async function createStore(): Promise<DraftStore | null> {
    if (typeof indexedDB === "undefined" || !(await canKeepBytes(indexedDB))) return null;
    return createIndexedDbStore(indexedDB);
}

/** A store that keeps nothing — the draft then lives as long as the page. */
function memoryStore(): DraftStore {
    return {
        read: () => Promise.resolve(undefined),
        write: () => Promise.resolve(),
        clear: () => Promise.resolve(),
    };
}
