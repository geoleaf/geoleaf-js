/**
 * The drawing tool: what its options offer, arm and say, and what leaving it gives up.
 */
import { createFakeInterface } from "@geoleaf/build-config/vitest/fake-interface.mjs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
    bindDrawTool,
    deactivateActiveTool,
    getEditorActiveTool,
    registerDrawTool,
    resetDrawTool,
    setEditorActiveTool,
    toggleDrawTool,
    updatePendingQueueCount,
    updateUndoRedoState,
} from "../sub-menu/draw-tool.js";

const host = globalThis as unknown as { GeoLeaf?: Record<string, unknown> };
let page: ReturnType<typeof createFakeInterface>;
let config: Record<string, unknown>;
let layers: object[];

const onToolSelect = vi.fn();
const label = (id: string): string => `editor.tool.${id}.label`;
const option = (name: string) => page.options().find((o) => o.label === name);
const texts = () => page.options().flatMap((o) => (o.text === undefined ? [] : [o.text]));

/** The core's map access, offered or not: without it, nothing can be typed. */
function offerMapAccess(): void {
    Object.assign((globalThis as { GeoLeaf?: object }).GeoLeaf ?? {}, {
        Introspection: {
            getCapabilityStatus: () => [{ id: "map-access", embarked: true, enabled: true }],
        },
        MapAccess: {
            isEnabled: () => true,
            openFeature: () => true,
            pickPoint: () => Promise.resolve(null),
            pickExtent: () => Promise.resolve(null),
            startPointSession: () => Promise.resolve({ points: () => [], stop: () => undefined }),
        },
    });
}

beforeEach(() => {
    config = {};
    layers = [];
    page = createFakeInterface();
    Object.assign(host.GeoLeaf ?? {}, {
        UI: page.UI,
        Config: {
            get: (key: string, fallback: unknown) => (key === "modules.editor" ? config : fallback),
            getActiveProfile: () => ({ layers }),
        },
    });
    registerDrawTool();
    bindDrawTool({ onToolSelect });
});

afterEach(() => {
    resetDrawTool();
    page.holder.remove();
    delete host.GeoLeaf?.["MapAccess"];
});

describe("typing the points", () => {
    const type = () => option(label("type").replace(".label", ""));

    it("is not offered without the core's pointer", () => {
        toggleDrawTool();
        expect(type()).toBeUndefined();
    });

    it("🛑 a screen reader's press is a mouse's: a button of its own starts the keyboard run", () => {
        offerMapAccess();
        const button = document.body.appendChild(document.createElement("button"));
        button.focus();
        toggleDrawTool();
        expect(type()?.isDisabled).toBe(true);
        page.press(label("point"));
        expect(onToolSelect).toHaveBeenLastCalledWith("point");
        expect(type()?.isDisabled).toBe(false);
        page.press("editor.tool.type");
        expect(onToolSelect).toHaveBeenLastCalledWith("point", button);
        expect(getEditorActiveTool()).toBe("point");
        button.remove();
    });

    it("🛑 gives the focus back to the shape: given up, the run leaves its own button of no use", () => {
        offerMapAccess();
        const group = document.body.appendChild(document.createElement("div"));
        group.innerHTML = '<button aria-pressed="true"></button><button></button>';
        group.querySelectorAll("button")[1]?.focus();
        toggleDrawTool();
        page.press(label("point"));
        page.press("editor.tool.type");
        expect(onToolSelect).toHaveBeenLastCalledWith("point", group.querySelector("button"));
        group.remove();
    });

    it("is of no use while selecting: there is nothing to trace", () => {
        offerMapAccess();
        toggleDrawTool();
        page.press(label("select"));
        expect(type()?.isDisabled).toBe(true);
    });
});

describe("what is offered", () => {
    it("the shapes, the history and the deletion, nothing armed", () => {
        toggleDrawTool();
        expect(page.options().map((o) => o.label)).toEqual(
            ["point", "line", "polyline", "polygon", "select", "undo", "redo", "delete"].map(label)
        );
        expect(page.options().some((o) => o.isPressed)).toBe(false);
    });

    it("only the tools the profile lists", () => {
        config = { enabledTools: ["point", "undo"] };
        toggleDrawTool();
        expect(page.options().map((o) => o.label)).toEqual([label("point"), label("undo")]);
    });

    it("🛑 a shape no layer can receive is of no use, and says why", () => {
        layers = [{ id: "sites", geometry: "point", edition: { create: true } }];
        toggleDrawTool();
        expect(option(label("polygon"))).toMatchObject({
            isDisabled: true,
            description: "editor.tool.noTarget",
        });
        expect(option(label("point"))?.isDisabled).toBe(false);
        expect(option(label("select"))?.isDisabled).toBe(false);
    });
});

describe("a shape armed", () => {
    it("is the only one, tells the engine, and shows its gesture", () => {
        toggleDrawTool();
        page.press(label("point"));
        page.press(label("polygon"));
        expect(onToolSelect.mock.calls).toEqual([["point"], ["polygon"]]);
        expect(page.options().filter((o) => o.isPressed)).toHaveLength(1);
        expect(texts()).toEqual(["editor.tool.shape.hint"]);
        page.press(label("polygon"));
        expect(onToolSelect).toHaveBeenLastCalledWith(null);
        expect(texts()).toEqual([]);
    });

    it("hands its button over when no pointer pressed it", () => {
        toggleDrawTool();
        const button = document.createElement("button");
        page.holder.append(button);
        button.focus();
        page.press(label("point"), true);
        expect(onToolSelect).toHaveBeenCalledWith("point", button);
    });

    it("setEditorActiveTool moves the state, never the engine", () => {
        toggleDrawTool();
        setEditorActiveTool("select");
        expect(option(label("select"))?.isPressed).toBe(true);
        expect(onToolSelect).not.toHaveBeenCalled();
    });

    it("🛑 is disarmed when the tool is left: the map gives its information again", () => {
        toggleDrawTool();
        page.press(label("point"));
        toggleDrawTool();
        expect(page.UI.getOpenMapTool()).toBeNull();
        expect(onToolSelect).toHaveBeenLastCalledWith(null);
        expect(getEditorActiveTool()).toBeNull();
        expect(deactivateActiveTool()).toBe(false);
    });
});

describe("a shape being traced", () => {
    it("is asked about before it is lost", () => {
        let isSketching = false;
        bindDrawTool({ isSketching: () => isSketching });
        toggleDrawTool();
        expect(page.hasUnsavedInput()).toBe(false);
        isSketching = true;
        expect(page.hasUnsavedInput()).toBe(true);
    });

    it("🛑 goes at the first Escape, the tool staying; the next one is the interface's", () => {
        let isSketching = true;
        const dropSketch = vi.fn(() => {
            const wasSketching = isSketching;
            isSketching = false;
            return wasSketching;
        });
        bindDrawTool({ dropSketch });
        toggleDrawTool();
        const escape = () => {
            const e = new KeyboardEvent("keydown", { key: "Escape", cancelable: true });
            document.dispatchEvent(e);
            return e.defaultPrevented;
        };
        expect(escape()).toBe(true);
        expect(escape()).toBe(false);
        toggleDrawTool();
        dropSketch.mockClear();
        escape();
        expect(dropSketch).not.toHaveBeenCalled();
    });
});

describe("the history and the queue", () => {
    it("undo and redo are of use when there is something, and say what", () => {
        const onUndo = vi.fn();
        bindDrawTool({ onUndo });
        toggleDrawTool();
        expect(option(label("undo"))?.isDisabled).toBe(true);
        updateUndoRedoState(true, false, "move");
        expect(option(label("undo"))).toMatchObject({
            isDisabled: false,
            description: "editor.history.undoOf",
        });
        expect(option(label("redo"))?.isDisabled).toBe(true);
        page.press(label("undo"));
        expect(onUndo).toHaveBeenCalledOnce();
    });

    it("the writes that wait are counted, kept while the tool does not run, and listed on demand", () => {
        const onPendingBadgeClick = vi.fn();
        bindDrawTool({ onPendingBadgeClick });
        updatePendingQueueCount(3);
        toggleDrawTool();
        expect(option("3")?.description).toBe("editor.sync.pending");
        page.press("3");
        expect(onPendingBadgeClick).toHaveBeenCalledOnce();
        updatePendingQueueCount(1);
        expect(option("1")?.description).toBe("editor.sync.pending_one");
        updatePendingQueueCount(0);
        expect(page.options().some((o) => o.icon === "offline")).toBe(false);
    });
});
