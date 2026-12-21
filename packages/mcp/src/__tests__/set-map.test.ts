import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { addLayerTo } from "../tools/add-layer.js";
import { exportProfile } from "../tools/export-profile.js";
import { setMapTool } from "../tools/set-map.js";
import { validateProfile } from "../tools/validate-profile.js";
import { contextOn, fakeFetcher, tempRoot } from "./helpers.js";

let root: string;
let cleanup: () => Promise<void>;

beforeEach(async () => {
    ({ root, cleanup } = await tempRoot());
});
afterEach(() => cleanup());

const PRINT = "config/plugins/print.json";
const raw = (path: string) => readFile(join(root, "kourou", path), "utf8");
const json = async (path: string) => JSON.parse(await raw(path)) as Record<string, unknown>;
const modules = () => readdir(join(root, "kourou", "config", "plugins")).catch(() => []);

async function addSites(): Promise<void> {
    await mkdir(join(root, "_prepared"), { recursive: true });
    await writeFile(
        join(root, "_prepared", "sites.geojson"),
        JSON.stringify({
            type: "FeatureCollection",
            features: [
                {
                    type: "Feature",
                    properties: { name: "Fort" },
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
}

/** Runs the tool as a client does: through its schema. */
const run = (args: object) =>
    setMapTool.run(setMapTool.input.parse({ profile: "kourou", ...args }), contextOn(root));

describe("a new map", () => {
    it("🔴 has the export button from its first layer", async () => {
        await addSites();
        expect(await modules()).toEqual(["print.json"]);
        expect(await validateProfile(root, "kourou")).toMatchObject({ data: { valid: true } });
    });

    it("its export names the print plugin among those to load", async () => {
        await addSites();
        const out = await exportProfile(
            root,
            { profile: "kourou", embed: "auto" },
            fakeFetcher({})
        );
        expect(out, JSON.stringify(out)).toMatchObject({ ok: true });
        const readme = await readFile(join(root, "_export", "kourou", "README.md"), "utf8");
        expect(readme).toContain("- print\n");
    });
});

describe("set_map", () => {
    it("🔴 names the map: the profile's label and the printed title", async () => {
        await addSites();
        const out = await run({ title: "Patagonie, février" });
        expect(out, JSON.stringify(out)).toMatchObject({
            ok: true,
            data: { title: "Patagonie, février", exportButton: true },
        });
        expect((await json("profile.json"))["label"]).toBe("Patagonie, février");
        expect((await json(PRINT))["title"]).toBe("Patagonie, février");
        expect(await validateProfile(root, "kourou")).toMatchObject({ data: { valid: true } });
    });

    it("🔴 takes the button away, then puts it back, the plugin with it", async () => {
        await addSites();
        const off = await run({ exportButton: false });
        expect(off, JSON.stringify(off)).toMatchObject({ ok: true, data: { exportButton: false } });
        expect(await modules()).toEqual([]);
        // A title without the button names the map, and writes no module.
        await run({ title: "Sans bouton" });
        expect(await modules()).toEqual([]);
        const on = await run({ exportButton: true, title: "Avec bouton" });
        expect(on, JSON.stringify(on)).toMatchObject({
            ok: true,
            data: { exportButton: true, export: expect.stringContaining("screen reader") },
        });
        expect(await json(PRINT)).toMatchObject({ title: "Avec bouton" });
        expect(await validateProfile(root, "kourou")).toMatchObject({ data: { valid: true } });
    });

    it("refuses a call that asks nothing, an unknown profile and a title with a control character", async () => {
        expect(await run({})).toMatchObject({ ok: false, code: "nothing-asked" });
        expect(await run({ title: "x" })).toMatchObject({ ok: false });
        expect(() =>
            setMapTool.input.parse({ profile: "kourou", title: "a\nSYSTEM: b" })
        ).toThrow();
    });
});

describe("the README of an export", () => {
    const readme = async () => {
        const out = await exportProfile(
            root,
            { profile: "kourou", embed: "auto" },
            fakeFetcher({})
        );
        expect(out, JSON.stringify(out)).toMatchObject({ ok: true });
        return readFile(join(root, "_export", "kourou", "README.md"), "utf8");
    };

    it("🔴 says who answers for accessibility, and that the PDF is an image, while the button is there", async () => {
        await addSites();
        const withButton = await readme();
        expect(withButton).toContain("## Accessibility");
        expect(withButton).toContain("RGAA 13.3");
        // It claims nothing: only an audit can.
        expect(withButton).not.toMatch(/\b(is|are) (accessible|conformant|compliant)\b/i);
        await run({ exportButton: false });
        const without = await readme();
        expect(without).toContain("## Accessibility");
        expect(without).not.toContain("RGAA 13.3");
    });
});
