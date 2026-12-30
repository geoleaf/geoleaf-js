/**
 * Integration tests — profile-switcher wiring (capability S1).
 *
 * Checks the two joins a unit test cannot see:
 *   - the installer is actually carried by the shipped preset manifest;
 *   - the installer's shape (declaration / globals / module) matches the contract.
 */

import { describe, expect, it } from "vitest";

const { FULL } = await import("../../../src/presets/manifest.full.ts");
const { PROFILE_SWITCHER_INSTALLER } =
    await import("../../../src/capabilities/profile-switcher/install.ts");
const { ProfileSwitcherModule } =
    await import("../../../src/capabilities/profile-switcher/module.ts");

/** Narrow a value the test relies on; throws, like the untyped access it replaces. */
function must<T>(value: T | null | undefined, what: string): T {
    if (value == null) throw new Error(`missing: ${what}`);
    return value;
}

describe("preset manifest wiring", () => {
    it("ships the profile-switcher installer", () => {
        expect(FULL.capabilities).toContain(PROFILE_SWITCHER_INSTALLER);
    });

    it("est APPENDU après les capacités préexistantes — l'ordre est observable", () => {
        // Registration order is observable through introspection, and the golden master
        // asserts on it. The invariant is NOT "profile-switcher is the very last entry"
        // — a later sprint appends its own capability behind it, and S2
        // (language-switcher) did exactly that. The invariant is "it was appended, so no
        // PRIOR index moved". `vector-tiles` was the last pre-existing capability when
        // S1 landed.
        const ids = FULL.capabilities.map((c) => c.declaration.id);
        expect(ids.indexOf("profile-switcher")).toBeGreaterThan(ids.indexOf("vector-tiles"));
    });

    it("exposes exactly one declaration id, matching the capability", () => {
        expect(PROFILE_SWITCHER_INSTALLER.declaration.id).toBe("profile-switcher");
    });

    it("mounts GeoLeaf.ProfileSwitcher through registerGlobals", () => {
        const gl: { ProfileSwitcher?: Record<string, unknown> } = {};
        PROFILE_SWITCHER_INSTALLER.registerGlobals(gl);
        expect(gl.ProfileSwitcher).toBeDefined();
        expect(typeof must(gl.ProfileSwitcher, "ProfileSwitcher").list).toBe("function");
        expect(typeof must(gl.ProfileSwitcher, "ProfileSwitcher").switchTo).toBe("function");
        expect(typeof must(gl.ProfileSwitcher, "ProfileSwitcher").current).toBe("function");
        expect(typeof must(gl.ProfileSwitcher, "ProfileSwitcher").isEnabled).toBe("function");
        expect(typeof must(gl.ProfileSwitcher, "ProfileSwitcher").getConfig).toBe("function");
    });

    it("builds a module declaring the geojson dependency", () => {
        const mod = must(PROFILE_SWITCHER_INSTALLER.createModule, "createModule")();
        expect(mod).toBeInstanceOf(ProfileSwitcherModule);
        expect(mod.id).toBe("profile-switcher");
        expect(mod.dependencies).toContain("geojson");
    });
});
