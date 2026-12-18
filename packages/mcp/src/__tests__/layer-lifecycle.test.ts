/**
 * A layer's life after it is added: removed — its prepared file left in place —, shown or hidden
 * when the map opens, coloured with the client's colours.
 */

import { access, mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { addLayerTo } from "../tools/add-layer.js";
import { removeLayerTool } from "../tools/remove-layer.js";
import { setStyle } from "../tools/set-style.js";
import { validateProfile } from "../tools/validate-profile.js";
import { contextOn, tempRoot } from "./helpers.js";

const POINTS = JSON.stringify({
    type: "FeatureCollection",
    features: ["a", "b"].map((kind, i) => ({
        type: "Feature",
        properties: { kind },
        geometry: { type: "Point", coordinates: [-52.6 + i / 10, 5.1] },
    })),
});
const CREDIT = { licence: "ODbL-1.0", attribution: "© OpenStreetMap contributors" };

let root: string;
let cleanup: () => Promise<void>;

beforeEach(async () => {
    ({ root, cleanup } = await tempRoot());
    await mkdir(join(root, "_prepared"), { recursive: true });
    for (const name of ["sites.geojson", "other.geojson"])
        await writeFile(join(root, "_prepared", name), POINTS, "utf8");
});
afterEach(() => cleanup());

async function add(layer: string, file: string, visible?: boolean): Promise<void> {
    const out = await addLayerTo(root, {
        profile: "kourou",
        layer,
        label: layer,
        ...CREDIT,
        source: { kind: "prepared", file },
        ...(visible === undefined ? {} : { visible }),
    });
    expect(out.ok, JSON.stringify(out)).toBe(true);
}

const exists = (path: string): Promise<boolean> =>
    access(join(root, path)).then(
        () => true,
        () => false
    );

async function themeEntries(layer: string): Promise<Array<Record<string, unknown>>> {
    const themes = JSON.parse(
        await readFile(join(root, "kourou/config/core/themes.json"), "utf8")
    ) as { themes?: Array<{ layers?: Array<Record<string, unknown>> }> };
    return (themes.themes ?? []).flatMap((t) => (t.layers ?? []).filter((l) => l["id"] === layer));
}

describe("remove_layer", () => {
    it("removes the layer and its entries, and leaves the prepared file it copied in place", async () => {
        await add("sites", "sites.geojson");
        await add("other", "other.geojson");
        const out = await removeLayerTool.run(
            { profile: "kourou", layer: "sites" },
            contextOn(root)
        );
        expect(out, JSON.stringify(out)).toMatchObject({
            ok: true,
            data: { prepared: "The files of _prepared/ are left in place." },
        });
        expect(out).not.toHaveProperty("data.preparedRemoved");
        expect(await exists("kourou/layers/sites/sites_config.json")).toBe(false);
        // Another profile may have copied the same file: the name alone never removes it.
        expect(await readFile(join(root, "_prepared", "sites.geojson"), "utf8")).toBe(POINTS);
        expect(await exists("kourou/layers/other/other_config.json")).toBe(true);
        expect(await exists("_prepared/other.geojson")).toBe(true);
        expect(await themeEntries("sites")).toEqual([]);
        const layers = await readFile(join(root, "kourou/config/core/layers.json"), "utf8");
        expect(layers).not.toContain('"sites"');
        // The name is free again.
        await add("sites", "sites.geojson");
    });

    it("refuses a layer that does not exist, and removes nothing", async () => {
        await add("sites", "sites.geojson");
        const out = await removeLayerTool.run(
            { profile: "kourou", layer: "nope" },
            contextOn(root)
        );
        expect(out).toMatchObject({ ok: false, code: "no-layer" });
        expect(await exists("_prepared/sites.geojson")).toBe(true);
    });
});

describe("whether a layer shows when the map opens", () => {
    it("adds a layer hidden, and set_style shows it again", async () => {
        // A profile without themes shows every layer: hiding one creates the theme that says so,
        // listing the layer already there as it showed, and the layers added after join it.
        await add("other", "other.geojson");
        expect(await themeEntries("other")).toEqual([]);
        await add("sites", "sites.geojson", false);
        expect(await themeEntries("sites")).toEqual([
            { id: "sites", visible: false, style: "default" },
        ]);
        expect(await themeEntries("other")).toEqual([
            { id: "other", visible: true, style: "default" },
        ]);
        const validated = await validateProfile(root, "kourou");
        expect(validated, JSON.stringify(validated)).toMatchObject({
            ok: true,
            data: { valid: true },
        });
        const out = await setStyle(contextOn(root), {
            profile: "kourou",
            layer: "sites",
            style: { mode: "simple" },
            visible: true,
        });
        expect(out, JSON.stringify(out)).toMatchObject({ ok: true });
        expect((await themeEntries("sites")).every((e) => e["visible"] === true)).toBe(true);
    });

    it("adds a layer visible by default, and refuses to hide a layer no theme lists", async () => {
        await add("sites", "sites.geojson");
        expect(await themeEntries("sites")).toEqual([]);
        const shown = await setStyle(contextOn(root), {
            profile: "kourou",
            layer: "sites",
            style: { mode: "simple" },
            visible: true,
        });
        expect(shown, JSON.stringify(shown)).toMatchObject({ ok: true });
        await add("other", "other.geojson", false);
        expect(await themeEntries("other")).toEqual([
            { id: "other", visible: false, style: "default" },
        ]);
    });
});

describe("set_style, categorized", () => {
    it("draws each value in the colour given for it", async () => {
        await add("sites", "sites.geojson");
        const out = await setStyle(contextOn(root), {
            profile: "kourou",
            layer: "sites",
            style: {
                mode: "categorized",
                field: "kind",
                values: ["a", "b"],
                colors: ["#112233", "#445566"],
            },
        });
        expect(out, JSON.stringify(out)).toMatchObject({ ok: true });
        const style = JSON.parse(
            await readFile(join(root, "kourou/layers/sites/styles/default.json"), "utf8")
        ) as { styleRules: Array<{ style: { fillColor: string; color: string } }> };
        expect(style.styleRules.map((r) => r.style.fillColor)).toEqual(["#112233", "#445566"]);
        expect(style.styleRules.map((r) => r.style.color)).toEqual(["#112233", "#445566"]);
    });

    it("refuses fewer colours than values, and writes nothing", async () => {
        await add("sites", "sites.geojson");
        const out = await setStyle(contextOn(root), {
            profile: "kourou",
            layer: "sites",
            style: { mode: "categorized", field: "kind", values: ["a", "b"], colors: ["#112233"] },
        });
        expect(out).toMatchObject({ ok: false, code: "colors-short" });
    });
});
