/**
 * @geoleaf-plugins/elevation-profile — the step registered for "forget this device"
 *
 * An offline preparation keeps the altitudes of the lines it prepared, in the plugin's own
 * database. `GeoLeaf.Storage.forgetDevice()` erases what the application left on the device: the
 * plugin hands it a step that empties that database, every profile together.
 */
import { IDBFactory } from "fake-indexeddb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { forgetAllKept, readKept, writeKept } from "../kept-elevations.js";

const kept = { elevations: new Float64Array([10, 20, 30]), credits: ["Source"] };

beforeEach(() => {
    vi.stubGlobal("indexedDB", new IDBFactory());
});

afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
});

describe("elevation-profile — forget step", () => {
    it("empties the kept altitudes of every profile", async () => {
        expect(await writeKept("line-a", "profile-1", kept)).toBe(true);
        expect(await writeKept("line-b", "profile-2", kept)).toBe(true);

        await forgetAllKept();

        expect(await readKept("line-a", 3)).toBeNull();
        expect(await readKept("line-b", 3)).toBeNull();
    });

    it("does not throw where there is no database", async () => {
        vi.stubGlobal("indexedDB", undefined);
        await expect(forgetAllKept()).resolves.toBeUndefined();
    });

    it("🛑 rejects when the database refuses, so that what stayed is said", async () => {
        vi.stubGlobal("indexedDB", {
            open: () => {
                throw new Error("database refused");
            },
        });
        await expect(forgetAllKept()).rejects.toThrow("database refused");
    });

    it("is what the entry hands to the host, under the plugin's id", async () => {
        const registerForgetStep = vi.fn<(id: string, step: () => unknown) => void>();
        vi.stubGlobal("GeoLeaf", { Storage: { registerForgetStep } });
        await import("../entry.js");

        expect(registerForgetStep).toHaveBeenCalledTimes(1);
        expect(registerForgetStep.mock.calls[0]?.[0]).toBe("elevation-profile");
        await writeKept("line-a", "profile-1", kept);
        await registerForgetStep.mock.calls[0]?.[1]();
        expect(await readKept("line-a", 3)).toBeNull();
    });
});
