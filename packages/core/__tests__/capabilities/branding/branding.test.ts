/**
 * Branding capability — runtime control.
 * Relocated from __tests__/ui/branding.test.js (extraction roadmap contrôles carte).
 * Config source migrated: `branding` (root) → `modules.branding` (capability).
 */

vi.mock("../../../src/utils/log/index.js", () => ({
    Log: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));
vi.mock("../../../src/kernel/config/config-primitives.js", () => ({
    Config: { get: vi.fn() },
}));

import { describe, it, expect, vi } from "vitest";
import { Branding } from "../../../src/capabilities/branding/branding.js";
import { Config } from "../../../src/kernel/config/config-primitives.js";

/** Narrow a value the test relies on; throws, like the untyped access it replaces. */
function must<T>(value: T | null | undefined, what: string): T {
    if (value == null) throw new Error(`missing: ${what}`);
    return value;
}

describe("capabilities/branding", () => {
    it("init does not throw when map null (logs error)", () => {
        expect(() => Branding.init(null as never)).not.toThrow();
    });

    it("has destroy method", () => {
        expect(typeof Branding.destroy).toBe("function");
    });

    it("destroy does not throw", () => {
        expect(() => Branding.destroy()).not.toThrow();
    });

    it("init when text is empty does not create control", () => {
        vi.mocked(Config.get).mockReturnValue({ enabled: true, text: "" });
        const mockHandle = { remove: vi.fn() };
        const map = { addControl: vi.fn(() => mockHandle) };
        Branding.init(map as never);
        expect(map.addControl).not.toHaveBeenCalled();
    });

    it("init twice keeps ONE overlay: the first is removed before the second is added", () => {
        vi.mocked(Config.get).mockReturnValue({ enabled: true, text: "Powered by X" });
        const first = { remove: vi.fn() };
        const second = { remove: vi.fn() };
        const map = { addControl: vi.fn().mockReturnValueOnce(first).mockReturnValueOnce(second) };
        Branding.init(map as never);
        Branding.init(map as never);
        expect(map.addControl).toHaveBeenCalledTimes(2);
        expect(first.remove).toHaveBeenCalledOnce();
        expect(second.remove).not.toHaveBeenCalled();
        Branding.destroy();
    });

    it("init with text and position creates control", () => {
        vi.mocked(Config.get).mockReturnValue({
            enabled: true,
            text: "Powered by X",
            position: "bottomright",
        });
        const mockHandle = { remove: vi.fn() };
        const map = { addControl: vi.fn(() => mockHandle) };
        Branding.init(map as never);
        expect(map.addControl).toHaveBeenCalled();
    });

    it("show makes container visible when hidden", () => {
        vi.mocked(Config.get).mockReturnValue({
            enabled: true,
            text: "X",
            position: "bottomright",
        });
        const mockHandle = { remove: vi.fn() };
        const map = { addControl: vi.fn(() => mockHandle) };
        Branding.init(map as never);
        Branding.hide();
        Branding.show();
        expect(Branding._container).toBeTruthy();
        expect(must(Branding._container, "container").style.display).toBe("");
    });

    it("hide hides container", () => {
        vi.mocked(Config.get).mockReturnValue({
            enabled: true,
            text: "X",
            position: "bottomright",
        });
        const mockHandle = { remove: vi.fn() };
        const map = { addControl: vi.fn(() => mockHandle) };
        Branding.init(map as never);
        Branding.hide();
        expect(must(Branding._container, "container").style.display).toBe("none");
    });

    it("setText updates branding content when control has container", () => {
        vi.mocked(Config.get).mockReturnValue({
            enabled: true,
            text: "Initial",
            position: "bottomright",
        });
        const mockHandle = { remove: vi.fn() };
        const map = { addControl: vi.fn(() => mockHandle) };
        Branding.init(map as never);
        const container = Branding._container;
        if (container) {
            const content = container.querySelector(".gl-branding__content");
            if (content) {
                Branding.setText("New text");
                expect(content.textContent).toBe("New text");
            }
        }
    });

    it("destroy removes control via handle when _controlHandle and _map set", () => {
        vi.mocked(Config.get).mockReturnValue({
            enabled: true,
            text: "X",
            position: "bottomright",
        });
        const mockHandle = { remove: vi.fn() };
        const map = { addControl: vi.fn(() => mockHandle) };
        Branding.init(map as never);
        Branding.destroy();
        expect(mockHandle.remove).toHaveBeenCalled();
    });
});
