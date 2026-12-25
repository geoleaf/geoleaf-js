/*!
 * Tests — Sprint S9 : undo-stack, shortcuts
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

import {
    initUndoStack,
    pushOperation,
    undo,
    redo,
    canUndo,
    canRedo,
    clearHistory,
    discardOperations,
    sealOperations,
    topUndoType,
    topRedoType,
    getUndoDepth,
    getRedoDepth,
    type Operation,
} from "../history/undo-stack.js";

import { attachShortcuts, detachShortcuts } from "../history/shortcuts.js";

import { setSelection, clearSelection, getSelection } from "../selection/selection-state.js";

import type { TerraDrawAdapterInstance } from "../drawing/terra-draw-adapter.js";
import type { EditorTool, EditorConfig } from "../types.js";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function _mockAdapter(overrides?: Partial<TerraDrawAdapterInstance>): TerraDrawAdapterInstance {
    return {
        start: vi.fn(),
        stop: vi.fn(),
        setMode: vi.fn(),
        getActiveTool: vi.fn((): EditorTool | null => null),
        getFeature: vi.fn(),
        removeFeatures: vi.fn(),
        addFeature: vi.fn((): string | null => "td-new"),
        selectFeature: vi.fn(),
        deselectFeature: vi.fn(),
        updateFeatureGeometry: vi.fn(),
        canUndo: vi.fn(() => false),
        canRedo: vi.fn(() => false),
        undo: vi.fn(),
        redo: vi.fn(),
        destroy: vi.fn(),
        ...overrides,
    } as unknown as TerraDrawAdapterInstance;
}

const _POINT = { type: "Point", coordinates: [2.35, 48.85] } as never;
const _POINT2 = { type: "Point", coordinates: [3.0, 49.0] } as never;

function _op(over: Partial<Operation>): Operation {
    return { type: "create", terradrawId: "td-1", ts: 1, ...over } as Operation;
}

function _cfg(over?: Partial<EditorConfig>): EditorConfig {
    return { undoStackSize: 100, ...over } as EditorConfig;
}

// ---------------------------------------------------------------------------
// undo-stack — core behaviour
// ---------------------------------------------------------------------------

describe("undo-stack — push / undo / redo", () => {
    beforeEach(() => {
        clearSelection();
        initUndoStack(_mockAdapter(), _cfg());
    });

    it("is empty after init", () => {
        expect(canUndo()).toBe(false);
        expect(canRedo()).toBe(false);
        expect(getUndoDepth()).toBe(0);
    });

    it("push makes undo available and clears redo", () => {
        pushOperation(_op({ feature: _POINT }));
        expect(canUndo()).toBe(true);
        expect(canRedo()).toBe(false);
        expect(topUndoType()).toBe("create");
    });

    it("undo moves the op to the redo stack", () => {
        pushOperation(_op({ feature: _POINT }));
        undo();
        expect(canUndo()).toBe(false);
        expect(canRedo()).toBe(true);
        expect(topRedoType()).toBe("create");
    });

    it("redo moves the op back to the undo stack", () => {
        pushOperation(_op({ feature: _POINT }));
        undo();
        redo();
        expect(canUndo()).toBe(true);
        expect(canRedo()).toBe(false);
    });

    it("a fresh push clears the redo branch", () => {
        pushOperation(_op({ feature: _POINT }));
        undo();
        expect(canRedo()).toBe(true);
        pushOperation(_op({ terradrawId: "td-2", feature: _POINT2 }));
        expect(canRedo()).toBe(false);
    });

    it("undo / redo on empty stacks are no-ops", () => {
        expect(() => undo()).not.toThrow();
        expect(() => redo()).not.toThrow();
        expect(getUndoDepth()).toBe(0);
        expect(getRedoDepth()).toBe(0);
    });

    it("clearHistory empties both stacks", () => {
        pushOperation(_op({ feature: _POINT }));
        undo();
        clearHistory();
        expect(canUndo()).toBe(false);
        expect(canRedo()).toBe(false);
    });

    it("discardOperations drops a feature's entries without applying an inverse", () => {
        const adapter = _mockAdapter();
        initUndoStack(adapter, _cfg());
        pushOperation(_op({ feature: _POINT }));
        discardOperations("td-1");
        expect(canUndo()).toBe(false);
        expect(adapter.removeFeatures).not.toHaveBeenCalled();
    });
});

// ---------------------------------------------------------------------------
// undo-stack — size cap
// ---------------------------------------------------------------------------

describe("undo-stack — undoStackSize cap", () => {
    it("drops the oldest operation beyond the cap", () => {
        initUndoStack(_mockAdapter(), _cfg({ undoStackSize: 3 }));
        for (let i = 0; i < 5; i++) pushOperation(_op({ terradrawId: `td-${i}`, feature: _POINT }));
        expect(getUndoDepth()).toBe(3);
    });

    it("clamps a zero/invalid size to 1", () => {
        initUndoStack(_mockAdapter(), _cfg({ undoStackSize: 0 }));
        pushOperation(_op({ terradrawId: "a", feature: _POINT }));
        pushOperation(_op({ terradrawId: "b", feature: _POINT }));
        expect(getUndoDepth()).toBe(1);
    });
});

// ---------------------------------------------------------------------------
// undo-stack — inverse application per type
// ---------------------------------------------------------------------------

describe("undo-stack — inverse application", () => {
    beforeEach(() => clearSelection());

    it("create: undo removes, redo re-adds", () => {
        const adapter = _mockAdapter();
        initUndoStack(adapter, _cfg());
        pushOperation(_op({ type: "create", terradrawId: "td-7", feature: _POINT }));
        undo();
        expect(adapter.removeFeatures).toHaveBeenCalledWith(["td-7"]);
        redo();
        expect(adapter.addFeature).toHaveBeenCalledWith(_POINT);
    });

    it("delete: undo re-adds, redo removes", () => {
        const adapter = _mockAdapter({ addFeature: vi.fn((): string | null => "td-7") });
        initUndoStack(adapter, _cfg());
        pushOperation(_op({ type: "delete", terradrawId: "td-7", feature: _POINT }));
        undo();
        expect(adapter.addFeature).toHaveBeenCalledWith(_POINT);
        redo();
        expect(adapter.removeFeatures).toHaveBeenCalledWith(["td-7"]);
    });

    it("move: undo restores oldGeom, redo applies newGeom", () => {
        const adapter = _mockAdapter();
        initUndoStack(adapter, _cfg());
        pushOperation(
            _op({ type: "move", terradrawId: "td-3", oldGeom: _POINT, newGeom: _POINT2 })
        );
        undo();
        expect(adapter.updateFeatureGeometry).toHaveBeenLastCalledWith("td-3", _POINT);
        redo();
        expect(adapter.updateFeatureGeometry).toHaveBeenLastCalledWith("td-3", _POINT2);
    });

    it("vertex-add / vertex-del also route through updateFeatureGeometry", () => {
        const adapter = _mockAdapter();
        initUndoStack(adapter, _cfg());
        pushOperation(
            _op({ type: "vertex-add", terradrawId: "v", oldGeom: _POINT, newGeom: _POINT2 })
        );
        undo();
        expect(adapter.updateFeatureGeometry).toHaveBeenCalledWith("v", _POINT);
    });

    it("attr-change is a no-op in S9 (reserved for S10)", () => {
        const adapter = _mockAdapter();
        initUndoStack(adapter, _cfg());
        pushOperation(_op({ type: "attr-change", terradrawId: "a" }));
        undo();
        expect(adapter.removeFeatures).not.toHaveBeenCalled();
        expect(adapter.addFeature).not.toHaveBeenCalled();
        expect(adapter.updateFeatureGeometry).not.toHaveBeenCalled();
    });
});

// ---------------------------------------------------------------------------
// undo-stack — Terra Draw ID remapping after re-add
// ---------------------------------------------------------------------------

describe("undo-stack — ID remapping", () => {
    beforeEach(() => clearSelection());

    it("remaps subsequent ops + selection when addFeature reassigns the ID", () => {
        const adapter = _mockAdapter({ addFeature: vi.fn((): string | null => "td-REASSIGNED") });
        initUndoStack(adapter, _cfg());

        // A delete of td-1, then a move that references the same td-1.
        pushOperation(_op({ type: "delete", terradrawId: "td-1", feature: _POINT }));
        pushOperation(
            _op({ type: "move", terradrawId: "td-1", oldGeom: _POINT, newGeom: _POINT2 })
        );
        setSelection({ terradrawId: "td-1", featureId: "f1", layerId: "l1", originalGeom: _POINT });

        // Undo the move first (top of stack), then the delete → triggers re-add + remap.
        undo();
        undo();

        expect(adapter.addFeature).toHaveBeenCalledWith(_POINT);
        // Selection pointing at the old ID was remapped by the re-add.
        expect(getSelection()?.terradrawId).toBe("td-REASSIGNED");
        // Redo replays the delete forward — it must target the reassigned ID,
        // proving the remap propagated across the stacks.
        redo();
        expect(adapter.removeFeatures).toHaveBeenLastCalledWith(["td-REASSIGNED"]);
    });

    it("create undo clears a matching selection", () => {
        const adapter = _mockAdapter();
        initUndoStack(adapter, _cfg());
        pushOperation(_op({ type: "create", terradrawId: "td-9", feature: _POINT }));
        setSelection({ terradrawId: "td-9", featureId: "", layerId: "", originalGeom: _POINT });
        undo();
        expect(getSelection()).toBeNull();
    });
});

// ---------------------------------------------------------------------------
// undo-stack — onChange notifications
// ---------------------------------------------------------------------------

describe("undo-stack — onChange callback", () => {
    it("fires on init, push, undo, redo and clear", () => {
        const onChange = vi.fn();
        initUndoStack(_mockAdapter(), _cfg(), onChange); // 1 (init)
        onChange.mockClear();
        pushOperation(_op({ feature: _POINT })); // 1
        undo(); // 2
        redo(); // 3
        clearHistory(); // 4
        expect(onChange).toHaveBeenCalledTimes(4);
    });
});

// ---------------------------------------------------------------------------
// shortcuts
// ---------------------------------------------------------------------------

describe("shortcuts", () => {
    let onUndo: ReturnType<typeof vi.fn<() => void>>;
    let onRedo: ReturnType<typeof vi.fn<() => void>>;

    beforeEach(() => {
        detachShortcuts();
        onUndo = vi.fn<() => void>();
        onRedo = vi.fn<() => void>();
        attachShortcuts({ onUndo, onRedo });
    });

    function _key(opts: KeyboardEventInit, target?: EventTarget): boolean {
        const ev = new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...opts });
        (target ?? document).dispatchEvent(ev);
        return ev.defaultPrevented;
    }

    it("Ctrl+Z triggers undo and preventDefault", () => {
        const prevented = _key({ key: "z", ctrlKey: true });
        expect(onUndo).toHaveBeenCalledOnce();
        expect(prevented).toBe(true);
    });

    it("Cmd+Z (metaKey) triggers undo", () => {
        _key({ key: "z", metaKey: true });
        expect(onUndo).toHaveBeenCalledOnce();
    });

    it("Ctrl+Shift+Z triggers redo", () => {
        _key({ key: "z", ctrlKey: true, shiftKey: true });
        expect(onRedo).toHaveBeenCalledOnce();
        expect(onUndo).not.toHaveBeenCalled();
    });

    it("Ctrl+Y triggers redo", () => {
        _key({ key: "y", ctrlKey: true });
        expect(onRedo).toHaveBeenCalledOnce();
    });

    it("plain Z (no modifier) is ignored", () => {
        _key({ key: "z" });
        expect(onUndo).not.toHaveBeenCalled();
        expect(onRedo).not.toHaveBeenCalled();
    });

    it("is ignored while an input has focus", () => {
        const input = document.createElement("input");
        document.body.appendChild(input);
        _key({ key: "z", ctrlKey: true }, input);
        expect(onUndo).not.toHaveBeenCalled();
        input.remove();
    });

    it("is ignored while a textarea has focus", () => {
        const ta = document.createElement("textarea");
        document.body.appendChild(ta);
        _key({ key: "z", ctrlKey: true }, ta);
        expect(onUndo).not.toHaveBeenCalled();
        ta.remove();
    });

    it("is ignored inside a contenteditable element", () => {
        const div = document.createElement("div");
        div.setAttribute("contenteditable", "true");
        Object.defineProperty(div, "isContentEditable", { value: true });
        document.body.appendChild(div);
        _key({ key: "z", ctrlKey: true }, div);
        expect(onUndo).not.toHaveBeenCalled();
        div.remove();
    });

    // The form is a modal dialog, and its buttons are not text fields: a Ctrl+Z pressed with
    // the focus on one of them — or fallen back on the document after a click on the backdrop
    // — undid the very creation whose form was open, and the shape vanished under it.
    it("is ignored while a modal dialog is open, wherever the focus is", () => {
        const dialog = document.createElement("div");
        dialog.setAttribute("aria-modal", "true");
        const button = document.createElement("button");
        dialog.appendChild(button);
        document.body.appendChild(dialog);

        const prevented = _key({ key: "z", ctrlKey: true }, button);
        _key({ key: "z", ctrlKey: true });
        _key({ key: "y", ctrlKey: true }, button);
        expect(onUndo).not.toHaveBeenCalled();
        expect(onRedo).not.toHaveBeenCalled();
        // Left to the browser: nothing was undone, so nothing is swallowed.
        expect(prevented).toBe(false);

        dialog.remove();
        _key({ key: "z", ctrlKey: true });
        expect(onUndo).toHaveBeenCalledOnce();
    });

    // The core's mobile sheet, closed: in the document from boot on, desktop included.
    it.each(["visibility: hidden", "display: none"])(
        "is not silenced by a modal kept closed in the document (%s)",
        (style) => {
            const sheet = document.createElement("div");
            sheet.setAttribute("aria-modal", "true");
            sheet.setAttribute("style", style);
            document.body.appendChild(sheet);
            _key({ key: "z", ctrlKey: true });
            _key({ key: "z", ctrlKey: true, shiftKey: true });
            expect(onUndo).toHaveBeenCalledOnce();
            expect(onRedo).toHaveBeenCalledOnce();
            // Opened, it is a dialog like any other.
            sheet.setAttribute("style", "");
            _key({ key: "z", ctrlKey: true });
            expect(onUndo).toHaveBeenCalledOnce();
            sheet.remove();
        }
    );

    it("detachShortcuts removes the listener", () => {
        detachShortcuts();
        _key({ key: "z", ctrlKey: true });
        expect(onUndo).not.toHaveBeenCalled();
    });
});

// ---------------------------------------------------------------------------
// undo-stack — a SUBMITTED operation leaves the stack
// ---------------------------------------------------------------------------

/**
 * 🛑 THE DEFECT. The stack was purely graphical: `_applyInverse` only ever calls
 * `removeFeatures` / `addFeature` / `updateFeatureGeometry` on the drawing adapter, and it
 * imports nothing from persistence. So undoing a deletion already sent to the server — or
 * already sitting in the outbox — put the feature back ON SCREEN and nowhere else, while
 * the tooltip said, in as many words, "Annuler : suppression". The button promised
 * something the code could not do.
 *
 * ⚠️ The fix is NOT a remote rollback, and that distinction is the whole design: undoing a
 * write that has left is a different feature (it needs a compensating write, an outbox entry
 * to withdraw, a conflict story). What is asked for here is that a submitted operation STOP BEING
 * OFFERED. So it leaves the stack, the button greys out, and the tooltip stops lying.
 */
describe("undo-stack — le scellement des opérations soumises", () => {
    beforeEach(() => {
        clearSelection();
        initUndoStack(_mockAdapter(), _cfg());
        clearHistory();
    });

    it("retire de la pile l'opération soumise, et elle seule", () => {
        pushOperation(_op({ type: "create", terradrawId: "td-1" }));
        pushOperation(
            _op({ type: "move", terradrawId: "td-2", oldGeom: _POINT, newGeom: _POINT2 })
        );

        sealOperations("td-1");

        expect(getUndoDepth()).toBe(1);
        expect(topUndoType()).toBe("move");
    });

    it("scelle TOUTES les opérations portant le même identifiant de dessin", () => {
        pushOperation(
            _op({ type: "move", terradrawId: "td-1", oldGeom: _POINT, newGeom: _POINT2 })
        );
        pushOperation(_op({ type: "vertex-add", terradrawId: "td-1" }));
        pushOperation(_op({ type: "create", terradrawId: "td-9" }));

        sealOperations("td-1");

        expect(getUndoDepth()).toBe(1);
        expect(topUndoType()).toBe("create");
    });

    // A sealed operation must not come back through redo either: "resubmitted by Ctrl+Y"
    // is the same lie under another shortcut.
    it("vide AUSSI la pile de rétablissement de cette opération", () => {
        pushOperation(_op({ type: "create", terradrawId: "td-1" }));
        undo();
        expect(canRedo()).toBe(true);

        sealOperations("td-1");

        expect(canRedo()).toBe(false);
    });

    it("prévient l'interface — le bouton doit se griser sans qu'on y pense", () => {
        const onChange = vi.fn();
        initUndoStack(_mockAdapter(), _cfg(), onChange);
        clearHistory();
        pushOperation(_op({ terradrawId: "td-1" }));
        onChange.mockClear();

        sealOperations("td-1");
        expect(onChange).toHaveBeenCalledTimes(1);
        expect(canUndo()).toBe(false);
    });

    // 🛑 THE COUNTER-PROOF, without which "empty the stack on every save" would pass every
    // test above. Sealing an id nobody pushed must change nothing at all — including not
    // notifying, or the UI would repaint on every unrelated write.
    it("ne touche à rien — et ne notifie pas — pour un identifiant inconnu", () => {
        const onChange = vi.fn();
        initUndoStack(_mockAdapter(), _cfg(), onChange);
        clearHistory();
        pushOperation(_op({ terradrawId: "td-1" }));
        onChange.mockClear();

        sealOperations("td-inconnu");

        expect(getUndoDepth()).toBe(1);
        expect(onChange).not.toHaveBeenCalled();
    });
});

// An abandoned draft drops ITS entries, wherever they sit. Popping the top blindly took
// the wrong entry as soon as another one had been stacked above — and after an undo, the
// abandoned creation waited on the REDO stack, where a redo would have drawn it back.
describe("undo-stack — l'abandon d'un brouillon", () => {
    beforeEach(() => {
        clearSelection();
        initUndoStack(_mockAdapter(), _cfg());
    });

    it("retire les entrées de CE brouillon, et laisse celles des autres", () => {
        pushOperation(_op({ terradrawId: "td-1" }));
        pushOperation(
            _op({ type: "move", terradrawId: "td-2", oldGeom: _POINT, newGeom: _POINT2 })
        );
        discardOperations("td-1");
        expect(getUndoDepth()).toBe(1);
        expect(topUndoType()).toBe("move");
    });

    it("vide aussi la pile de rétablissement : un abandon ne se rétablit pas", () => {
        pushOperation(_op({ terradrawId: "td-1", feature: _POINT }));
        undo();
        expect(getRedoDepth()).toBe(1);
        discardOperations("td-1");
        expect(canRedo()).toBe(false);
    });

    it("ne touche à rien — et ne notifie pas — pour un identifiant inconnu", () => {
        const onChange = vi.fn();
        initUndoStack(_mockAdapter(), _cfg(), onChange);
        pushOperation(_op({ terradrawId: "td-1" }));
        onChange.mockClear();
        discardOperations("td-inconnu");
        expect(getUndoDepth()).toBe(1);
        expect(onChange).not.toHaveBeenCalled();
    });
});
