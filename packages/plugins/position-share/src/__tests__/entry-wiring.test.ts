/**
 * @geoleaf-plugins/position-share — entry wiring
 *
 * `entry.ts` is excluded from the coverage report (it is glue, not logic), but the wiring it
 * performs is exactly the part that fails SILENTLY: a slot nobody registers, or a listener that
 * calls a method which no longer exists, both look fine from the outside. These assertions run
 * the real module against a mocked namespace.
 *
 * The module is loaded ONCE for the whole file, and that is not a convenience. Its
 * `geoleaf:toolbar:action` listener is permanent — no `{ once: true }` — and `document` survives
 * `vi.resetModules()`, so one load per test would leave a listener behind each time and every
 * exact call count would drift upward with the test order.
 */
import { createFakeInterface } from "@geoleaf/build-config/vitest/fake-interface.mjs";
import { describe, it, expect, vi, beforeAll, beforeEach, afterAll } from "vitest";

interface RegisteredSlot {
    id: string;
    ui?: {
        functions?: readonly { profileKey?: string; action?: string }[];
    };
}

const registerLang = vi.fn();
const registerPlugin = vi.fn();
const registerSlot = vi.fn();
let page: ReturnType<typeof createFakeInterface>;

beforeAll(async () => {
    page = createFakeInterface();
    (globalThis as Record<string, unknown>).GeoLeaf = {
        UI: page.UI,
        I18n: { registerLang },
        plugins: { register: registerPlugin },
        registry: { register: registerSlot },
        Config: { get: () => ({}) },
        Log: { warn: vi.fn(), info: vi.fn() },
    };
    await import("../entry.js");
});

beforeEach(() => page.UI.closePane());

afterAll(() => {
    delete (globalThis as Record<string, unknown>).GeoLeaf;
});

describe("entry.ts wiring", () => {
    it("mounts the namespace on the host", () => {
        const host = (globalThis as Record<string, unknown>).GeoLeaf as Record<string, unknown>;
        expect(typeof host.PositionShare).toBe("object");
    });

    it("registers the plugin with the documented manifest", () => {
        expect(registerPlugin).toHaveBeenCalledTimes(1);
        const [id, manifest] = registerPlugin.mock.calls[0] as [
            string,
            { requires: string[]; optional: string[]; label: string },
        ];
        expect(id).toBe("position-share");
        expect(manifest.label).toBe("GeoLeaf Position Share");
        expect(manifest.requires).toEqual([]);
        // Both are CONDITIONAL dependencies, each tied to one configuration key.
        expect(manifest.optional).toEqual(["realtime-layer", "websocket"]);
    });

    it("declares its language files before anything reads a label", () => {
        expect(registerLang).toHaveBeenCalledWith(
            "position-share",
            expect.objectContaining({ fr: expect.any(Function), en: expect.any(Function) }),
            expect.any(Object)
        );
    });

    // INV-CONFIG: the button must obey the SAME profile branch `config.ts` reads. The scaffold
    // wrote `ui.show<Namespace>` until 08/08/2026 — two keys, two casings, and a button that
    // stayed invisible with nothing in the output to say why.
    it("declares its menu function under modules.<id>, never ui.showXxx", () => {
        expect(registerSlot).toHaveBeenCalledTimes(1);
        const [slot] = registerSlot.mock.calls[0] as [RegisteredSlot];
        expect(slot.id).toBe("position-share");
        expect(slot.ui?.functions).toEqual([
            expect.objectContaining({
                profileKey: "modules.position-share.showButton",
                action: "position-share",
            }),
        ]);
    });

    it("opens its panel on the action of its function, and starts nothing by itself", () => {
        document.dispatchEvent(
            new CustomEvent("geoleaf:toolbar:action", { detail: { action: "position-share" } })
        );
        expect(page.UI.getOpenPanel()).toBe("position-share.panel");
        expect(page.holder.querySelector('[role="switch"]')?.getAttribute("aria-checked")).toBe(
            "false"
        );
    });

    it("ignores the actions addressed to another plugin", () => {
        document.dispatchEvent(
            new CustomEvent("geoleaf:toolbar:action", { detail: { action: "table" } })
        );
        expect(page.UI.getOpenPanel()).toBeNull();
    });
});
