/**
 * `ui/cache-button/cache-pane.ts` — the offline panel: its opening in each mode, its two tabs,
 * its closing, and what it keeps from one opening to the next.
 */
import { vi, describe, test, expect, beforeEach, afterEach, type Mock } from "vitest";

import { createFakeInterface } from "@geoleaf/build-config/vitest/fake-interface.mjs";
import { CachePane } from "../ui/cache-button/cache-pane.js";

// The plugin's global, viewed loosely: the tests plant doubles, not the core's facades.
const G = globalThis as { GeoLeaf?: unknown };
const PANE = "offline-ui.cache";

/** `querySelector` that fails loudly where the original dereference would have thrown. */
function $(selector: string, root: ParentNode = document): HTMLElement {
    const el = root.querySelector<HTMLElement>(selector);
    if (!el) throw new Error(`nothing matches ${selector}`);
    return el;
}

let page: ReturnType<typeof createFakeInterface>;
let saved: unknown;
let warn: Mock;
let exportLogic: {
    initializeCacheContent: Mock;
    initializeExportContent: Mock;
    releaseCacheContent: Mock;
};

beforeEach(() => {
    saved = G.GeoLeaf;
    page = createFakeInterface();
    warn = vi.fn();
    G.GeoLeaf = {
        ...((saved as object | undefined) ?? {}),
        UI: page.UI,
        Log: { warn, info: vi.fn(), debug: vi.fn(), error: vi.fn() },
    };
    exportLogic = {
        initializeCacheContent: vi.fn(),
        initializeExportContent: vi.fn(),
        releaseCacheContent: vi.fn(),
    };
    CachePane._setExportLogic(exportLogic);
    CachePane.register();
});

afterEach(() => {
    CachePane.destroy();
    G.GeoLeaf = saved;
});

describe("openModal", () => {
    test("shows the panel in the interface, on its first tab, whole", () => {
        CachePane.openModal();
        expect(page.UI.getOpenPanel()).toBe(PANE);
        const panel = $(".gl-cache-panel", page.holder);
        expect(panel.getAttribute("data-mode")).toBe("full");
        expect($(".gl-cache-panel__tabs", panel).hidden).toBe(false);
        expect($(".gl-cache-panel__tab--active", panel).dataset.tab).toBe("import");
        expect(exportLogic.initializeCacheContent).toHaveBeenLastCalledWith("full");
    });

    test("the menu opens it whole, even after a field opening", () => {
        CachePane.openModal({ mode: "simple" });
        CachePane.closeModal();
        page.UI.openPane(PANE);
        expect(exportLogic.initializeCacheContent).toHaveBeenLastCalledWith("full");
    });

    test("« simple »: the field panel, without the tabs", () => {
        CachePane.openModal({ mode: "simple" });
        const panel = $(".gl-cache-panel");
        expect(panel.getAttribute("data-mode")).toBe("simple");
        expect($(".gl-cache-panel__tabs", panel).hidden).toBe(true);
        expect(exportLogic.initializeCacheContent).toHaveBeenLastCalledWith("simple");
    });

    test("already shown, it changes mode in place and goes back to its first tab", () => {
        CachePane.openModal();
        CachePane.switchTab("export");
        CachePane.openModal({ mode: "simple" });
        CachePane.openModal({ mode: "full" });
        expect($(".gl-cache-panel__tab--active").dataset.tab).toBe("import");
        expect($(".gl-cache-panel__tabs").hidden).toBe(false);
        expect(document.querySelectorAll(".gl-cache-panel")).toHaveLength(1);
    });

    test("an unknown mode is warned about and opens the whole panel", () => {
        // On purpose: the type only admits the two real ones.
        CachePane.openModal({ mode: "terrain" as never });
        expect(exportLogic.initializeCacheContent).toHaveBeenLastCalledWith("full");
        expect(warn.mock.calls.some((c) => String(c[0]).includes("terrain"))).toBe(true);
    });

    test("without an interface, it says so and does not throw", () => {
        G.GeoLeaf = { Log: { warn, info: vi.fn(), debug: vi.fn(), error: vi.fn() } };
        expect(() => CachePane.openModal()).not.toThrow();
        expect(warn).toHaveBeenCalled();
    });
});

describe("closing", () => {
    test("🛑 the panel stays in the page: a download goes on writing its progress in it", () => {
        CachePane.openModal();
        const panel = $(".gl-cache-panel");
        CachePane.closeModal();
        expect(page.UI.getOpenPanel()).toBeNull();
        expect(panel.isConnected).toBe(true);
        expect(exportLogic.releaseCacheContent).not.toHaveBeenCalled();
        CachePane.openModal();
        expect($(".gl-cache-panel")).toBe(panel);
    });

    test("destroy releases the control while its body is in the page, then removes the panel", () => {
        CachePane.openModal();
        let wasThere = false;
        exportLogic.releaseCacheContent.mockImplementation(() => {
            wasThere = document.getElementById("gl-cache-panel-body") !== null;
        });
        CachePane.destroy();
        expect(wasThere).toBe(true);
        expect(document.querySelector(".gl-cache-panel")).toBeNull();
    });

    test("closing or destroying a panel never opened does not throw", () => {
        expect(() => CachePane.closeModal()).not.toThrow();
        expect(() => CachePane.destroy()).not.toThrow();
    });
});

describe("switchTab", () => {
    test("each tab fills the body with its own content", () => {
        CachePane.openModal();
        $('[data-tab="export"]').click();
        expect($(".gl-cache-panel__tab--active").dataset.tab).toBe("export");
        expect(exportLogic.initializeExportContent).toHaveBeenCalledTimes(1);
        exportLogic.initializeCacheContent.mockClear();
        $('[data-tab="import"]').click();
        expect($(".gl-cache-panel__tab--active").dataset.tab).toBe("import");
        expect(exportLogic.initializeCacheContent).toHaveBeenCalledTimes(1);
    });
});
