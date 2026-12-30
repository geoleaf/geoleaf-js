/**
 * One tool at a time, and nothing typed is lost without the user's word.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
    closeMapTool,
    getOpenMapTool,
    leaveMapTool,
    openMapTool,
    registerMapTool,
    setToolHost,
} from "../../src/kernel/ui/map-tools.ts";

const calls: string[] = [];
/** The answer to the question « lose the input? », held until a test gives it. */
let leave: (() => void) | null = null;
const show = vi.fn();
const onRun = vi.fn();
const onDeclare = vi.fn();

function declare(id: string, hasUnsavedInput?: () => boolean): void {
    registerMapTool({
        id,
        start: () => void calls.push(`start ${id}`),
        stop: () => void calls.push(`stop ${id}`),
        ...(hasUnsavedInput && { hasUnsavedInput }),
    });
}

beforeEach(() => {
    calls.length = 0;
    leave = null;
    setToolHost({ zone: { show }, askToLeave: (go) => void (leave = go), onRun, onDeclare });
});
afterEach(() => {
    setToolHost(null);
    vi.clearAllMocks();
});

describe("map tools", () => {
    it("stops the running tool before starting another", () => {
        declare("a");
        declare("b");
        openMapTool("a");
        expect(openMapTool("b")).toBe(true);
        expect(calls).toEqual(["start a", "stop a", "start b"]);
        expect(getOpenMapTool()).toBe("b");
    });

    it("does not start the running tool again", () => {
        declare("a");
        openMapTool("a");
        openMapTool("a");
        expect(calls).toEqual(["start a"]);
    });

    it("asks before losing an input: refused, nothing moves; accepted, the other starts", () => {
        declare("a", () => true);
        declare("b");
        openMapTool("a");
        openMapTool("b");
        expect(getOpenMapTool()).toBe("a");
        expect(calls).toEqual(["start a"]);
        leave?.();
        expect(calls).toEqual(["start a", "stop a", "start b"]);
    });

    it("asks too when the tool is simply closed", () => {
        declare("a", () => true);
        openMapTool("a");
        closeMapTool();
        expect(getOpenMapTool()).toBe("a");
        leave?.();
        expect(getOpenMapTool()).toBeNull();
    });

    it("closes only the tool named", () => {
        declare("a");
        openMapTool("a");
        closeMapTool("b");
        expect(getOpenMapTool()).toBe("a");
        closeMapTool("a");
        expect(getOpenMapTool()).toBeNull();
        expect(show).toHaveBeenLastCalledWith([]);
    });

    it("survives a tool that throws, at each step", () => {
        const fail = (): never => {
            throw new Error("plugin");
        };
        registerMapTool({ id: "bad-start", start: fail, stop: fail, hasUnsavedInput: fail });
        expect(openMapTool("bad-start")).toBe(true);
        expect(getOpenMapTool()).toBeNull();
        registerMapTool({
            id: "bad-stop",
            start: () => undefined,
            stop: fail,
            hasUnsavedInput: fail,
        });
        openMapTool("bad-stop");
        const next = vi.fn();
        leaveMapTool(next);
        expect(next).toHaveBeenCalledOnce();
        expect(getOpenMapTool()).toBeNull();
    });

    it("refuses an unknown tool, and any tool when no interface serves them", () => {
        declare("a");
        expect(openMapTool("nobody")).toBe(false);
        setToolHost(null);
        expect(openMapTool("a")).toBe(false);
    });

    it("stops the running tool without asking when the interface leaves", () => {
        declare("a", () => true);
        openMapTool("a");
        setToolHost(null);
        expect(calls).toEqual(["start a", "stop a"]);
        expect(leave).toBeNull();
    });

    it("tells a declaration from a run", () => {
        declare("a");
        expect(onDeclare).toHaveBeenCalledOnce();
        expect(onRun).not.toHaveBeenCalled();
        openMapTool("a");
        expect(onRun).toHaveBeenCalledOnce();
        expect(onDeclare).toHaveBeenCalledOnce();
    });
});
