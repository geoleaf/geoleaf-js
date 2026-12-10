/*!
 * @geoleaf-plugins/studio — the application, loaded on first open
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Everything the studio does lives behind this module, which the entry loads by `import()` the
 * first time the studio opens: nothing here costs the page anything until then.
 *
 * It wires the adapters to the services and the window to the controller — the composition
 * root. It offers back a draft saved by an earlier visit, and saves on the way out.
 */

import "../css/geoleaf-studio.css";

import {
    Log,
    announce,
    confirmDialog,
    createModalShell,
    getGeoLeaf,
    tLabel,
    type ModalShell,
} from "@geoleaf/host-runtime";

import {
    canKeepBytes,
    createIndexedDbAssetStore,
    createIndexedDbStore,
} from "../adapters/indexeddb-store.js";
import { createEmptyDraft, type ProfileDraft } from "../domain/draft.js";
import langEn from "../lang/lang-en.js";
import langFr from "../lang/lang-fr.js";
import {
    createAutosave,
    createMemoryAssetStore,
    restoreDraft,
    type AssetStore,
    type Autosave,
    type DraftStore,
} from "../services/persistence.js";
import { registerFormComponents } from "../ui/param-field.js";
import { buildShell, showResumeBanner, type ShellParts } from "../ui/shell.js";

import { clearPreviews, hostViewExtent } from "../adapters/preview.js";
import { createController, type Controller } from "./controller.js";
import { openAction } from "./open-actions.js";

/** Identifier given to a profile created from nothing — renamed in the profile tab. */
const NEW_PROFILE_ID = "profil";

/** The open window, when there is one. */
interface OpenStudio {
    readonly shell: ModalShell;
    readonly parts: ShellParts;
    readonly autosave: Autosave;
    /** The bytes of the data files. */
    readonly bytes: AssetStore;
    readonly controller: Controller;
    readonly onPageHide: () => void;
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

// The full dictionaries, registered when this module loads. `registerDict` REPLACES the namespace
// the entry filled with the button's label alone — both dictionaries carry that key too.
getGeoLeaf()?.I18n?.registerDict?.("studio", { fr: langFr, en: langEn });

registerFormComponents();

/**
 * Opens the studio, or focuses it when it is already open.
 *
 * @returns Resolves once the window is drawn and any saved draft has been offered back.
 */
export async function openStudio(): Promise<void> {
    if (current) {
        current.parts.title.focus();
        return;
    }
    const store = await createStore();
    const bytes = store ? createIndexedDbAssetStore(indexedDB) : createMemoryAssetStore();
    const saved = store ? await restoreDraft(store) : null;
    if (current) return;
    const autosave = createAutosave(store ?? memoryStore(), (error) =>
        Log.warn("[GeoLeaf.Studio] draft not saved:", error instanceof Error ? error.name : "error")
    );
    let parts: ShellParts | undefined;
    const shell = createModalShell({
        panelClass: "gl-studio-dialog",
        onDismiss: () => void closeStudio(),
        fill(panel) {
            parts = buildShell(panel, {
                newProfile: () => void newProfile(),
                openProfile: () => void openProfile(),
                undo: () => current?.controller.undo(),
                redo: () => current?.controller.redo(),
                close: () => void closeStudio(),
            });
            return { title: parts.title };
        },
    });
    if (!parts) throw new Error("The studio window was not built.");
    const controller = createController(parts, autosave, bytes, newDraft());
    // The page going away takes the temporary layers with it, as closing does.
    const onPageHide = (): void => {
        clearPreviews();
        void autosave.flush();
    };
    window.addEventListener("pagehide", onPageHide);
    current = { shell, parts, autosave, bytes, controller, onPageHide, blank: true };
    if (saved) offerResume(current, saved);
    else pruneBytes(bytes, null);
}

/**
 * Closes the studio, then writes the draft, which stays offered back at the next opening.
 *
 * @returns Resolves once the draft is saved.
 */
export async function closeStudio(): Promise<void> {
    const open = current;
    if (!open) return;
    current = null;
    window.removeEventListener("pagehide", open.onPageHide);
    // No temporary layer outlives the studio: the map is the host's again.
    clearPreviews();
    open.shell.close();
    await open.autosave.flush();
}

function offerResume(open: OpenStudio, saved: ProfileDraft): void {
    const banner = open.parts.resume;
    // Until the author answers, the stored draft is the only copy of that work: nothing done
    // meanwhile on the new profile may overwrite it.
    open.autosave.hold();
    const button = showResumeBanner(banner, saved.id, (resume) => {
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
        open.parts.title.focus();
    });
    button.focus();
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
