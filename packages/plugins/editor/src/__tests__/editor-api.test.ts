/** The teardown behind `GeoLeaf.Editor.destroy()`: the tool left, then the wiring undone, once. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const left = vi.hoisted(() => ({ resetDrawTool: vi.fn() }));
vi.mock("../sub-menu/draw-tool.js", () => ({ resetDrawTool: left.resetDrawTool }));

import { destroyEditor, setDestroyHook } from "../editor-api.js";

describe("destroyEditor", () => {
    beforeEach(() => destroyEditor());

    it("leaves the tool, with or without a wiring", () => {
        vi.clearAllMocks();
        destroyEditor();
        expect(left.resetDrawTool).toHaveBeenCalledTimes(1);
    });

    // Two callers reach the same teardown — the host and the application's `unmount()`. The
    // second finds a hook that already ran: running it again would undo the wiring of the NEXT map.
    it("🛑 runs the last hook registered, once", () => {
        const first = vi.fn();
        const second = vi.fn();
        setDestroyHook(first);
        setDestroyHook(second);
        destroyEditor();
        destroyEditor();
        expect(first).not.toHaveBeenCalled();
        expect(second).toHaveBeenCalledTimes(1);
    });

    it("a hook that throws is still dropped", () => {
        const hook = vi.fn(() => {
            throw new Error("the map is gone");
        });
        setDestroyHook(hook);
        expect(() => destroyEditor()).toThrow("the map is gone");
        expect(() => destroyEditor()).not.toThrow();
        expect(hook).toHaveBeenCalledTimes(1);
    });
});
