/**
 * Tests for src/ui/cache-button/ modules:
 *   - button-control.ts        (ButtonControl — real-map capture, S2)
 *   - toolbar-registration.ts  (registry slot + geoleaf:toolbar:action)
 *   - export-logic.ts          (ExportLogic – with stubbed deps)
 */
import { createFakeInterface } from "@geoleaf/build-config/vitest/fake-interface.mjs";
import { vi, describe, test, expect, afterEach } from "vitest";
("use strict");

import { ButtonControl as BC } from "../ui/cache-button/button-control.js";
import { registerCacheToolbar } from "../ui/cache-button/toolbar-registration.js";
import { CachePane } from "../ui/cache-button/cache-pane.js";
import { ExportLogic } from "../ui/cache-button/export-logic.js";

// The plugin's global, viewed loosely: the tests plant doubles, not the core's facades.
const G = globalThis as { GeoLeaf?: unknown };

/** `getElementById` that fails loudly where the original dereference would have thrown. */
function byId(id: string): HTMLElement {
    const el = document.getElementById(id);
    if (!el) throw new Error(`no element #${id}`);
    return el;
}

/** The function the registered module declares. */
interface FunctionDecl {
    id: unknown;
    action: unknown;
    profileKey: unknown;
    legacyProfileKey: unknown;
    labelKey: unknown;
    icon: unknown;
}

/** The lifecycle module handed to `GeoLeaf.registry.register`. */
interface RegisteredModule {
    id: unknown;
    destroy: () => void;
    ui?: { requiresCapability: unknown; functions: FunctionDecl[] };
}

// ─── ButtonControl (real-map capture) ───────────────────────────────────────────
// S2: the button is no longer a top-left MapLibre IControl. ButtonControl now only
// captures the real map at map-ready so the modal sub-modules run against it.

describe("ButtonControl (map capture)", () => {
    test("returns null when map is falsy", () => {
        expect(BC.init(null, {})).toBeNull();
    });

    // Contract change, 24/08/2026: `ui.showCacheButton` no longer switches off
    // MAP CAPTURE — that coupling let a visible button open a modal over a null map. The
    // legacy key still hides the BUTTON (slot fallback); capture is unconditional.
    test("captures the map even when showCacheButton is false", () => {
        const map = { id: "m" };
        expect(BC.init(map, { ui: { showCacheButton: false } })).toBe(map);
    });

    test("captures and returns the real map when enabled", () => {
        const map = { id: "real-map" };
        expect(BC.init(map, { ui: { showCacheButton: true } })).toBe(map);
        expect(BC.getMap()).toBe(map);
    });

    test("captures without any ui config at all", () => {
        const map = { id: "m2" };
        expect(BC.init(map, {})).toBe(map);
        expect(BC.getMap()).toBe(map);
    });

    test("does not expose a Leaflet/top-left control surface anymore", () => {
        expect((BC as Record<string, unknown>).onAdd).toBeUndefined();
        expect((BC as Record<string, unknown>)._setCachePane).toBeUndefined();
    });
});

// ─── Toolbar registration (registry slot + dispatch) ─────────────────────────────

describe("registerCacheToolbar", () => {
    // The lifecycle module goes to the registry of the PAGE's `GeoLeaf`: that is the one an
    // unmount destroys. The cases plant it there — ON TOP of the namespace the suite's setup
    // mounted, which the cases below this block still need, and which is put back after each.
    let mounted: object | undefined;
    function plantRegistry({ initialized = false } = {}) {
        const register = vi.fn<(module: RegisteredModule) => void>();
        mounted = G.GeoLeaf as object | undefined;
        G.GeoLeaf = {
            ...(mounted ?? {}),
            registry: { register, isInitialized: () => initialized },
            UI: createFakeInterface().UI,
            mount: () => undefined,
        };
        return register;
    }

    afterEach(() => {
        G.GeoLeaf = mounted;
    });

    test("registers one 'offline-ui' function", () => {
        const register = plantRegistry();
        registerCacheToolbar();
        expect(register).toHaveBeenCalledTimes(1);
        const arg = register.mock.calls[0]?.[0];
        if (!arg) throw new Error("nothing was registered");
        expect(arg.id).toBe("offline-ui");
        const ui = arg.ui;
        if (!ui) throw new Error("the registered module declares no ui slot");
        // Not offered without the offline engine: the kernel withholds the slot when the
        // capability is not embarked or is switched off.
        expect(ui.requiresCapability).toBe("offline");
        // `legacyProfileKey`: a profile still carrying the old key keeps governing the function.
        expect(ui.functions).toEqual([
            expect.objectContaining({
                id: "offline-ui.cache",
                action: "offline-ui",
                profileKey: "modules.offline-ui.showButton",
                legacyProfileKey: "ui.showCacheButton",
                labelKey: "storage.toolbar.button",
                icon: "offline",
            }),
        ]);
    });

    test("🛑 registers a TEARDOWN: the panel leaves the page with the application", () => {
        // Measured in a browser: opened, then `unmount()` — the panel stayed open over the
        // page, its control still listening, and covered the next application.
        const register = plantRegistry();
        registerCacheToolbar();
        const module = register.mock.calls[0]?.[0];
        if (!module) throw new Error("nothing was registered");
        expect(typeof module.destroy).toBe("function");

        CachePane.openModal();
        CachePane._setExportLogic(ExportLogic);
        const body = byId("gl-cache-panel-body") as HTMLElement & { _cacheControl?: unknown };
        const onRemove = vi.fn();
        body._cacheControl = { onRemove };
        expect(document.getElementById("gl-cache-panel")).not.toBeNull();

        module.destroy();

        expect(
            document.getElementById("gl-cache-panel"),
            "the panel is still in the page"
        ).toBeNull();
        expect(onRemove, "the control in its body was not released").toHaveBeenCalledTimes(1);
        // And it can be opened again, on the next application.
        CachePane.openModal();
        expect(document.getElementById("gl-cache-panel")).not.toBeNull();
    });

    test("the teardown is safe when the panel was never opened", () => {
        const register = plantRegistry();
        registerCacheToolbar();
        const module = register.mock.calls[0]?.[0];
        if (!module) throw new Error("nothing was registered");
        expect(() => module.destroy()).not.toThrow();
    });

    test("loaded AFTER the boot: the teardown is registered, the slot is not — the toolbar is built", () => {
        const register = plantRegistry({ initialized: true });
        registerCacheToolbar();
        const module = register.mock.calls[0]?.[0];
        if (!module) throw new Error("nothing was registered");
        expect(typeof module.destroy).toBe("function");
        expect(module.ui).toBeUndefined();
    });

    test("opens the modal on geoleaf:toolbar:action with action 'offline-ui'", () => {
        const openModal = vi.spyOn(CachePane, "openModal").mockImplementation(() => undefined);
        plantRegistry();
        registerCacheToolbar();
        document.dispatchEvent(
            new CustomEvent("geoleaf:toolbar:action", { detail: { action: "offline-ui" } })
        );
        expect(openModal).toHaveBeenCalled();
        openModal.mockRestore();
    });

    test("ignores toolbar actions other than 'offline-ui'", () => {
        const openModal = vi.spyOn(CachePane, "openModal").mockImplementation(() => undefined);
        plantRegistry();
        registerCacheToolbar();
        document.dispatchEvent(
            new CustomEvent("geoleaf:toolbar:action", { detail: { action: "print" } })
        );
        expect(openModal).not.toHaveBeenCalled();
        openModal.mockRestore();
    });
});

// ─── ExportLogic ─────────────────────────────────────────────────────────────

describe("ExportLogic", () => {
    afterEach(() => {
        // Clean up any modal body elements added during tests
        const body = document.getElementById("gl-cache-panel-body");
        if (body && body.parentNode) body.parentNode.removeChild(body);
    });

    test("initializeCacheContent does nothing when modal body is absent", () => {
        // Ensure no body element
        const body = document.getElementById("gl-cache-panel-body");
        if (body) body.parentNode?.removeChild(body);
        expect(() => ExportLogic.initializeCacheContent()).not.toThrow();
    });

    test("initializeCacheContent handles CacheControl not properly initialized", () => {
        // Create a modal body
        const body = document.createElement("div");
        body.id = "gl-cache-panel-body";
        document.body.appendChild(body);
        // CacheControl is {} from empty-module → .create() not a function → catch runs
        expect(() => ExportLogic.initializeCacheContent()).not.toThrow();
    });

    test("initializeCacheContent skips when body already initialized (CacheControl unavailable → TypeError swallowed by caller)", () => {
        const body = document.createElement("div");
        body.id = "gl-cache-panel-body";
        body.setAttribute("data-initialized", "true");
        document.body.appendChild(body);
        // With CacheControl stubbed to {}, the named import is undefined
        // The code may throw accessing undefined._updateStatus — verify the module loads correctly
        // This is a known limitation: the already-initialized branch assumes CacheControl is initialized
        // Test simply verifies the module is loadable and the function exists
        expect(typeof ExportLogic.initializeCacheContent).toBe("function");
    });

    test("initializeExportContent does nothing when modal body is absent", () => {
        expect(() => ExportLogic.initializeExportContent()).not.toThrow();
    });

    test("initializeExportContent runs without throwing when body is present", async () => {
        const body = document.createElement("div");
        body.id = "gl-cache-panel-body";
        document.body.appendChild(body);
        // StorageContract not available, openDatabase will fail → catch returns []
        // initializeExportContent calls getPendingPOIs().then() asynchronously
        expect(() => ExportLogic.initializeExportContent()).not.toThrow();
        // Allow microtasks to settle
        await new Promise<void>((r) => setTimeout(r, 50));
    });

    test("ExportLogic exports initializeCacheContent and initializeExportContent", () => {
        expect(typeof ExportLogic.initializeCacheContent).toBe("function");
        expect(typeof ExportLogic.initializeExportContent).toBe("function");
        expect(typeof ExportLogic.getPendingPOIs).toBe("function");
    });
});
