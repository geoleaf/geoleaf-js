/**
 * Integration tests — language-switcher wiring (S2).
 *
 * Verifies the joins a unit test does not see: the installer is carried by
 * the shipped manifest, its shape respects the contract, and the desktop tab
 * strip really emits the seam the capability subscribes to.
 */

import { afterEach, beforeEach, describe, expect, it } from "vitest";

const { FULL } = await import("../../../src/presets/manifest.full.ts");
const { LANGUAGE_SWITCHER_INSTALLER } =
    await import("../../../src/capabilities/language-switcher/install.ts");
const { LanguageSwitcherModule } =
    await import("../../../src/capabilities/language-switcher/module.ts");
const { initDesktopPanel, destroyDesktopPanel } =
    await import("../../../src/kernel/ui/desktop/desktop-panel.ts");

/** Narrow a value the test relies on; throws, like the untyped access it replaces. */
function must<T>(value: T | null | undefined, what: string): T {
    if (value == null) throw new Error(`missing: ${what}`);
    return value;
}

describe("preset manifest wiring", () => {
    it("ships the language-switcher installer", () => {
        expect(FULL.capabilities).toContain(LANGUAGE_SWITCHER_INSTALLER);
    });

    it("est APPENDU après les capacités préexistantes", () => {
        // Same invariant as before: what matters is that no EARLIER index
        // moves, not being the very last entry (later work will append behind).
        const ids = FULL.capabilities.map((c) => c.declaration.id);
        expect(ids.indexOf("language-switcher")).toBeGreaterThan(ids.indexOf("vector-tiles"));
    });

    it("mounts GeoLeaf.LanguageSwitcher through registerGlobals", () => {
        const gl: { LanguageSwitcher?: Record<string, unknown> } = {};
        LANGUAGE_SWITCHER_INSTALLER.registerGlobals(gl);
        expect(typeof must(gl.LanguageSwitcher, "LanguageSwitcher").list).toBe("function");
        expect(typeof must(gl.LanguageSwitcher, "LanguageSwitcher").current).toBe("function");
        expect(typeof must(gl.LanguageSwitcher, "LanguageSwitcher").switchTo).toBe("function");
        expect(typeof must(gl.LanguageSwitcher, "LanguageSwitcher").isEnabled).toBe("function");
        expect(typeof must(gl.LanguageSwitcher, "LanguageSwitcher").getConfig).toBe("function");
    });

    it("builds a module declaring the geojson dependency", () => {
        const mod = must(LANGUAGE_SWITCHER_INSTALLER.createModule, "createModule")();
        expect(mod).toBeInstanceOf(LanguageSwitcherModule);
        expect(mod.id).toBe("language-switcher");
        expect(mod.dependencies).toContain("geojson");
    });
});

describe("le kernel émet réellement le seam du bandeau d'onglets", () => {
    let received: { tabs: HTMLElement } | undefined;
    const capture = (e: Event) => {
        received = (e as CustomEvent<{ tabs: HTMLElement }>).detail;
    };

    beforeEach(() => {
        document.body.innerHTML = "";
        received = undefined;
        document.addEventListener("geoleaf:desktop-panel:tabs-ready", capture);
    });

    afterEach(() => {
        document.removeEventListener("geoleaf:desktop-panel:tabs-ready", capture);
        destroyDesktopPanel();
    });

    it("dispatche geoleaf:desktop-panel:tabs-ready à la construction du panneau", () => {
        // A seam nobody emits would leave every unit test green while the
        // button never appears.
        const glMain = document.createElement("div");
        glMain.className = "gl-main";
        document.body.appendChild(glMain);

        initDesktopPanel({ glMain });

        expect(received).toBeDefined();
        expect(must(received, "detail").tabs.classList.contains("gl-rp-tabs")).toBe(true);
        // The insertion point the capability depends on: the theme toggle is
        // present, and the language button goes right before it.
        expect(must(received, "detail").tabs.querySelector(".gl-rp-theme-toggle")).not.toBeNull();
    });
});
