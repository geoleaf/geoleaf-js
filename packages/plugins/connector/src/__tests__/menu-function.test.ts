/*!
 * @geoleaf-plugins/connector — tests
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/** The menu function of the plugin: declared before the boot, offered only when it has a use. */
import { afterEach, describe, expect, it, vi } from "vitest";

interface Slot {
    isAvailable(): boolean;
    functions: { id: string }[];
}

/** Loads the plugin before the boot of a page whose active profile is `profile`. */
async function load(profile: object): Promise<Slot> {
    const register = vi.fn();
    vi.stubGlobal("GeoLeaf", {
        registry: { register, isInitialized: () => false },
        Config: { getActiveProfile: () => profile },
    });
    await import("../entry.js");
    return (register.mock.calls[0]?.[0] as { ui: Slot }).ui;
}

afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
});

describe("connector.account", () => {
    it.each([
        ["the profile asks for it", true, { ui: { showCredentialButton: true } }],
        ["nobody asks for it", false, { ui: {} }],
    ])("is offered when %s: %s", async (_when, isOffered, profile) => {
        const slot = await load(profile);
        expect(slot.functions.map((f) => f.id)).toEqual(["connector.account"]);
        expect(slot.isAvailable()).toBe(isOffered);
    });
});
