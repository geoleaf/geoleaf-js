/**
 * layer-manager/attach-toggle.ts branch coverage
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("../../src/utils/log/index.ts", () => ({
    Log: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));

// GeoJSONCore mock — controlled per test
const mockGetLayerById = vi.fn();
const mockShowLayer = vi.fn();
const mockHideLayer = vi.fn();
vi.mock("../../src/kernel/geojson/core.js", () => ({
    GeoJSONCore: {
        getLayerById: (...args: unknown[]) => mockGetLayerById(...args),
        showLayer: (...args: unknown[]) => mockShowLayer(...args),
        hideLayer: (...args: unknown[]) => mockHideLayer(...args),
    },
}));

// ThemeApplierCore mock — controlled per test
const mockLoadLayerFromProfile = vi.fn();
vi.mock("../../src/kernel/themes/theme-applier/core.js", () => ({
    ThemeApplierCore: {
        _loadLayerFromProfile: (...args: unknown[]) => mockLoadLayerFromProfile(...args),
    },
}));

// The user-facing notification — asserted, not only the console line.
const mockNotify = vi.fn();
vi.mock("../../src/utils/notify/notify.primitive.js", () => ({
    notifyPrimitive: { notify: (...args: unknown[]) => mockNotify(...args) },
}));

// The polite live region: a lazy load is said when it starts and when it ends.
const mockAnnounce = vi.fn<(message: string, options?: { key?: string }) => void>();
vi.mock("../../src/kernel/shared/live-announcer.js", () => ({
    announce: (...args: Parameters<typeof mockAnnounce>) => mockAnnounce(...args),
}));

// Capture the Log mock instance (same object used by attach-toggle.ts before any resetModules)
import { Log as TopLog } from "../../src/utils/log/index.js";

import { attachToggleHandler } from "../../src/kernel/layer-manager/attach-toggle.js";

/** The button with the two guard flags `attach-toggle.ts` stores on it. */
type ToggleBtn = HTMLButtonElement & { _toggleHandlerAttached?: boolean; _isToggling?: boolean };

/** Returns the `i`-th recorded `announce` call, throwing like the bare index would. */
function announceCall(i: number): Parameters<typeof mockAnnounce> {
    const call = mockAnnounce.mock.calls[i];
    if (!call) throw new TypeError(`announce call #${i} was not recorded`);
    return call;
}

function makeToggleBtn(): ToggleBtn {
    const btn = document.createElement("button");
    document.body.appendChild(btn);
    return btn;
}

function cleanup(btn: HTMLElement) {
    if (btn.parentNode) btn.parentNode.removeChild(btn);
}

describe("layer-manager/attach-toggle — branch coverage", () => {
    beforeEach(() => {
        mockGetLayerById.mockReset();
        mockShowLayer.mockReset();
        mockHideLayer.mockReset();
        mockLoadLayerFromProfile.mockReset();
        mockNotify.mockReset();
    });

    // ── Guard: already attached ───────────────────────────────────────────
    it("does not attach handler twice if _toggleHandlerAttached is already true", () => {
        const btn = makeToggleBtn();
        btn._toggleHandlerAttached = true;
        const checkVis = vi.fn();
        attachToggleHandler(btn, "lyr1", checkVis);
        // Click should not trigger anything since we're using the native addEventListener path
        // but the guard should have returned early
        btn.click();
        expect(checkVis).not.toHaveBeenCalled();
        cleanup(btn);
    });

    // ── _isToggling guard ─────────────────────────────────────────────────
    it("blocks double toggle when _isToggling is true", () => {
        const btn = makeToggleBtn();
        mockGetLayerById.mockReturnValue({ id: "lyr2", layer: {} });
        const checkVis = vi.fn().mockReturnValue(true);
        attachToggleHandler(btn, "lyr2", checkVis);
        btn._isToggling = true; // simulate mid-toggle
        btn.click();
        expect(mockHideLayer).not.toHaveBeenCalled();
        cleanup(btn);
    });

    // ── itemId or GeoJSONCore absent ──────────────────────────────────────
    it("returns early when itemId is empty string", () => {
        const btn = makeToggleBtn();
        attachToggleHandler(btn, "", vi.fn());
        btn.click();
        expect(mockGetLayerById).not.toHaveBeenCalled();
        cleanup(btn);
    });

    // ── toggles to hide when layer is currently visible ───────────────────
    it("hides layer and updates classes when isCurrentlyVisible=true", () => {
        const btn = makeToggleBtn();
        btn.setAttribute("aria-pressed", "true");
        mockGetLayerById.mockReturnValue({ id: "lyrHide" });
        const checkVis = vi.fn().mockReturnValue(true);
        attachToggleHandler(btn, "lyrHide", checkVis);
        btn.click();
        expect(mockHideLayer).toHaveBeenCalledWith("lyrHide");
        expect(btn.getAttribute("aria-pressed")).toBe("false");
        expect(btn.classList.contains("gl-layer-manager__item-toggle--on")).toBe(false);
        cleanup(btn);
    });

    // ── toggles to show when layer is currently hidden ────────────────────
    it("shows layer and updates classes when isCurrentlyVisible=false", () => {
        const btn = makeToggleBtn();
        btn.setAttribute("aria-pressed", "false");
        const fakeLayerData = { id: "lyrShow" };
        mockGetLayerById.mockReturnValue(fakeLayerData);
        const checkVis = vi.fn().mockReturnValue(false);
        attachToggleHandler(btn, "lyrShow", checkVis);
        btn.click();
        expect(mockShowLayer).toHaveBeenCalledWith("lyrShow");
        expect(btn.getAttribute("aria-pressed")).toBe("true");
        cleanup(btn);
    });

    // ── layerItem class manipulation on hide ──────────────────────────────
    it.each(["lyrItemHide", "parcs\\nord"])("adds gl-layer--hidden to the row of %s", (layerId) => {
        const btn = makeToggleBtn();
        const layerItem = document.createElement("div");
        layerItem.setAttribute("data-layer-id", layerId);
        document.body.appendChild(layerItem);
        mockGetLayerById.mockReturnValue({ id: layerId });
        const checkVis = vi.fn().mockReturnValue(true);
        attachToggleHandler(btn, layerId, checkVis);
        btn.click();
        expect(layerItem.classList.contains("gl-layer--hidden")).toBe(true);
        cleanup(btn);
        document.body.removeChild(layerItem);
    });

    // ── layerItem class manipulation on show ──────────────────────────────
    it("removes gl-layer--hidden from layerItem on show", () => {
        const btn = makeToggleBtn();
        const layerItem = document.createElement("div");
        layerItem.setAttribute("data-layer-id", "lyrItemShow");
        layerItem.classList.add("gl-layer--hidden");
        document.body.appendChild(layerItem);
        mockGetLayerById.mockReturnValue({ id: "lyrItemShow" });
        const checkVis = vi.fn().mockReturnValue(false);
        attachToggleHandler(btn, "lyrItemShow", checkVis);
        btn.click();
        expect(layerItem.classList.contains("gl-layer--hidden")).toBe(false);
        cleanup(btn);
        document.body.removeChild(layerItem);
    });

    // ── labelBtn found and disabled on hide ───────────────────────────────
    it("disables labelBtn when found in layerItem on hide", () => {
        const btn = makeToggleBtn();
        const layerItem = document.createElement("div");
        layerItem.setAttribute("data-layer-id", "lyrLblHide");
        const labelBtn = document.createElement("button");
        labelBtn.className = "gl-layer-manager__label-toggle";
        labelBtn.setAttribute("aria-pressed", "true");
        layerItem.appendChild(labelBtn);
        document.body.appendChild(layerItem);
        mockGetLayerById.mockReturnValue({ id: "lyrLblHide" });
        const checkVis = vi.fn().mockReturnValue(true);
        attachToggleHandler(btn, "lyrLblHide", checkVis);
        btn.click();
        expect(labelBtn.disabled).toBe(true);
        expect(labelBtn.classList.contains("gl-layer-manager__label-toggle--disabled")).toBe(true);
        cleanup(btn);
        document.body.removeChild(layerItem);
    });

    // ── labelBtn found and enabled on show (when label is enabled in style)
    it("enables labelBtn on show when label style is active", () => {
        const btn = makeToggleBtn();
        const layerItem = document.createElement("div");
        layerItem.setAttribute("data-layer-id", "lyrLblShow");
        const labelBtn = document.createElement("button");
        labelBtn.className = "gl-layer-manager__label-toggle";
        labelBtn.disabled = true;
        labelBtn.classList.add("gl-layer-manager__label-toggle--disabled");
        layerItem.appendChild(labelBtn);
        document.body.appendChild(layerItem);
        // layerData has currentStyle with label.enabled=true
        mockGetLayerById
            .mockReturnValueOnce({ id: "lyrLblShow" }) // main call
            .mockReturnValue({ currentStyle: { label: { enabled: true } } }); // _enableLabelBtnIfApplicable call
        const checkVis = vi.fn().mockReturnValue(false);
        attachToggleHandler(btn, "lyrLblShow", checkVis);
        btn.click();
        expect(labelBtn.disabled).toBe(false);
        cleanup(btn);
        document.body.removeChild(layerItem);
    });

    // ── labelBtn not found — fallback to parentElement query ─────────────
    it("falls back to parentElement query when layerItem is null (labelBtn not found)", () => {
        const btn = makeToggleBtn();
        // No [data-layer-id="lyrParent"] in DOM
        mockGetLayerById.mockReturnValue({ id: "lyrParent" });
        const checkVis = vi.fn().mockReturnValue(true);
        attachToggleHandler(btn, "lyrParent", checkVis);
        btn.click();
        // Should not throw even when neither layerItem nor parentElement labelBtn found
        expect(mockHideLayer).toHaveBeenCalledWith("lyrParent");
        cleanup(btn);
    });

    // ── layerData not found → lazy load path ─────────────────────────────
    it("triggers lazy load when layerData is null", () => {
        mockLoadLayerFromProfile.mockReturnValue(Promise.resolve({ id: "lyrLazy" }));
        mockGetLayerById.mockReturnValue(null);
        const btn = makeToggleBtn();
        attachToggleHandler(btn, "lyrLazy", vi.fn());
        btn.focus();
        btn.click();
        expect(btn.classList.contains("gl-layer-manager__item-toggle--loading")).toBe(true);
        // Busy, NOT disabled: the user has just pressed it, and a focused button that becomes
        // disabled drops the focus to <body> — the layer list lost its place on every lazy load.
        expect(btn.getAttribute("aria-busy")).toBe("true");
        expect(btn.getAttribute("aria-disabled")).toBe("true");
        expect(btn.disabled).toBe(false);
        expect(document.activeElement).toBe(btn);
        cleanup(btn);
    });

    // ── _afterLazyLoadSuccess — loadedLayer is null → warns ──────────────
    it("_afterLazyLoadSuccess: warns and doesn't show layer when loadedLayer is null/falsy", async () => {
        mockLoadLayerFromProfile.mockReturnValue(Promise.resolve(null));
        mockGetLayerById.mockReturnValue(null);
        const btn = makeToggleBtn();
        attachToggleHandler(btn, "lyrNull", vi.fn());
        btn.click();
        await Promise.resolve();
        await Promise.resolve();
        await Promise.resolve();
        expect(TopLog.warn).toHaveBeenCalledWith(
            expect.stringContaining("Layer loading failed"),
            "lyrNull"
        );
        expect(mockShowLayer).not.toHaveBeenCalled();
        expect(btn.getAttribute("aria-pressed")).not.toBe("true");
        expect(btn.classList.contains("gl-layer-manager__item-toggle--on")).toBe(false);
        cleanup(btn);
    });

    // ── A failed load is SAID to the user, naming the layer ───────────────
    // A declared plugin layer whose file 404s left the button off with only a console line:
    // the click looked ignored.
    it.each([
        ["resolves to null", () => Promise.resolve(null)],
        ["rejects", () => Promise.reject(new Error("HTTP 404"))],
    ])("a lazy load that %s notifies the user with the layer's label", async (_, impl) => {
        mockLoadLayerFromProfile.mockImplementation(impl);
        mockGetLayerById.mockReturnValue(null);
        const item = document.createElement("div");
        item.setAttribute("data-layer-id", "eco_fgb");
        const label = document.createElement("span");
        label.className = "gl-layer-manager__label";
        label.textContent = "Écorégions";
        item.appendChild(label);
        const btn = document.createElement("button");
        item.appendChild(btn);
        document.body.appendChild(item);
        attachToggleHandler(btn, "eco_fgb", vi.fn());
        btn.click();
        await new Promise((r) => setTimeout(r, 0));
        expect(mockNotify).toHaveBeenCalledTimes(1);
        const [message, kind] = mockNotify.mock.calls[0] as unknown[];
        expect(kind).toBe("error");
        expect(message).toContain("Écorégions");
        expect(btn.getAttribute("aria-pressed")).not.toBe("true");
        item.remove();
    });

    it("a successful lazy load notifies nothing", async () => {
        mockLoadLayerFromProfile.mockReturnValue(Promise.resolve({ id: "ok", featureCount: 3 }));
        mockGetLayerById.mockReturnValue(null);
        const btn = makeToggleBtn();
        attachToggleHandler(btn, "ok", vi.fn());
        btn.click();
        await new Promise((r) => setTimeout(r, 0));
        expect(mockNotify).not.toHaveBeenCalled();
        cleanup(btn);
    });

    // ── _afterLazyLoadSuccess — loadedLayer is valid ──────────────────────
    it("_afterLazyLoadSuccess: shows layer on successful load", async () => {
        mockLoadLayerFromProfile.mockReturnValue(Promise.resolve({ id: "lyrLoaded", layer: {} }));
        // Absent at the click (lazy load), registered once loaded.
        mockGetLayerById.mockReturnValueOnce(null).mockReturnValue({ id: "lyrLoaded" });
        const btn = makeToggleBtn();
        attachToggleHandler(btn, "lyrLoaded", vi.fn());
        btn.click();
        await Promise.resolve();
        await Promise.resolve();
        await Promise.resolve();
        expect(mockShowLayer).toHaveBeenCalledWith("lyrLoaded");
        expect(btn.classList.contains("gl-layer-manager__item-toggle--on")).toBe(true);
        cleanup(btn);
    });

    // ── _afterLazyLoadSuccess — a layer drawn outside the GeoJSON registry ─
    // A plugin-backed layer (e.g. flatgeobuf) is drawn by its plugin and never enters the
    // GeoJSON registry: asking `showLayer` for it only logged « layer not found ».
    it("_afterLazyLoadSuccess: lights the toggle without asking showLayer for a layer outside the registry", async () => {
        mockLoadLayerFromProfile.mockReturnValue(
            Promise.resolve({ id: "eco_regions_fgb", label: "Eco", featureCount: 0 })
        );
        mockGetLayerById.mockReturnValue(null);
        const btn = makeToggleBtn();
        attachToggleHandler(btn, "eco_regions_fgb", vi.fn());
        btn.click();
        await new Promise((r) => setTimeout(r, 0));
        expect(mockShowLayer).not.toHaveBeenCalled();
        expect(btn.getAttribute("aria-pressed")).toBe("true");
        expect(btn.classList.contains("gl-layer-manager__item-toggle--on")).toBe(true);
        cleanup(btn);
    });

    // ── _handleLazyLoad — loader throws error ────────────────────────────
    it("_handleLazyLoad: handles load error gracefully", async () => {
        // Use mockImplementation to create the rejected promise lazily (on call),
        // avoiding an eagerly-created unhandled rejection that crashes the Jest worker.
        mockLoadLayerFromProfile.mockImplementation(() => Promise.reject(new Error("Load failed")));
        mockGetLayerById.mockReturnValue(null);
        const btn = makeToggleBtn();
        attachToggleHandler(btn, "lyrError", vi.fn());
        btn.click();
        // Flush microtask queue to let .catch() handler run
        await new Promise((r) => setTimeout(r, 0));
        expect(TopLog.error).toHaveBeenCalledWith(
            expect.stringContaining("Error loading layer"),
            "lyrError",
            expect.any(Error)
        );
        expect(btn.hasAttribute("aria-busy")).toBe(false);
        expect(btn.hasAttribute("aria-disabled")).toBe(false);
        cleanup(btn);
    });

    // ── _handleLazyLoad — loader not available (uses module isolation) ────
    it("_handleLazyLoad: handles missing ThemeApplierCore._loadLayerFromProfile", async () => {
        const btn = makeToggleBtn();
        mockGetLayerById.mockReturnValue(null);
        // Mutate the shared mock object to remove _loadLayerFromProfile temporarily
        const { ThemeApplierCore } = await import("../../src/kernel/themes/theme-applier/core.js");
        const origFn = ThemeApplierCore._loadLayerFromProfile;
        delete (ThemeApplierCore as { _loadLayerFromProfile?: unknown })._loadLayerFromProfile;
        try {
            attachToggleHandler(btn, "lyrNoLoader", vi.fn());
            btn.click();
            // released immediately since there is no loader
            expect(btn.hasAttribute("aria-busy")).toBe(false);
            expect(btn.hasAttribute("aria-disabled")).toBe(false);
        } finally {
            ThemeApplierCore._loadLayerFromProfile = origFn;
        }
        cleanup(btn);
    });

    // ── addEventListener path — MapLibre (no L.DomEvent needed) ──────────
    it("uses L.DomEvent.on when L.DomEvent is available", async () => {
        vi.resetModules();
        const { attachToggleHandler: ath } =
            await import("../../src/kernel/layer-manager/attach-toggle.js");
        const btn = makeToggleBtn();
        const addEventSpy = vi.spyOn(btn, "addEventListener");
        ath(btn, "lyrL", vi.fn().mockReturnValue(false));
        expect(addEventSpy).toHaveBeenCalledWith("click", expect.any(Function));
        cleanup(btn);
    });

    // ── _findLabelBtn — from parentElement when no layerItem ──────────────
    it("finds labelBtn via toggleBtn.parentElement when layerItem is null", () => {
        const container = document.createElement("div");
        const btn = document.createElement("button");
        const labelBtn = document.createElement("button");
        labelBtn.className = "gl-layer-manager__label-toggle";
        container.appendChild(btn);
        container.appendChild(labelBtn);
        document.body.appendChild(container);
        // No [data-layer-id] in DOM for this layer
        mockGetLayerById.mockReturnValue({ id: "lyrParentLbl" });
        const checkVis = vi.fn().mockReturnValue(true);
        attachToggleHandler(btn, "lyrParentLbl", checkVis);
        btn.click();
        // labelBtn should be disabled via parentElement path
        expect(labelBtn.disabled).toBe(true);
        document.body.removeChild(container);
    });

    // ── _enableLabelBtnIfApplicable — label not enabled in style ─────────
    it("does not enable labelBtn when currentStyle.label.enabled is false", () => {
        const btn = makeToggleBtn();
        const layerItem = document.createElement("div");
        layerItem.setAttribute("data-layer-id", "lyrNoLbl");
        const labelBtn = document.createElement("button");
        labelBtn.className = "gl-layer-manager__label-toggle";
        labelBtn.disabled = true;
        layerItem.appendChild(labelBtn);
        document.body.appendChild(layerItem);
        mockGetLayerById
            .mockReturnValueOnce({ id: "lyrNoLbl" })
            .mockReturnValue({ currentStyle: { label: { enabled: false } } });
        const checkVis = vi.fn().mockReturnValue(false);
        attachToggleHandler(btn, "lyrNoLbl", checkVis);
        btn.click();
        expect(labelBtn.disabled).toBe(true); // not enabled since label.enabled=false
        cleanup(btn);
        document.body.removeChild(layerItem);
    });

    // ── _enableLabelBtnIfApplicable — no currentStyle ────────────────────
    it("does not enable labelBtn when getLayerById returns null for enable check", () => {
        const btn = makeToggleBtn();
        const layerItem = document.createElement("div");
        layerItem.setAttribute("data-layer-id", "lyrNoData");
        const labelBtn = document.createElement("button");
        labelBtn.className = "gl-layer-manager__label-toggle";
        labelBtn.disabled = true;
        layerItem.appendChild(labelBtn);
        document.body.appendChild(layerItem);
        mockGetLayerById.mockReturnValueOnce({ id: "lyrNoData" }).mockReturnValue(null); // null for enable check
        const checkVis = vi.fn().mockReturnValue(false);
        attachToggleHandler(btn, "lyrNoData", checkVis);
        btn.click();
        expect(labelBtn.disabled).toBe(true);
        cleanup(btn);
        document.body.removeChild(layerItem);
    });

    // ── toggle error caught by try/catch ──────────────────────────────────
    it("catches and logs errors thrown during toggle", () => {
        const btn = makeToggleBtn();
        mockGetLayerById.mockImplementation(() => {
            throw new Error("unexpected error");
        });
        attachToggleHandler(btn, "lyrBadData", vi.fn());
        expect(() => btn.click()).not.toThrow();
        // Use TopLog (captured before any resetModules) — same instance as attach-toggle.ts uses
        expect(TopLog.warn).toHaveBeenCalledWith(
            expect.stringContaining("Toggle error"),
            expect.any(Error)
        );
        cleanup(btn);
    });
});

// `aria-busy` is read by almost no screen reader: a lazy load used to start and end in
// silence, and only a failure was said (by its toast).
describe("layer-manager/attach-toggle — annonce du chargement", () => {
    it("annonce le début puis la fin d'un chargement à la demande, au nom de la couche", async () => {
        mockAnnounce.mockClear();
        mockGetLayerById.mockReturnValueOnce(null).mockReturnValue({ id: "lyr-x" });
        mockLoadLayerFromProfile.mockResolvedValueOnce({ id: "lyr-x" });
        const item = document.createElement("div");
        item.setAttribute("data-layer-id", "lyr-x");
        const label = document.createElement("span");
        label.className = "gl-layer-manager__label";
        label.textContent = "Musées";
        item.appendChild(label);
        const btn = document.createElement("button");
        item.appendChild(btn);
        document.body.appendChild(item);
        attachToggleHandler(btn, "lyr-x", () => false);
        btn.click();
        expect(mockAnnounce).toHaveBeenCalledTimes(1);
        expect(announceCall(0)[0]).toContain("Musées");
        await Promise.resolve();
        await Promise.resolve();
        expect(mockAnnounce).toHaveBeenCalledTimes(2);
        expect(announceCall(1)[0]).toContain("Musées");
        // One key per layer: the end replaces the start in the region, it does not pile up.
        expect(announceCall(0)[1]?.key).toBe(announceCall(1)[1]?.key);
        item.remove();
    });
});
