/**
 * Tests for floating-menu.ts — Sprint S3
 * Covers: initEditorMenu, toggleEditorMenu, setEditorActiveTool,
 *         updateUndoRedoState, destroyEditorMenu, drag.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
    initEditorMenu,
    toggleEditorMenu,
    setEditorActiveTool,
    getEditorActiveTool,
    deactivateActiveTool,
    updateUndoRedoState,
    destroyEditorMenu,
    positionEditorMenuNear,
} from "../sub-menu/floating-menu.js";
import { getEditorConfig } from "../config.js";
import type { EditorTool } from "../types.js";
import { installMockGeoLeaf, uninstallMockGeoLeaf, makeMockMaplibreMap } from "./setup.js";

// Make requestAnimationFrame synchronous so drag tests are deterministic.
(globalThis as any).requestAnimationFrame = (fn: FrameRequestCallback): number => {
    fn(0);
    return 0;
};
(globalThis as any).cancelAnimationFrame = (_id: number): void => {};

describe("floating-menu", () => {
    let nativeMap: ReturnType<typeof makeMockMaplibreMap>;
    let container: HTMLElement;

    beforeEach(() => {
        nativeMap = makeMockMaplibreMap();
        installMockGeoLeaf({ nativeMap });
        container = nativeMap.getContainer() as HTMLElement;
    });

    afterEach(() => {
        destroyEditorMenu();
        uninstallMockGeoLeaf();
    });

    // -------------------------------------------------------------------------
    // initEditorMenu / DOM creation
    // -------------------------------------------------------------------------

    it("a creation tool no editable layer accepts is offered DISABLED, and says why", () => {
        // The only editable layer takes points: the line and polygon tools opened an empty form
        // on « (Aucune couche disponible) », whose save was refused.
        (globalThis as any).GeoLeaf.Config = {
            ...((globalThis as any).GeoLeaf.Config ?? {}),
            getActiveProfile: () => ({
                layers: [{ id: "sites", geometry: "point", edition: { create: true } }],
            }),
        };
        initEditorMenu(getEditorConfig(), {});
        const btn = (tool: string) =>
            container.querySelector<HTMLButtonElement>(
                `button.gl-editor-tool-btn[data-tool="${tool}"]`
            );
        expect(btn("point")?.disabled).toBe(false);
        expect(btn("polygon")?.disabled).toBe(true);
        expect(btn("line")?.disabled).toBe(true);
        // Disabled, it keeps its name; the reason is its description.
        const line = btn("line");
        expect(line?.getAttribute("aria-label")).toBeTruthy();
        expect(line?.getAttribute("aria-label")).not.toBe(line?.dataset.tooltip);
        expect(line?.getAttribute("aria-description")).toBe(line?.dataset.tooltip);
    });

    /**
     * A tool was named by its mouse instruction (« Click on the map to place a point. ») while its
     * tooltip showed its label: the name a speech-input user says matched nothing on screen.
     */
    it("names each tool by its label, the instruction kept as its description", () => {
        initEditorMenu(getEditorConfig(), {});
        const tools = [
            ...container.querySelectorAll<HTMLButtonElement>("button.gl-editor-tool-btn"),
        ];
        expect(tools.length).toBeGreaterThan(0);
        for (const b of tools) {
            if (!b.disabled) expect(b.getAttribute("aria-label")).toBe(b.dataset.tooltip);
            const description = b.getAttribute("aria-description");
            expect(description).toBeTruthy();
            expect(description).not.toBe(b.getAttribute("aria-label"));
        }
    });

    /**
     * 🛑 The menu was mouse-only: opening it left the focus on the map toolbar, nothing inside
     * answered an arrow or Escape, and its handle was a named `div` no keyboard could reach.
     */
    describe("keyboard — a toolbar the keyboard can reach, walk and leave", () => {
        // A detached element cannot take the focus: the mock map's container goes in the page.
        beforeEach(() => {
            document.body.appendChild(container);
        });
        afterEach(() => {
            container.remove();
        });

        const press = (target: Element, key: string): void => {
            target.dispatchEvent(
                new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })
            );
        };

        it("is a named toolbar, and opening moves the focus to its first tool", () => {
            initEditorMenu(getEditorConfig(), {});
            const menu = container.querySelector<HTMLElement>(".gl-editor-menu")!;
            expect(menu.getAttribute("role")).toBe("toolbar");
            expect(menu.getAttribute("aria-label")).toBeTruthy();
            const opener = document.createElement("button");
            document.body.appendChild(opener);
            opener.focus();
            toggleEditorMenu(opener);
            const first = menu.querySelector<HTMLButtonElement>("button.gl-editor-tool-btn")!;
            expect(document.activeElement).toBe(first);
            press(first, "ArrowDown");
            expect(document.activeElement).not.toBe(first);
            expect(menu.contains(document.activeElement)).toBe(true);
            opener.remove();
        });

        it("Escape closes the menu and gives the focus back to its opener", () => {
            initEditorMenu(getEditorConfig(), {});
            const opener = document.createElement("button");
            document.body.appendChild(opener);
            toggleEditorMenu(opener);
            const menu = container.querySelector<HTMLElement>(".gl-editor-menu")!;
            press(document.activeElement!, "Escape");
            expect(menu.classList.contains("gl-editor-menu--hidden")).toBe(true);
            expect(document.activeElement).toBe(opener);
            opener.remove();
        });

        it("its handle is a named control the keyboard reaches", () => {
            initEditorMenu(getEditorConfig(), {});
            const handle = container.querySelector<HTMLElement>(".gl-editor-menu__handle")!;
            expect(handle.tabIndex).toBe(0);
            expect(handle.getAttribute("role")).toBe("button");
            expect(handle.getAttribute("aria-label")).toBeTruthy();
        });
    });

    it("initEditorMenu creates .gl-editor-root in the map container", () => {
        initEditorMenu(getEditorConfig(), {});
        expect(container.querySelector(".gl-editor-root")).not.toBeNull();
    });

    it("initEditorMenu creates a .gl-editor-menu (initially hidden)", () => {
        initEditorMenu(getEditorConfig(), {});
        const menu = container.querySelector(".gl-editor-menu");
        expect(menu).not.toBeNull();
        expect(menu!.classList.contains("gl-editor-menu--hidden")).toBe(true);
    });

    // This test froze `top-left`, the anchor that overlays the pill on the
    // core's toolbar. It checked two properties out of four, so it could not
    // see that the three other anchors set NOTHING and fell back to top-left.
    // All four are now asserted, on all four anchors.
    it("initEditorMenu applies the default position (top-right — away from the core toolbar)", () => {
        initEditorMenu(getEditorConfig(), {});
        const root = container.querySelector<HTMLElement>(".gl-editor-root")!;
        expect(root.style.getPropertyValue("--gl-editor-top")).toBe("10px");
        expect(root.style.getPropertyValue("--gl-editor-right")).toBe("10px");
        expect(root.style.getPropertyValue("--gl-editor-left")).toBe("auto");
        expect(root.style.getPropertyValue("--gl-editor-bottom")).toBe("auto");
        expect(root.getAttribute("data-gl-anchor-x")).toBe("right");
    });

    it.each([
        ["top-left", { top: "10px", right: "auto", bottom: "auto", left: "10px", x: "left" }],
        ["top-right", { top: "10px", right: "10px", bottom: "auto", left: "auto", x: "right" }],
        ["bottom-left", { top: "auto", right: "auto", bottom: "10px", left: "10px", x: "left" }],
        ["bottom-right", { top: "auto", right: "10px", bottom: "10px", left: "auto", x: "right" }],
    ])("initEditorMenu anchors %s on its two own edges, and only those", (pos, want) => {
        initEditorMenu({ ...getEditorConfig(), menuPosition: pos as never }, {});
        const root = container.querySelector<HTMLElement>(".gl-editor-root")!;
        expect(root.style.getPropertyValue("--gl-editor-top")).toBe(want.top);
        expect(root.style.getPropertyValue("--gl-editor-right")).toBe(want.right);
        expect(root.style.getPropertyValue("--gl-editor-bottom")).toBe(want.bottom);
        expect(root.style.getPropertyValue("--gl-editor-left")).toBe(want.left);
        expect(root.getAttribute("data-gl-anchor-x")).toBe(want.x);
    });

    it("initEditorMenu applies custom object position, sentinel semantics preserved", () => {
        const cfg = { ...getEditorConfig(), menuPosition: { top: 50, left: 80 } as const };
        initEditorMenu(cfg, {});
        const root = container.querySelector<HTMLElement>(".gl-editor-root")!;
        expect(root.style.getPropertyValue("--gl-editor-top")).toBe("50px");
        expect(root.style.getPropertyValue("--gl-editor-left")).toBe("80px");
        // An explicit object keeps control: the two other edges stay neutral
        // and no `data-gl-anchor-x` is set — an integrator who pinned pixels
        // is not moved by the default change.
        expect(root.style.getPropertyValue("--gl-editor-right")).toBe("auto");
        expect(root.style.getPropertyValue("--gl-editor-bottom")).toBe("auto");
        expect(root.hasAttribute("data-gl-anchor-x")).toBe(false);
    });

    it("initEditorMenu is idempotent: second call does not duplicate DOM", () => {
        const cfg = getEditorConfig();
        initEditorMenu(cfg, {});
        initEditorMenu(cfg, {});
        expect(container.querySelectorAll(".gl-editor-root").length).toBe(1);
    });

    it("initEditorMenu with no native map skips DOM creation", () => {
        destroyEditorMenu();
        uninstallMockGeoLeaf();
        installMockGeoLeaf({ nativeMap: null as any });
        initEditorMenu(getEditorConfig(), {});
        expect(container.querySelector(".gl-editor-root")).toBeNull();
    });

    // -------------------------------------------------------------------------
    // toggleEditorMenu
    // -------------------------------------------------------------------------

    it("toggleEditorMenu opens the menu (removes --hidden)", () => {
        initEditorMenu(getEditorConfig(), {});
        toggleEditorMenu();
        const menu = container.querySelector(".gl-editor-menu")!;
        expect(menu.classList.contains("gl-editor-menu--hidden")).toBe(false);
    });

    it("toggleEditorMenu closes the menu on second call", () => {
        initEditorMenu(getEditorConfig(), {});
        toggleEditorMenu(); // open
        toggleEditorMenu(); // close
        const menu = container.querySelector(".gl-editor-menu")!;
        expect(menu.classList.contains("gl-editor-menu--hidden")).toBe(true);
    });

    it("toggleEditorMenu lazy-inits if initEditorMenu was not called", () => {
        toggleEditorMenu();
        expect(container.querySelector(".gl-editor-root")).not.toBeNull();
    });

    it("toggleEditorMenu with no native map is a no-op", () => {
        destroyEditorMenu();
        uninstallMockGeoLeaf();
        installMockGeoLeaf({ nativeMap: null as any });
        toggleEditorMenu();
        expect(container.querySelector(".gl-editor-root")).toBeNull();
    });

    it("onToggle callback is called on open/close", () => {
        const onToggle = vi.fn();
        initEditorMenu(getEditorConfig(), { onToggle });
        toggleEditorMenu(); // open
        expect(onToggle).toHaveBeenCalledWith(true);
        toggleEditorMenu(); // close
        expect(onToggle).toHaveBeenLastCalledWith(false);
    });

    // -------------------------------------------------------------------------
    // Mode tool buttons (point / line / polyline / polygon / select)
    // -------------------------------------------------------------------------

    it("clicking a creation tool calls onToolSelect with the tool id", () => {
        const onToolSelect = vi.fn();
        initEditorMenu(getEditorConfig(), { onToolSelect });
        toggleEditorMenu();
        const btn = container.querySelector<HTMLButtonElement>('button[data-tool="point"]')!;
        // A pointer click carries its click count; `click()` alone is what a key gives.
        btn.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }));
        expect(onToolSelect).toHaveBeenCalledWith("point");
    });

    it("hands the button over when the tool is activated from the keyboard", () => {
        const onToolSelect = vi.fn();
        initEditorMenu(getEditorConfig(), { onToolSelect });
        toggleEditorMenu();
        const btn = container.querySelector<HTMLButtonElement>('button[data-tool="line"]')!;
        btn.click();
        expect(onToolSelect).toHaveBeenCalledWith("line", btn);
        // Disarming needs no button: nothing runs.
        btn.click();
        expect(onToolSelect).toHaveBeenLastCalledWith(null);
    });

    it("clicking the active tool disarms it (calls onToolSelect(null))", () => {
        const onToolSelect = vi.fn();
        initEditorMenu(getEditorConfig(), { onToolSelect });
        toggleEditorMenu();
        const btn = container.querySelector<HTMLButtonElement>('button[data-tool="point"]')!;
        btn.click(); // arm
        btn.click(); // disarm
        expect(onToolSelect).toHaveBeenLastCalledWith(null);
    });

    it("clicking a tool adds --active class and sets aria-pressed=true", () => {
        initEditorMenu(getEditorConfig(), {});
        toggleEditorMenu();
        const btn = container.querySelector<HTMLButtonElement>('button[data-tool="polygon"]')!;
        btn.click();
        expect(btn.classList.contains("gl-editor-tool-btn--active")).toBe(true);
        expect(btn.getAttribute("aria-pressed")).toBe("true");
    });

    it("only one tool is active at a time", () => {
        initEditorMenu(getEditorConfig(), {});
        toggleEditorMenu();
        const pointBtn = container.querySelector<HTMLButtonElement>('button[data-tool="point"]')!;
        const lineBtn = container.querySelector<HTMLButtonElement>('button[data-tool="line"]')!;
        pointBtn.click();
        lineBtn.click();
        expect(pointBtn.getAttribute("aria-pressed")).toBe("false");
        expect(lineBtn.getAttribute("aria-pressed")).toBe("true");
    });

    it("setEditorActiveTool arms the button and updates getEditorActiveTool", () => {
        initEditorMenu(getEditorConfig(), {});
        toggleEditorMenu();
        setEditorActiveTool("polyline");
        const btn = container.querySelector<HTMLButtonElement>('button[data-tool="polyline"]')!;
        expect(btn.classList.contains("gl-editor-tool-btn--active")).toBe(true);
        expect(getEditorActiveTool()).toBe("polyline");
    });

    it("setEditorActiveTool(null) clears active state", () => {
        initEditorMenu(getEditorConfig(), {});
        toggleEditorMenu();
        setEditorActiveTool("select");
        setEditorActiveTool(null);
        const btn = container.querySelector<HTMLButtonElement>('button[data-tool="select"]')!;
        expect(btn.classList.contains("gl-editor-tool-btn--active")).toBe(false);
        expect(getEditorActiveTool()).toBeNull();
    });

    it("closing the menu disarms the active tool and notifies callback", () => {
        const onToolSelect = vi.fn();
        initEditorMenu(getEditorConfig(), { onToolSelect });
        toggleEditorMenu();
        setEditorActiveTool("polygon");
        toggleEditorMenu(); // close
        expect(getEditorActiveTool()).toBeNull();
        expect(onToolSelect).toHaveBeenLastCalledWith(null);
    });

    it("deactivateActiveTool disarms the active tool, resets the button and notifies(null)", () => {
        const onToolSelect = vi.fn();
        initEditorMenu(getEditorConfig(), { onToolSelect });
        toggleEditorMenu();
        setEditorActiveTool("select");
        deactivateActiveTool();
        const btn = container.querySelector<HTMLButtonElement>('button[data-tool="select"]')!;
        expect(btn.getAttribute("aria-pressed")).toBe("false");
        expect(getEditorActiveTool()).toBeNull();
        expect(onToolSelect).toHaveBeenLastCalledWith(null);
    });

    it("deactivateActiveTool is a no-op when no tool is armed", () => {
        const onToolSelect = vi.fn();
        initEditorMenu(getEditorConfig(), { onToolSelect });
        toggleEditorMenu();
        deactivateActiveTool();
        expect(onToolSelect).not.toHaveBeenCalled();
    });

    // What `GeoLeaf.Editor.cancelDrawing()` hands its caller: whether there was a tool to
    // disarm. The façade is this function, so its answer is the public member's.
    it("deactivateActiveTool answers whether a tool was armed", () => {
        initEditorMenu(getEditorConfig(), { onToolSelect: vi.fn() });
        toggleEditorMenu();
        expect(deactivateActiveTool()).toBe(false);
        setEditorActiveTool("polygon");
        expect(deactivateActiveTool()).toBe(true);
        // Disarmed: a second call has nothing left to abandon.
        expect(deactivateActiveTool()).toBe(false);
    });

    it("tools disabled via enabledTools are not rendered", () => {
        const cfg = { ...getEditorConfig(), enabledTools: ["point"] as EditorTool[] };
        initEditorMenu(cfg, {});
        expect(container.querySelector('button[data-tool="point"]')).not.toBeNull();
        expect(container.querySelector('button[data-tool="line"]')).toBeNull();
    });

    // -------------------------------------------------------------------------
    // Undo / redo buttons
    // -------------------------------------------------------------------------

    it("undo and redo buttons start disabled", () => {
        initEditorMenu(getEditorConfig(), {});
        const undoBtn = container.querySelector<HTMLButtonElement>('button[data-action="undo"]')!;
        const redoBtn = container.querySelector<HTMLButtonElement>('button[data-action="redo"]')!;
        expect(undoBtn.disabled).toBe(true);
        expect(redoBtn.disabled).toBe(true);
    });

    it("updateUndoRedoState enables/disables undo and redo buttons", () => {
        initEditorMenu(getEditorConfig(), {});
        updateUndoRedoState(true, false);
        const undoBtn = container.querySelector<HTMLButtonElement>('button[data-action="undo"]')!;
        const redoBtn = container.querySelector<HTMLButtonElement>('button[data-action="redo"]')!;
        expect(undoBtn.disabled).toBe(false);
        expect(redoBtn.disabled).toBe(true);
    });

    it("clicking undo calls onUndo callback", () => {
        const onUndo = vi.fn();
        initEditorMenu(getEditorConfig(), { onUndo });
        updateUndoRedoState(true, false);
        const btn = container.querySelector<HTMLButtonElement>('button[data-action="undo"]')!;
        btn.click();
        expect(onUndo).toHaveBeenCalled();
    });

    it("clicking redo calls onRedo callback", () => {
        const onRedo = vi.fn();
        initEditorMenu(getEditorConfig(), { onRedo });
        updateUndoRedoState(false, true);
        const btn = container.querySelector<HTMLButtonElement>('button[data-action="redo"]')!;
        btn.click();
        expect(onRedo).toHaveBeenCalled();
    });

    // -------------------------------------------------------------------------
    // Delete / close buttons
    // -------------------------------------------------------------------------

    it("clicking delete calls onDelete callback", () => {
        const onDelete = vi.fn();
        initEditorMenu(getEditorConfig(), { onDelete });
        const btn = container.querySelector<HTMLButtonElement>('button[data-action="delete"]')!;
        btn.click();
        expect(onDelete).toHaveBeenCalled();
    });

    it("close button hides the menu", () => {
        initEditorMenu(getEditorConfig(), {});
        toggleEditorMenu(); // open
        const closeBtn = container.querySelector<HTMLButtonElement>(
            ".gl-editor-action-btn--close"
        )!;
        closeBtn.click();
        expect(
            container.querySelector(".gl-editor-menu")!.classList.contains("gl-editor-menu--hidden")
        ).toBe(true);
    });

    // -------------------------------------------------------------------------
    // Drag — mouse
    // -------------------------------------------------------------------------

    it("dragging the handle updates --gl-editor-left and --gl-editor-top", () => {
        initEditorMenu(getEditorConfig(), {});
        toggleEditorMenu();
        const root = container.querySelector<HTMLElement>(".gl-editor-root")!;
        const handle = container.querySelector<HTMLElement>(".gl-editor-menu__handle")!;

        container.getBoundingClientRect = () =>
            ({
                width: 800,
                height: 600,
                top: 0,
                left: 0,
                right: 800,
                bottom: 600,
                x: 0,
                y: 0,
                toJSON: () => ({}),
            }) as DOMRect;
        Object.defineProperty(root, "offsetWidth", { configurable: true, get: () => 100 });
        Object.defineProperty(root, "offsetHeight", { configurable: true, get: () => 150 });

        handle.dispatchEvent(
            new MouseEvent("mousedown", { button: 0, clientX: 0, clientY: 0, bubbles: true })
        );
        document.dispatchEvent(
            new MouseEvent("mousemove", { clientX: 60, clientY: 30, bubbles: true })
        );

        expect(root.style.getPropertyValue("--gl-editor-left")).toBe("70px"); // 10 + 60
        expect(root.style.getPropertyValue("--gl-editor-top")).toBe("40px"); // 10 + 30

        document.dispatchEvent(new MouseEvent("mouseup", { bubbles: true }));
    });

    it("drag is clamped to container bounds", () => {
        initEditorMenu(getEditorConfig(), {});
        toggleEditorMenu();
        const root = container.querySelector<HTMLElement>(".gl-editor-root")!;
        const handle = container.querySelector<HTMLElement>(".gl-editor-menu__handle")!;

        container.getBoundingClientRect = () =>
            ({
                width: 800,
                height: 600,
                top: 0,
                left: 0,
                right: 800,
                bottom: 600,
                x: 0,
                y: 0,
                toJSON: () => ({}),
            }) as DOMRect;
        Object.defineProperty(root, "offsetWidth", { configurable: true, get: () => 100 });
        Object.defineProperty(root, "offsetHeight", { configurable: true, get: () => 150 });

        handle.dispatchEvent(
            new MouseEvent("mousedown", { button: 0, clientX: 0, clientY: 0, bubbles: true })
        );
        document.dispatchEvent(
            new MouseEvent("mousemove", { clientX: 9999, clientY: 9999, bubbles: true })
        );

        // max left = 800 - 100 = 700 ; max top = 600 - 150 = 450
        expect(root.style.getPropertyValue("--gl-editor-left")).toBe("700px");
        expect(root.style.getPropertyValue("--gl-editor-top")).toBe("450px");

        document.dispatchEvent(new MouseEvent("mouseup", { bubbles: true }));
    });

    // -------------------------------------------------------------------------
    // Tooltip
    // -------------------------------------------------------------------------

    it("creates a .gl-editor-tooltip element in .gl-editor-root", () => {
        initEditorMenu(getEditorConfig(), {});
        const root = container.querySelector(".gl-editor-root")!;
        expect(root.querySelector(".gl-editor-tooltip")).not.toBeNull();
    });

    it("tooltip becomes visible on mouseenter of a button", () => {
        initEditorMenu(getEditorConfig(), {});
        const btn = container.querySelector<HTMLElement>("[data-tooltip]")!;
        btn.dispatchEvent(new MouseEvent("mouseenter", { bubbles: true }));
        const tip = container.querySelector<HTMLElement>(".gl-editor-tooltip")!;
        expect(tip.classList.contains("gl-is-visible")).toBe(true);
    });

    it("tooltip hides on mouseleave, after the delay that lets the pointer reach it", () => {
        vi.useFakeTimers();
        try {
            initEditorMenu(getEditorConfig(), {});
            const btn = container.querySelector<HTMLElement>("[data-tooltip]")!;
            btn.dispatchEvent(new MouseEvent("mouseenter", { bubbles: true }));
            btn.dispatchEvent(new MouseEvent("mouseleave", { bubbles: true }));
            const tip = container.querySelector<HTMLElement>(".gl-editor-tooltip")!;
            // WCAG 1.4.13: still shown while the pointer travels to it…
            expect(tip.classList.contains("gl-is-visible")).toBe(true);
            vi.runAllTimers();
            // …and gone once the delay has run out.
            expect(tip.classList.contains("gl-is-visible")).toBe(false);
        } finally {
            vi.useRealTimers();
        }
    });

    // -------------------------------------------------------------------------
    // destroyEditorMenu
    // -------------------------------------------------------------------------

    it("destroyEditorMenu removes .gl-editor-root from the container", () => {
        initEditorMenu(getEditorConfig(), {});
        destroyEditorMenu();
        expect(container.querySelector(".gl-editor-root")).toBeNull();
    });

    it("destroyEditorMenu resets getEditorActiveTool to null", () => {
        initEditorMenu(getEditorConfig(), {});
        setEditorActiveTool("point");
        destroyEditorMenu();
        expect(getEditorActiveTool()).toBeNull();
    });

    it("setEditorActiveTool after destroy does not throw", () => {
        initEditorMenu(getEditorConfig(), {});
        destroyEditorMenu();
        expect(() => setEditorActiveTool("point")).not.toThrow();
    });
});

// ---------------------------------------------------------------------------
describe("positionEditorMenuNear", () => {
    let container: HTMLElement;

    /** Fixes an element's getBoundingClientRect (happy-dom returns zeroes). */
    const rect = (el: Element, r: Partial<DOMRect>): void => {
        const full = { top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0, ...r };
        (el as HTMLElement).getBoundingClientRect = () => full as DOMRect;
    };

    const cssVar = (name: string): string =>
        (container.querySelector(".gl-editor-root") as HTMLElement).style.getPropertyValue(name);

    beforeEach(() => {
        const nativeMap = makeMockMaplibreMap();
        installMockGeoLeaf({ nativeMap });
        container = nativeMap.getContainer() as HTMLElement;
        initEditorMenu(getEditorConfig(), {});
        rect(container, { top: 0, left: 0, right: 1000, bottom: 800 });
    });

    afterEach(() => {
        destroyEditorMenu();
        uninstallMockGeoLeaf();
    });

    /** A pill button inside a .gl-map-toolbar bar, both with fixed rects. */
    function pill(barRect: Partial<DOMRect>): Element {
        const bar = document.createElement("div");
        bar.className = "gl-map-toolbar";
        const btn = document.createElement("button");
        bar.appendChild(btn);
        container.appendChild(bar);
        rect(bar, barRect);
        rect(btn, { top: 0, left: 0, right: 0, bottom: 0 });
        return btn;
    }

    it("places the menu to the right of the pill bar, with a 10px gap", () => {
        positionEditorMenuNear(pill({ top: 300, right: 60, height: 40 }), container);
        expect(cssVar("--gl-editor-left")).toBe("70px");
    });

    /**
     * Opening focuses a tool, which shows its tooltip where the button stands THEN; the menu is
     * placed after. Left behind, the tooltip stood over the buttons the menu had slid under.
     */
    it("🛑 the focused tool's tooltip follows the menu when it is placed", () => {
        document.body.appendChild(container);
        const root = container.querySelector<HTMLElement>(".gl-editor-root")!;
        toggleEditorMenu();
        const focused = document.activeElement as HTMLElement;
        expect(root.contains(focused)).toBe(true);
        const tip = root.querySelector<HTMLElement>(".gl-editor-tooltip")!;
        expect(tip.classList.contains("gl-is-visible")).toBe(true);
        // A 36 px button at the menu's position, as the stylesheet lays it out.
        focused.getBoundingClientRect = () => {
            const top = parseFloat(root.style.getPropertyValue("--gl-editor-top"));
            const left = parseFloat(root.style.getPropertyValue("--gl-editor-left"));
            return { top, left, right: left + 36, width: 36, height: 36 } as DOMRect;
        };
        positionEditorMenuNear(pill({ top: 300, right: 60, height: 40 }), container);
        expect(tip.style.left).toBe("116px"); // 70 + 36 + 10
        expect(tip.style.top).toBe(`${parseFloat(cssVar("--gl-editor-top")) + 18}px`);
        container.remove();
    });

    // What holds the top of the map says its height from the map's edge, the menu is placed from
    // the window's: a map lower in its page needs the distance between the two.
    it("🛑 says where the map starts in the window, for the menu to stay under its strip", () => {
        rect(container, { top: 120, left: 0, right: 1000, bottom: 800 });
        positionEditorMenuNear(pill({ top: 300, right: 60, height: 40 }), container);
        expect(cssVar("--gl-editor-map-top")).toBe("120px");
        rect(container, { top: -50, left: 0, right: 1000, bottom: 800 });
        positionEditorMenuNear(pill({ top: 300, right: 60, height: 40 }), container);
        expect(cssVar("--gl-editor-map-top")).toBe("0px");
    });

    it("anchors on the pill BAR, not on the clicked button", () => {
        // The button's own rect is all zeroes; reading it would give left: 10px.
        positionEditorMenuNear(pill({ top: 300, right: 200, height: 40 }), container);
        expect(cssVar("--gl-editor-left")).toBe("210px");
    });

    it("clamps the top to the map's upper edge when the pill sits near it", () => {
        // Menu height is 0 in happy-dom, so centring on a pill at top: 0 would
        // yield 0 — below the mapRect.top + 4 floor.
        positionEditorMenuNear(pill({ top: 0, right: 60, height: 0 }), container);
        expect(cssVar("--gl-editor-top")).toBe("4px");
    });

    it("clamps the left so the menu never escapes the map's right edge", () => {
        positionEditorMenuNear(pill({ top: 300, right: 990, height: 40 }), container);
        expect(cssVar("--gl-editor-left")).toBe("936px"); // 1000 - 64
    });

    it("falls back to the parent element when no toolbar ancestor exists", () => {
        const parent = document.createElement("div");
        const btn = document.createElement("button");
        parent.appendChild(btn);
        container.appendChild(parent);
        rect(parent, { top: 100, right: 50, height: 20 });
        rect(btn, { top: 0, left: 0, right: 0, bottom: 0 });
        positionEditorMenuNear(btn, container);
        expect(cssVar("--gl-editor-left")).toBe("60px");
    });
});
