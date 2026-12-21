import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { labelWarnings } from "../profile/label-block.js";
import { addLayerTo } from "../tools/add-layer.js";
import { setStyleTool } from "../tools/set-style.js";
import { validateProfile } from "../tools/validate-profile.js";
import { contextOn, tempRoot } from "./helpers.js";

let root: string;
let cleanup: () => Promise<void>;

beforeEach(async () => {
    ({ root, cleanup } = await tempRoot());
    await mkdir(join(root, "_prepared"), { recursive: true });
    await writeFile(
        join(root, "_prepared", "sites.geojson"),
        JSON.stringify({
            type: "FeatureCollection",
            features: [
                {
                    type: "Feature",
                    properties: { name: "Fort", km: 3 },
                    geometry: { type: "Point", coordinates: [-52.6, 5.1] },
                },
            ],
        }),
        "utf8"
    );
    const out = await addLayerTo(root, {
        profile: "kourou",
        layer: "sites",
        label: "Sites",
        licence: "ODbL-1.0",
        attribution: "© OpenStreetMap contributors",
        source: { kind: "prepared", file: "sites.geojson" },
    });
    expect(out.ok, JSON.stringify(out)).toBe(true);
});
afterEach(() => cleanup());

const STYLE = join("layers", "sites", "styles", "default.json");
const raw = () => readFile(join(root, "kourou", STYLE), "utf8");
const labelOf = async () => (JSON.parse(await raw()) as { label?: unknown }).label;

/** Runs the tool as a client does: through its schema. */
const run = (args: object) =>
    setStyleTool.run(
        setStyleTool.input.parse({ profile: "kourou", layer: "sites", ...args }),
        contextOn(root)
    );

describe("set_style label", () => {
    it("🔴 writes the labels from a bare name, with a halo, shown at opening", async () => {
        const out = await run({ label: { field: "name" } });
        expect(out, JSON.stringify(out)).toMatchObject({ ok: true, data: { label: true } });
        expect(JSON.stringify(out)).not.toContain("readability");
        expect(await labelOf()).toEqual({
            enabled: true,
            field: "name",
            visibleByDefault: true,
            color: "#1a1a1a",
            buffer: { enabled: true, color: "#ffffff", sizePx: 2 },
        });
        expect(await validateProfile(root, "kourou")).toMatchObject({ data: { valid: true } });
    });

    it("leaves the style's mode as it was when only the labels are asked", async () => {
        await run({ style: { mode: "simple", fillColor: "#336699" } });
        await run({ label: { field: "km", size: 12, placement: "top" } });
        const style = JSON.parse(await raw()) as Record<string, unknown>;
        expect(style["style"]).toMatchObject({ fillColor: "#336699" });
        expect(style["label"]).toMatchObject({
            font: { sizePt: 12 },
            offset: { placement: "top" },
        });
    });

    it("🔴 refuses a name no feature holds, and writes nothing", async () => {
        const before = await raw();
        const out = await run({ label: { field: "nom" } });
        expect(out).toMatchObject({
            ok: false,
            code: "no-property",
            details: { unknown: ["nom"], dataFields: ["name", "km"] },
        });
        expect(await raw()).toBe(before);
    });

    it("refuses a dotted name or a prototype key before reading anything", () => {
        for (const field of ["properties.name", "__proto__", "a\u200bb"]) {
            expect(() =>
                setStyleTool.input.parse({ profile: "kourou", layer: "sites", label: { field } })
            ).toThrow();
        }
    });

    it("🔴 warns under 4.5:1, not at 4.5:1", async () => {
        const under = await run({ label: { field: "name", color: "#777777" } });
        expect(under, JSON.stringify(under)).toMatchObject({
            ok: true,
            data: { readability: [{ code: "label-contrast", ratio: 4.4 }] },
        });
        const enough = await run({ label: { field: "name", color: "#767676" } });
        expect(JSON.stringify(enough)).not.toContain("label-contrast");
        const bare = await run({ label: { field: "name", halo: false } });
        expect(bare).toMatchObject({ data: { readability: [{ code: "label-no-halo" }] } });
        expect(await labelOf()).toMatchObject({ buffer: { enabled: false } });
    });

    it("🔴 false turns a label block off, and leaves a style's name alone", async () => {
        await run({ label: { field: "name" } });
        expect(await run({ label: false })).toMatchObject({ ok: true, data: { label: false } });
        expect(await labelOf()).toBeUndefined();
        // A profile written by hand may name its style there: that is not a label block.
        const named = { ...JSON.parse(await raw()), label: "Défaut" };
        await writeFile(join(root, "kourou", STYLE), JSON.stringify(named), "utf8");
        await run({ label: false });
        expect(await labelOf()).toBe("Défaut");
    });

    it("refuses a call that asks nothing", async () => {
        expect(await run({})).toMatchObject({ ok: false, code: "nothing-asked" });
    });

    it("measures contrast as WCAG 2 does", () => {
        const ratio = (color: string, halo: string) =>
            (
                labelWarnings({ field: "name", visible: true, color, halo })[0] as
                    Record<string, unknown> | undefined
            )?.["ratio"] ?? "enough";
        expect(ratio("#000", "#ffffff")).toBe("enough");
        expect(ratio("#ffffff", "#fff")).toBe(1);
        expect(ratio("#767676", "#ffffff")).toBe("enough");
        expect(ratio("#777777", "#ffffff")).toBe(4.4);
        // The order of the two colours does not matter.
        expect(ratio("#ffffff", "#777777")).toBe(4.4);
    });
});
