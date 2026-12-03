/**
 * Unit tests — `ui/cache-button/modal-manager.ts`, branch coverage.
 *
 * File at 61% branches: modal structure, tabs, focus-trap, closing. Everything
 * is DOM + mocks (`$create`, `createFocusTrap`, `events` via `GeoLeaf.Utils`).
 * We cover opening (creation vs reuse), tab navigation (import/export, and the
 * absent `_ExportLogic` guard), closing (overlay, cross, Escape) and
 * `destroy`.
 */
import { vi, describe, test, expect, beforeEach, afterEach } from "vitest";

import { ModalManager } from "../ui/cache-button/modal-manager.js";

let exportLogic;

beforeEach(() => {
    globalThis.GeoLeaf = globalThis.GeoLeaf || {};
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
        expect(dialog.getAttribute("aria-modal")).toBe("true");
        const titleId = dialog.getAttribute("aria-labelledby");
        expect(titleId).toBeTruthy();
        const title = document.getElementById(titleId);
        expect(title?.classList.contains("gl-cache-modal__title")).toBe(true);
        expect(dialog.contains(title)).toBe(true);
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
        const modal = document.getElementById("gl-cache-modal");
        expect(modal.getAttribute("data-mode")).toBe("full");
        expect(modal.querySelector(".gl-cache-modal__tabs").hidden).toBe(false);
        expect(exportLogic.initializeCacheContent).toHaveBeenLastCalledWith("full");
    });

    test("« simple » : la fenêtre de terrain, sans les onglets Import / Export", () => {
        ModalManager.openModal({ mode: "simple" });
        const modal = document.getElementById("gl-cache-modal");
        expect(modal.getAttribute("data-mode")).toBe("simple");
        expect(modal.querySelector(".gl-cache-modal__tabs").hidden).toBe(true);
        expect(exportLogic.initializeCacheContent).toHaveBeenLastCalledWith("simple");
    });

    test("revenue en complet après Export, la fenêtre rouvre sur l'onglet Import", () => {
        ModalManager.openModal();
        ModalManager.switchTab("export");
        ModalManager.openModal({ mode: "simple" });
        ModalManager.openModal({ mode: "full" });
        const active = document.querySelector(".gl-cache-modal__tab--active");
        expect(active.dataset.tab).toBe("import");
        expect(document.querySelector(".gl-cache-modal__tabs").hidden).toBe(false);
    });

    test("un mode inconnu est averti et ouvre la fenêtre complète", () => {
        const warn = vi.fn();
        globalThis.GeoLeaf.Log = { ...(globalThis.GeoLeaf.Log ?? {}), warn, info: vi.fn() };
        ModalManager.openModal({ mode: "terrain" });
        expect(exportLogic.initializeCacheContent).toHaveBeenLastCalledWith("full");
        expect(warn.mock.calls.some((c) => String(c[0]).includes("terrain"))).toBe(true);
    });
});

describe("fermeture", () => {
    test("clic sur la croix ferme le modal", () => {
        ModalManager.openModal();
        document.querySelector(".gl-cache-modal__close").click();
        expect(document.getElementById("gl-cache-modal").style.display).toBe("none");
    });

    test("clic sur l'overlay ferme le modal", () => {
        ModalManager.openModal();
        document.querySelector(".gl-cache-modal__overlay").click();
        expect(document.getElementById("gl-cache-modal").style.display).toBe("none");
    });

    test("touche Échap ferme le modal quand il est ouvert", () => {
        ModalManager.openModal();
        document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
        expect(document.getElementById("gl-cache-modal").style.display).toBe("none");
    });

    test("closeModal sans modal → no-op", () => {
        expect(() => ModalManager.closeModal()).not.toThrow();
    });
});

describe("switchTab", () => {
    test("onglet « import » → active l'onglet et initialise le cache", () => {
        ModalManager.openModal();
        ModalManager.switchTab("import");
        const importTab = document.querySelector('[data-tab="import"]');
        expect(importTab.classList.contains("gl-cache-modal__tab--active")).toBe(true);
        expect(exportLogic.initializeCacheContent).toHaveBeenCalled();
    });

    test("onglet « export » → active l'onglet et initialise l'export", () => {
        ModalManager.openModal();
        ModalManager.switchTab("export");
        const exportTab = document.querySelector('[data-tab="export"]');
        expect(exportTab.classList.contains("gl-cache-modal__tab--active")).toBe(true);
        expect(exportLogic.initializeExportContent).toHaveBeenCalled();
    });

    test("le clic sur l'onglet export bascule via le handler câblé", () => {
        ModalManager.openModal();
        document.querySelector('[data-tab="export"]').click();
        expect(exportLogic.initializeExportContent).toHaveBeenCalled();
    });

    test("sans _ExportLogic → journalise et sort", () => {
        ModalManager.openModal();
        ModalManager._setExportLogic(null);
        expect(() => ModalManager.switchTab("import")).not.toThrow();
    });
});

describe("destroy", () => {
    test("exécute les cleanups enregistrés et retire le modal du DOM", () => {
        ModalManager.openModal();
        const cleanup = vi.fn();
        ModalManager._eventCleanups = [cleanup, "not-a-fn"];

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
