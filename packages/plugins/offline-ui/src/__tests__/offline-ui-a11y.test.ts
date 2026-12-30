/**
 * The offline panel, read as an assistive technology reads it.
 *
 * ## The defects this pins
 *
 * - The two tabs were two buttons with a class for the active one: nothing said
 *   they were tabs, which one was selected, nor which panel they switched; the arrows did not
 *   move between them.
 * - The accordions (control, status, layers, sync) did not say whether they were open, nor
 *   what they opened.
 * - The progress bar was two coloured `div`s: no role, no value.
 * - A cache cell was a bare glyph — « ✓ », « ✗ », « - » — whose meaning lived in a tooltip a
 *   screen reader does not read on a cell.
 * - The sync status block was a live region holding its own button, its separator « · » was
 *   read out, and its parts ran together without a space (« Rien en attentejamais »).
 */

import { describe, test, expect, beforeEach, afterEach, vi } from "vitest";

import { createFakeInterface } from "@geoleaf/build-config/vitest/fake-interface.mjs";
import { CachePane } from "../ui/cache-button/cache-pane.js";
import { buildStructure } from "../cache/cache-control-dom.js";
import { cleanup, handleLayersToggle, handleStatusToggle } from "../cache/cache-control-events.js";
import { updateProgress, updatePullProgress } from "../cache/cache-control-state.js";
import { renderCacheCell } from "../cache/layer-selector/cache-cell.js";

// The doubles stand in for the core's facades and the package's loosely typed state object.
const G = globalThis as unknown as { GeoLeaf?: any };

// The setup file's global carries the core's `Utils.createElement`, which `$create` delegates
// to: kept, and given back after each case.
let saved: unknown;

function installGeoLeaf(): void {
    saved = G.GeoLeaf;
    G.GeoLeaf = {
        ...(G.GeoLeaf ?? {}),
        UI: createFakeInterface().UI,
        Storage: {
            isPluginLoaded: () => true,
            isAvailable: () => true,
            getSyncStatus: () =>
                Promise.resolve({ pending: 0, quarantined: 0, lastSyncAt: null, online: true }),
        },
    };
}

function makeSelf(): any {
    const self: any = {
        options: {},
        _eventCleanups: [],
        _map: null,
        _container: document.createElement("div"),
        _bodyEl: null,
    };
    self._container.className = "gl-cache-control";
    self._updateStatus = vi.fn().mockResolvedValue(undefined);
    self._populateLayerSelection = vi.fn().mockResolvedValue(undefined);
    self._attachEventListeners = vi.fn();
    self._handleDownload = vi.fn(() => Promise.resolve());
    self._handleClear = vi.fn(() => Promise.resolve());
    self._handleStop = vi.fn();
    return self;
}

let mounted: any = null;

function mount(): any {
    const self = makeSelf();
    mounted = self;
    document.body.appendChild(self._container);
    buildStructure(self);
    return self;
}

beforeEach(() => installGeoLeaf());

afterEach(() => {
    if (mounted) cleanup(mounted);
    mounted = null;
    CachePane.destroy();
    document.getElementById("gl-cache-panel")?.remove();
    document.body.innerHTML = "";
    G.GeoLeaf = saved;
});

describe("offline panel — the tabs", () => {
    function open(): void {
        CachePane._setExportLogic({
            initializeCacheContent: () => {
                const body = document.getElementById("gl-cache-panel-body")!;
                body.innerHTML = '<button type="button" id="first-control">Télécharger</button>';
            },
            initializeExportContent: vi.fn(),
        } as any);
        CachePane.register();
        CachePane.openModal();
    }

    test("a tab list whose selected tab labels the panel", () => {
        open();
        const tabs = [...document.querySelectorAll<HTMLElement>('[role="tab"]')];
        expect(document.querySelector('[role="tablist"]')).not.toBeNull();
        expect(tabs.map((t) => t.getAttribute("aria-selected"))).toEqual(["true", "false"]);
        expect(tabs.map((t) => t.tabIndex)).toEqual([0, -1]);
        const panel = document.getElementById("gl-cache-panel-body")!;
        expect(panel.getAttribute("role")).toBe("tabpanel");
        expect(panel.getAttribute("aria-labelledby")).toBe(tabs[0]!.id);
        // NVDA reads each list of a panel being built, from the tab that controls it.
        expect(tabs[0]!.hasAttribute("aria-controls")).toBe(false);
    });

    test("the arrows move to the other tab and select it", () => {
        open();
        const [importTab, exportTab] = [
            ...document.querySelectorAll<HTMLElement>('[role="tab"]'),
        ] as [HTMLElement, HTMLElement];
        importTab.focus();
        importTab.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
        expect(document.activeElement).toBe(exportTab);
        expect(exportTab.getAttribute("aria-selected")).toBe("true");
        expect(importTab.tabIndex).toBe(-1);
        expect(
            document.getElementById("gl-cache-panel-body")!.getAttribute("aria-labelledby")
        ).toBe(exportTab.id);
    });
});

describe("offline panel — accordions and progress", () => {
    test("each accordion says whether it is open, and what it opens", () => {
        const self = mount();
        const toggles = [self._statusToggleBtn, self._layersToggleBtn] as HTMLElement[];
        for (const btn of toggles) {
            expect(btn.getAttribute("aria-expanded")).toBe("true");
            expect(document.getElementById(btn.getAttribute("aria-controls")!)).not.toBeNull();
        }
        handleStatusToggle(self);
        handleLayersToggle(self);
        expect(toggles.map((b) => b.getAttribute("aria-expanded"))).toEqual(["false", "false"]);
    });

    test("the progress bar is a progressbar, named by its text, with a value", () => {
        const self = mount();
        const bar = document.querySelector<HTMLElement>('[role="progressbar"]')!;
        expect(bar).not.toBeNull();
        expect(bar.getAttribute("aria-valuemin")).toBe("0");
        expect(bar.getAttribute("aria-valuemax")).toBe("100");
        expect(document.getElementById(bar.getAttribute("aria-labelledby")!)).toBe(
            self._progressText
        );
        updateProgress(self, { current: 1, total: 4 });
        expect(bar.getAttribute("aria-valuenow")).toBe("25");
    });

    test("a pull of unknown total leaves the bar without a value", () => {
        const self = mount();
        const bar = document.querySelector<HTMLElement>('[role="progressbar"]')!;
        updateProgress(self, { current: 1, total: 2 });
        updatePullProgress(self, { layerId: "a", current: 30, total: 30, totalIsKnown: false });
        expect(bar.hasAttribute("aria-valuenow")).toBe(false);
    });
});

describe("offline panel — what is said, and what is not", () => {
    test("a cache cell says its state in words; its glyph is hidden", () => {
        const cell = document.createElement("td");
        renderCacheCell(cell, "missing", "Non mise en cache");
        const glyph = cell.querySelector(".gl-cache-layers__status")!;
        expect(glyph.getAttribute("aria-hidden")).toBe("true");
        expect(cell.querySelector(".gl-cache-sr-only")?.textContent).toBe("Non mise en cache");
    });

    test("the sync status is no live region, and its separator is not read", () => {
        const self = mount();
        const block = self._bodyEl.querySelector(".gl-cache-sync-status") as HTMLElement;
        // Said by the shared region when it changes: NVDA joins the parts of a live one.
        expect(block.querySelector('[role="status"], [aria-live]')).toBeNull();
        expect(block.querySelector(".gl-cache-sync-status__sep")!.getAttribute("aria-hidden")).toBe(
            "true"
        );
        // Read in its place, the block needs a space between its parts, which ran together.
        const text = block.querySelector(".gl-cache-sync-status__text")!;
        const spaces = [...text.childNodes].filter((n) => n.nodeType === Node.TEXT_NODE);
        expect(spaces.length).toBe(text.children.length - 1);
    });
});
