import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { addLayerTo } from "../tools/add-layer.js";
import { describeParamsTool } from "../tools/describe-params.js";
import { setMenuTool } from "../tools/set-menu.js";
import { validateProfile } from "../tools/validate-profile.js";
import { contextOn, tempRoot } from "./helpers.js";

let root: string;
let cleanup: () => Promise<void>;

const config = (path: string) => join(root, "kourou", "config", path);
const menu = async () =>
    JSON.parse(await readFile(config("core/menu.json"), "utf8")) as Record<string, unknown>;
const hasMenu = async () => (await readdir(config("core"))).includes("menu.json");
const run = (args: object) =>
    setMenuTool.run(setMenuTool.input.parse({ profile: "kourou", ...args }), contextOn(root));

beforeEach(async () => {
    ({ root, cleanup } = await tempRoot());
    await mkdir(join(root, "_prepared"), { recursive: true });
    const point = { type: "Point", coordinates: [-52.6, 5.1] };
    const features = [{ type: "Feature", properties: { name: "Fort" }, geometry: point }];
    await writeFile(
        join(root, "_prepared", "sites.geojson"),
        JSON.stringify({ type: "FeatureCollection", features }),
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

const SEE = {
    name: "Voir les données",
    icon: "map",
    items: ["core.layers", "line", { function: "legend.panel", name: "Que voit-on ?" }],
};

describe("set_menu", () => {
    it("writes the tabs, their identifiers and the default bottom and settings", async () => {
        const out = await run({ tabs: [SEE, { name: "Partager", items: ["print.panel"] }] });
        expect(out, JSON.stringify(out)).toMatchObject({ ok: true, data: { menu: "written" } });
        expect(await menu()).toMatchObject({
            defaultTab: "voir-les-donnees",
            tabs: [
                {
                    id: "voir-les-donnees",
                    label: "Voir les données",
                    icon: "map",
                    items: [
                        { function: "core.layers" },
                        { separator: true },
                        { function: "legend.panel", label: "Que voit-on ?" },
                    ],
                },
                { id: "partager", items: [{ function: "print.panel" }] },
            ],
            bottom: expect.arrayContaining([{ function: "table.panel" }]),
            settings: expect.arrayContaining([{ function: "theme-toggle.switch" }]),
        });
        expect(await validateProfile(root, "kourou")).toMatchObject({ data: { valid: true } });
    });

    it("goes back to the default menu", async () => {
        await run({ tabs: [SEE] });
        expect(await hasMenu()).toBe(true);
        expect(await run({})).toMatchObject({ ok: true, data: { menu: "default" } });
        expect(await hasMenu()).toBe(false);
    });

    it("names the functions that will not show, and adds their plugins when asked", async () => {
        const tabs = [{ name: "Mesurer", items: ["measure.tool"] }];
        expect(await run({ tabs })).toMatchObject({ ok: true, data: { hidden: ["measure.tool"] } });
        const out = await run({ tabs, addPlugins: true });
        expect(out).toMatchObject({ ok: true, data: { pluginsAdded: ["measure"] } });
        expect(await readdir(config("plugins"))).toContain("measure.json");
    });

    it("names the options left off, and switches them on when asked", async () => {
        const args = { tabs: [SEE], settings: ["theme-toggle.switch", "pwa.install"] };
        const hidden = ["theme-toggle.switch", "pwa.install"];
        expect(await run(args)).toMatchObject({ ok: true, data: { hidden } });
        expect(await run({ ...args, addPlugins: true })).toMatchObject({
            ok: true,
            data: { switchedOn: hidden },
        });
        const read = async (id: string): Promise<unknown> =>
            JSON.parse(await readFile(config(`plugins/${id}.json`), "utf8"));
        expect(await read("theme-toggle")).toEqual({ enabled: true });
        expect(await read("pwa")).toEqual({ installPrompt: { enabled: true } });
        // Asked again, there is nothing left to name.
        expect((await run(args)) as object).not.toHaveProperty("data.hidden");
    });

    it("says that the table opens empty while no layer declares one", async () => {
        const table = expect.stringContaining("set_fields");
        expect(await run({ tabs: [SEE], bottom: ["table.panel"] })).toMatchObject({
            data: { table },
        });
        const path = join(root, "kourou", "layers", "sites", "sites_config.json");
        const layer = JSON.parse(await readFile(path, "utf8")) as object;
        const columns = [{ field: "name", label: "Nom" }];
        const next = { ...layer, table: { enabled: true, columns } };
        await writeFile(path, JSON.stringify(next), "utf8");
        const out = await run({ tabs: [SEE], bottom: ["table.panel"] });
        expect(out).toMatchObject({ ok: true });
        expect(out as object).not.toHaveProperty("data.table");
    });

    it.each([
        ["unknown-function", { tabs: [{ name: "A", items: ["acme.tool"] }] }],
        ["function-twice", { tabs: [SEE, { name: "B", items: ["core.layers"] }] }],
        ["no-start-tab", { tabs: [SEE], start: "Ailleurs" }],
        ["unknown-icon", { tabs: [{ ...SEE, icon: "rocket" }] }],
    ])("refuses %s, and writes nothing", async (code, args) => {
        expect(await run(args)).toMatchObject({ ok: false, code });
        expect(await hasMenu()).toBe(false);
    });

    it("gives two tabs of one name, or of a name without a letter, their own identifiers", async () => {
        const tabs = ["Été", "Ete", "地図"].map((name) => ({ name, items: [] }));
        await run({ tabs, start: "地図" });
        const written = await menu();
        expect(written).toMatchObject({
            defaultTab: "tab-3",
            tabs: [{ id: "ete" }, { id: "tab-2" }, { id: "tab-3" }],
        });
    });

    it("the functions come with the description of the file", async () => {
        const out = await describeParamsTool.run({ file: "menu" }, contextOn(root));
        expect(out).toMatchObject({
            data: {
                functions: expect.arrayContaining([expect.objectContaining({ id: "core.layers" })]),
            },
        });
    });
});
