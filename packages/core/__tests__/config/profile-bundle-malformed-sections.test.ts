/**
 * A profile bundle is a file a server hands over: its sections are READ, not asserted.
 *
 * The profile schema refuses a malformed section at build time. Nothing refused it at run
 * time: every section of the bundle was cast to an object, so a `null`, a text or a number
 * went on as one and failed far from here — a property read on `null`, three modules later.
 * Each case below hands the reader one malformed part and holds it to the same answer: the
 * part is dropped, a warning names it, and the profile is still assembled.
 */

import { afterEach, describe, expect, it, vi } from "vitest";

const { ProfileLoader } = await import("../../src/kernel/config/profile-loader.ts");

const profile = { id: "fixture", Files: {} };

function assemble(extra: Record<string, unknown>): {
    out: Record<string, unknown>;
    warnings: string[];
} {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const out = ProfileLoader._processBundle(
        { _profileId: "fixture", layersFile: { layers: [] }, layerConfigs: {}, ...extra },
        profile,
        "/profiles/fixture",
        "fixture"
    );
    const warnings = warn.mock.calls.map((c) => c.map(String).join(" "));
    return { out, warnings };
}

afterEach(() => vi.restoreAllMocks());

describe("profile bundle — a section that is not a JSON object", () => {
    it.each([
        ["ui", "a text"],
        ["basemaps", 42],
        ["features", ["a", "list"]],
        ["modules", true],
        ["themes", "a text"],
        ["mapping", 7],
    ])("drops `%s` and names it", (name, value) => {
        const { out, warnings } = assemble({ [name]: value });
        expect(typeof out).toBe("object");
        expect(warnings.some((w) => w.includes(`"${name}"`) && w.includes("ignored"))).toBe(true);
    });

    it("reads a section set to null as absent, without a warning", () => {
        const { out, warnings } = assemble({ ui: null, themes: null });
        expect(out.themes ?? null).toBeNull();
        expect(warnings.filter((w) => w.includes("bundle section"))).toEqual([]);
    });

    it("never hands a malformed section over as the profile's own", () => {
        const { out } = assemble({ themes: "a text", mapping: 7 });
        expect(out.themes ?? null).toBeNull();
        expect(out.mapping ?? null).toBeNull();
    });
});

describe("profile bundle — layers", () => {
    it("keeps the layer entries that are objects and drops the rest", () => {
        const { out, warnings } = assemble({
            layersFile: { layers: [null, "a text", 3, { id: "kept" }] },
            layerConfigs: { kept: { id: "kept", label: "Kept" } },
        });
        const layers = out.layers as { id: string }[];
        expect(layers.map((l) => l.id)).toEqual(["kept"]);
        expect(warnings.some((w) => w.includes('"layers"') && w.includes("3 entry"))).toBe(true);
    });

    it("drops a bundled layer configuration that is not an object", () => {
        const { out, warnings } = assemble({
            layersFile: { layers: [{ id: "a", configFile: "layers/a/a_config.json" }] },
            layerConfigs: { a: null },
        });
        expect(Array.isArray(out.layers)).toBe(true);
        expect(warnings.some((w) => w.includes('layer "a"') && w.includes("ignored"))).toBe(true);
    });

    it("still accepts a layers file that is a bare list", () => {
        const { out } = assemble({
            layersFile: [{ id: "bare" }],
            layerConfigs: { bare: { id: "bare" } },
        });
        expect((out.layers as { id: string }[]).map((l) => l.id)).toEqual(["bare"]);
    });
});
