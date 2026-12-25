/** The sheet's default title: the profile's label, the theme on screen under it. */
import { afterEach, describe, expect, it } from "vitest";
import { profileTitle, themeSubtitle } from "../default-title.js";
import { buildModalDom } from "../modal-dom.js";
import { getPrintConfig } from "../config.js";

const g = globalThis as { GeoLeaf?: unknown };
const PROFILE = {
    label: "  The island ",
    themes: {
        themes: [
            { id: "relief", label: "Relief" },
            { id: "walks", label: "Walks" },
        ],
    },
};

function host(profile: unknown, theme: string | null, print: Record<string, unknown> = {}): void {
    g.GeoLeaf = {
        Config: {
            get: (key: string, def?: unknown) => (key === "modules.print" ? print : def),
            getActiveProfile: () => profile,
        },
        ThemeSelector: { getCurrentTheme: () => theme },
    };
}

/** The title the preview opens with. */
function opened(opts: { title?: string } = {}): string {
    return buildModalDom({
        getLabel: (key: string) => key,
        config: getPrintConfig(),
        opts,
        lockedScale: 10000,
        currentFormat: "A4",
        hasLegend: false,
        hasMeasure: false,
    }).titleInput.value;
}

afterEach(() => {
    delete g.GeoLeaf;
});

describe("the default title", () => {
    it("is the profile's label, and the theme's label goes under it", () => {
        host(PROFILE, "walks");
        expect(profileTitle()).toBe("The island");
        expect(themeSubtitle()).toBe("Walks");
        expect(opened()).toBe("The island");
    });

    it("gives way to the configured title, then to the caller's, an empty one included", () => {
        host(PROFILE, "walks", { title: "Configured" });
        expect(opened()).toBe("Configured");
        expect(opened({ title: "Asked" })).toBe("Asked");
        expect(opened({ title: "" })).toBe("");
    });

    it("is empty when the host names neither", () => {
        host({ themes: null }, "walks");
        expect(profileTitle() + themeSubtitle()).toBe("");
        host(PROFILE, "unknown");
        expect(themeSubtitle()).toBe("");
        delete g.GeoLeaf;
        expect(profileTitle() + themeSubtitle()).toBe("");
    });
});
