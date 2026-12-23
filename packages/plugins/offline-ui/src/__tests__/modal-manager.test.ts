/**
 * Unit tests — `ui/cache-button/modal-manager.ts`, branch coverage.
 *
 * File at 61% branches: modal structure, tabs, focus-trap, closing. Everything
 * is DOM + mocks (`$create`, `createFocusTrap`, `events` via `GeoLeaf.Utils`).
 * We cover opening (creation vs reuse), tab navigation (import/export, and the
 * absent `_ExportLogic` guard), closing (overlay, cross, Escape) and
 * `destroy`.
 */
import { vi, describe, test, expect, beforeEach, afterEach, type Mock } from "vitest";

import { ModalManager } from "../ui/cache-button/modal-manager.js";

// The plugin's global, viewed loosely: the tests plant doubles, not the core's facades.
const G = globalThis as { GeoLeaf?: unknown };

/** `getElementById` that fails loudly where the original dereference would have thrown. */
function byId(id: string): HTMLElement {
    const el = document.getElementById(id);
    if (!el) throw new Error(`no element #${id}`);
    return el;
}

/** `querySelector` that fails loudly where the original dereference would have thrown. */
function $(selector: string, root: ParentNode = document): HTMLElement {
    const el = root.querySelector<HTMLElement>(selector);
    if (!el) throw new Error(`nothing matches ${selector}`);
    return el;
}

let exportLogic: { initializeCacheContent: Mock; initializeExportContent: Mock };

beforeEach(() => {
    G.GeoLeaf = G.GeoLeaf || {};
    exportLogic = { initializeCacheContent: vi.fn(), initializeExportContent: vi.fn() };
    ModalManager._setExportLogic(exportLogic);
    ModalManager._eventCleanups = [];
    ModalManager._trap = null;
});

afterEach(() => {
    document.getElementById("gl-cache-modal")?.remove();
    vi.restoreAllMocks();
});

describe("openModal / createModal", () => {
    test("crée le modal, l'affiche, active le focus-trap et initialise le contenu", () => {
        ModalManager.openModal();

        const modal = document.getElementById("gl-cache-modal");
        expect(modal).toBeTruthy();
        if (!modal) throw new Error("no #gl-cache-modal");
        expect(modal.style.display).toBe("flex");
        expect(modal.querySelector(".gl-cache-modal__tabs")).toBeTruthy();
        expect(modal.querySelector("#gl-cache-modal-body")).toBeTruthy();
        expect(exportLogic.initializeCacheContent).toHaveBeenCalled();
    });

    test("🛑 la fenêtre se dit fenêtre modale, et porte le nom de son titre", () => {
        // Neither `role="dialog"`, nor `aria-modal`, nor a name: a screen reader announced a
        // group of controls, with nothing to say it was a window nor which one.
        ModalManager.openModal();

        const dialog = document.querySelector("#gl-cache-modal [role='dialog']");
        expect(dialog).toBeTruthy();
        if (!dialog) throw new Error("no dialog");
        expect(dialog.getAttribute("aria-modal")).toBe("true");
        const titleId = dialog.getAttribute("aria-labelledby");
        expect(titleId).toBeTruthy();
        if (!titleId) throw new Error("no aria-labelledby");
        const title = document.getElementById(titleId);
        expect(title?.classList.contains("gl-cache-modal__title")).toBe(true);
        expect(dialog.contains(title)).toBe(true);
        if (!title) throw new Error("no title element");
        expect(title.querySelector("[aria-hidden='true']")?.textContent).toBe("💾");
    });

    test("réutilise le modal existant au second appel (pas de doublon)", () => {
        ModalManager.openModal();
        ModalManager.openModal();
        expect(document.querySelectorAll("#gl-cache-modal").length).toBe(1);
    });
});

describe("openModal({ mode })", () => {
    test("par défaut, la fenêtre complète : onglets visibles, corps construit en « full »", () => {
        ModalManager.openModal();
        const modal = byId("gl-cache-modal");
        expect(modal.getAttribute("data-mode")).toBe("full");
        expect($(".gl-cache-modal__tabs", modal).hidden).toBe(false);
        expect(exportLogic.initializeCacheContent).toHaveBeenLastCalledWith("full");
    });

    test("« simple » : la fenêtre de terrain, sans les onglets Import / Export", () => {
        ModalManager.openModal({ mode: "simple" });
        const modal = byId("gl-cache-modal");
        expect(modal.getAttribute("data-mode")).toBe("simple");
        expect($(".gl-cache-modal__tabs", modal).hidden).toBe(true);
        expect(exportLogic.initializeCacheContent).toHaveBeenLastCalledWith("simple");
    });

    test("revenue en complet après Export, la fenêtre rouvre sur l'onglet Import", () => {
        ModalManager.openModal();
        ModalManager.switchTab("export");
        ModalManager.openModal({ mode: "simple" });
        ModalManager.openModal({ mode: "full" });
        const active = $(".gl-cache-modal__tab--active");
        expect(active.dataset.tab).toBe("import");
        expect($(".gl-cache-modal__tabs").hidden).toBe(false);
    });

    test("un mode inconnu est averti et ouvre la fenêtre complète", () => {
        const warn = vi.fn();
        const gl = G.GeoLeaf as Record<string, unknown>;
        gl.Log = { ...((gl.Log as object | undefined) ?? {}), warn, info: vi.fn() };
        // An unknown mode, on purpose: the type only admits the two real ones.
        ModalManager.openModal({ mode: "terrain" as never });
        expect(exportLogic.initializeCacheContent).toHaveBeenLastCalledWith("full");
        expect(warn.mock.calls.some((c) => String(c[0]).includes("terrain"))).toBe(true);
    });
});

describe("fermeture", () => {
    test("clic sur la croix ferme le modal", () => {
        ModalManager.openModal();
        $(".gl-cache-modal__close").click();
        expect(byId("gl-cache-modal").style.display).toBe("none");
    });

    test("clic sur l'overlay ferme le modal", () => {
        ModalManager.openModal();
        $(".gl-cache-modal__overlay").click();
        expect(byId("gl-cache-modal").style.display).toBe("none");
    });

    test("touche Échap ferme le modal quand il est ouvert", () => {
        ModalManager.openModal();
        document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
        expect(byId("gl-cache-modal").style.display).toBe("none");
    });

    test("closeModal sans modal → no-op", () => {
        expect(() => ModalManager.closeModal()).not.toThrow();
    });
});

describe("switchTab", () => {
    test("onglet « import » → active l'onglet et initialise le cache", () => {
        ModalManager.openModal();
        ModalManager.switchTab("import");
        const importTab = $('[data-tab="import"]');
        expect(importTab.classList.contains("gl-cache-modal__tab--active")).toBe(true);
        expect(exportLogic.initializeCacheContent).toHaveBeenCalled();
    });

    test("onglet « export » → active l'onglet et initialise l'export", () => {
        ModalManager.openModal();
        ModalManager.switchTab("export");
        const exportTab = $('[data-tab="export"]');
        expect(exportTab.classList.contains("gl-cache-modal__tab--active")).toBe(true);
        expect(exportLogic.initializeExportContent).toHaveBeenCalled();
    });

    test("le clic sur l'onglet export bascule via le handler câblé", () => {
        ModalManager.openModal();
        $('[data-tab="export"]').click();
        expect(exportLogic.initializeExportContent).toHaveBeenCalled();
    });

    test("sans _ExportLogic → journalise et sort", () => {
        ModalManager.openModal();
        // Absent on purpose: the branch under test is the one the type rules out.
        ModalManager._setExportLogic(null as never);
        expect(() => ModalManager.switchTab("import")).not.toThrow();
    });
});

describe("destroy", () => {
    test("exécute les cleanups enregistrés et retire le modal du DOM", () => {
        ModalManager.openModal();
        const cleanup = vi.fn();
        // A non-function entry on purpose: `destroy` must skip it.
        ModalManager._eventCleanups = [cleanup, "not-a-fn" as never];

        ModalManager.destroy();

        expect(cleanup).toHaveBeenCalled();
        expect(document.getElementById("gl-cache-modal")).toBeNull();
        expect(ModalManager._eventCleanups).toHaveLength(0);
    });

    test("sans cleanups ni modal → ne jette pas", () => {
        ModalManager._eventCleanups = [];
        expect(() => ModalManager.destroy()).not.toThrow();
    });
});
