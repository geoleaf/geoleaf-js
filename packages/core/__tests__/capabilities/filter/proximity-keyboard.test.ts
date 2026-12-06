/**
 * The proximity centre designated with the keyboard: through `GeoLeaf.MapAccess.pickPoint`,
 * then the very handler a click runs. Without the capability, `false` and one console line.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const warn = vi.fn();
vi.mock("../../../src/utils/general/di-accessors.js", async (orig) => ({
    ...(await orig<Record<string, unknown>>()),
    getLog: () => ({ warn, info: vi.fn(), error: vi.fn(), debug: vi.fn() }),
}));

const { pickProximityPointWithKeyboard, canPickProximityWithKeyboard } =
    await import("../../../src/capabilities/filter/panel/proximity/proximity-keyboard.js");
const { ProximityState } =
    await import("../../../src/capabilities/filter/panel/proximity/proximity-state.js");

const g = globalThis as Record<string, unknown>;

beforeEach(() => {
    warn.mockClear();
});

afterEach(() => {
    ProximityState.clickHandler = null;
    delete g["GeoLeaf"];
});

describe("pickProximityPointWithKeyboard", () => {
    it("🛑 places the picked point through the click handler", async () => {
        const pickPoint = vi.fn(() => Promise.resolve({ lng: 55.5, lat: -21.1 }));
        g["GeoLeaf"] = { MapAccess: { pickPoint } };
        const handler = vi.fn();
        ProximityState.clickHandler = handler;
        expect(canPickProximityWithKeyboard()).toBe(true);
        await expect(pickProximityPointWithKeyboard()).resolves.toBe(true);
        expect(pickPoint).toHaveBeenCalledWith({ prompt: expect.any(String) });
        expect(handler).toHaveBeenCalledWith({ latlng: { lat: -21.1, lng: 55.5 } });
    });

    it("a cancelled pointer places nothing", async () => {
        g["GeoLeaf"] = { MapAccess: { pickPoint: () => Promise.resolve(null) } };
        const handler = vi.fn();
        ProximityState.clickHandler = handler;
        await expect(pickProximityPointWithKeyboard()).resolves.toBe(false);
        expect(handler).not.toHaveBeenCalled();
    });

    it("does not open the pointer when proximity waits for no centre", async () => {
        const pickPoint = vi.fn();
        g["GeoLeaf"] = { MapAccess: { pickPoint } };
        await expect(pickProximityPointWithKeyboard()).resolves.toBe(false);
        expect(pickPoint).not.toHaveBeenCalled();
    });

    it("without map-access: false, and said once in the console", async () => {
        g["GeoLeaf"] = {};
        ProximityState.clickHandler = vi.fn();
        expect(canPickProximityWithKeyboard()).toBe(false);
        await pickProximityPointWithKeyboard();
        await pickProximityPointWithKeyboard();
        expect(warn).toHaveBeenCalledTimes(1);
    });
});
