/**
 * @geoleaf-plugins/position-share — the step registered for "forget this device"
 *
 * The host's `GeoLeaf.Storage.forgetDevice()` asks each plugin to erase what it keeps. This
 * plugin keeps an identifier in `localStorage` and may be sending a position: the step it
 * registers stops the emitter — whether or not it was sending the identifier, which
 * `profile-authority.test.ts` holds — and erases it. The real `entry.ts` is loaded against a
 * mocked namespace, and the step is the one it handed to the host.
 */
import { describe, it, expect, vi, beforeAll, afterAll } from "vitest";

const registerForgetStep = vi.fn();
const ID_KEY = "geoleaf.position-share.clientId";
const MINTED_KEY = "geoleaf.position-share.clientIdMintedAt";

beforeAll(async () => {
    (globalThis as Record<string, unknown>).GeoLeaf = {
        I18n: { registerLang: vi.fn() },
        plugins: { register: vi.fn() },
        registry: { register: vi.fn() },
        Config: { get: () => ({}) },
        Log: { warn: vi.fn(), info: vi.fn() },
        Storage: { registerForgetStep },
    };
    await import("../entry.js");
});

afterAll(() => {
    delete (globalThis as Record<string, unknown>).GeoLeaf;
});

describe("position-share — forget step", () => {
    it("is registered under the plugin's id", () => {
        expect(registerForgetStep).toHaveBeenCalledTimes(1);
        expect(registerForgetStep.mock.calls[0]?.[0]).toBe("position-share");
        expect(typeof registerForgetStep.mock.calls[0]?.[1]).toBe("function");
    });

    it("erases the identifier", async () => {
        const { getClientId } = await import("../client-id.js");
        const before = getClientId();
        expect(localStorage.getItem(ID_KEY)).toBe(before);

        const step = registerForgetStep.mock.calls[0]?.[1] as () => void;
        step();

        expect(localStorage.getItem(ID_KEY)).toBeNull();
        expect(localStorage.getItem(MINTED_KEY)).toBeNull();
        expect(getClientId()).not.toBe(before);
    });

    it("🛑 says it when the browser refuses, where `clearClientId` stays silent", async () => {
        const { clearClientId } = await import("../client-id.js");
        const step = registerForgetStep.mock.calls[0]?.[1] as () => void;
        vi.stubGlobal("localStorage", {
            getItem: () => null,
            setItem: () => undefined,
            removeItem: () => {
                throw new Error("storage refused");
            },
        });
        try {
            expect(() => clearClientId()).not.toThrow();
            expect(() => step()).toThrow("storage refused");
        } finally {
            vi.unstubAllGlobals();
        }
    });
});
