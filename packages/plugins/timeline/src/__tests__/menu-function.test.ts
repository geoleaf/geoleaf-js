/*!
 * @geoleaf-plugins/timeline — tests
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

describe("timeline.bar", () => {
    it.each([
        ["a layer is dated", true, { layers: [{ id: "a", time: { field: "d" } }] }],
        ["a basemap is dated", true, { basemaps: { a: { time: { values: [] } } } }],
        ["nothing is dated", false, { layers: [{ id: "a" }, null], basemaps: { b: {} } }],
        ["the profile is empty", false, {}],
    ])("is offered when %s: %s", async (_when, isOffered, profile) => {
        const slot = await load(profile);
        expect(slot.functions.map((f) => f.id)).toEqual(["timeline.bar"]);
        expect(slot.isAvailable()).toBe(isOffered);
    });
});
