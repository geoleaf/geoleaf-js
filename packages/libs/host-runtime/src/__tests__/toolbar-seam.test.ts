/*!
 * @geoleaf/host-runtime — toolbar-seam tests
 * © 2026 Mattieu Pottier — MIT License
 *
 * @vitest-environment happy-dom
 *
 * The seam listens on `document`, so this suite opts into a DOM (the package default is
 * `node`). The no-DOM arm is exercised by removing `document` for one test.
 */
import { describe, it, expect, vi, afterEach } from "vitest";
import { onToolbarAction } from "../toolbar-seam.js";

const stops: Array<() => void> = [];

function fire(detail: unknown): void {
    document.dispatchEvent(new CustomEvent("geoleaf:toolbar:action", { detail }));
}

afterEach(() => {
    while (stops.length) stops.pop()?.();
    vi.unstubAllGlobals();
});

describe("onToolbarAction", () => {
    it("calls the handler with the detail of its own action", () => {
        const handler = vi.fn();
        stops.push(onToolbarAction("table", handler));
        const element = document.createElement("button");

        fire({ action: "table", element });

        expect(handler).toHaveBeenCalledTimes(1);
        expect(handler).toHaveBeenCalledWith({ action: "table", element });
    });

    it("answers every action of a list, and says which one fired", () => {
        const handler = vi.fn();
        stops.push(onToolbarAction(["editor", "editor-export-session"], handler));

        fire({ action: "editor" });
        fire({ action: "editor-export-session" });

        expect(handler.mock.calls.map(([d]) => d.action)).toEqual([
            "editor",
            "editor-export-session",
        ]);
    });

    it("ignores an action addressed to another plugin", () => {
        const handler = vi.fn();
        stops.push(onToolbarAction("table", handler));

        fire({ action: "print" });

        expect(handler).not.toHaveBeenCalled();
    });

    it("ignores an event without a detail or without a string action", () => {
        const handler = vi.fn();
        stops.push(onToolbarAction("table", handler));

        fire(undefined);
        fire(null);
        fire({});
        fire({ action: 42 });

        expect(handler).not.toHaveBeenCalled();
    });

    it("stops listening once unsubscribed, and a second call is harmless", () => {
        const handler = vi.fn();
        const stop = onToolbarAction("table", handler);

        stop();
        stop();
        fire({ action: "table" });

        expect(handler).not.toHaveBeenCalled();
    });

    it("subscribes nothing and returns a no-op without a document", () => {
        vi.stubGlobal("document", undefined);
        const handler = vi.fn();

        const stop = onToolbarAction("table", handler);

        expect(() => stop()).not.toThrow();
        vi.unstubAllGlobals();
        fire({ action: "table" });
        expect(handler).not.toHaveBeenCalled();
    });
});
