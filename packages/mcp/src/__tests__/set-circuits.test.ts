import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { addLayerTo } from "../tools/add-layer.js";
import { exportProfile } from "../tools/export-profile.js";
import { setCircuitsTool } from "../tools/set-circuits.js";
import { addRouteLayer, contextOn, fakeFetcher, tempRoot } from "./helpers.js";

let root: string;
let cleanup: () => Promise<void>;

beforeEach(async () => {
    ({ root, cleanup } = await tempRoot());
});
afterEach(() => cleanup());

/** Runs the tool as a client does: through its schema. */

const CREDIT = { licence: "ODbL-1.0", attribution: "© OpenStreetMap contributors" };
const LINE = {
    type: "LineString",
    coordinates: [
        [-72.9, -49.3],
        [-72.95, -49.28],
    ],
};
const POINT = { type: "Point", coordinates: [-72.9, -49.3] };
const DEM = { url: "https://tiles.example.org/{z}/{x}/{y}.webp", attribution: "© Example" };
const CONFIG = "layers/trails/trails_config.json";

const json = async (path: string) =>
    JSON.parse(await readFile(join(root, "kourou", path), "utf8")) as Record<string, never>;

async function addTrails(
    geometry: object = LINE,
    properties: object = { name: "Los Tres", km: 20 }
): Promise<void> {
    await mkdir(join(root, "_prepared"), { recursive: true });
    await writeFile(
        join(root, "_prepared", "trails.geojson"),
        JSON.stringify({
            type: "FeatureCollection",
            features: [{ type: "Feature", properties, geometry }],
        }),
        "utf8"
    );
    const out = await addLayerTo(root, {
        profile: "kourou",
        layer: "trails",
        label: "Trails",
        ...CREDIT,
        source: { kind: "prepared", file: "trails.geojson" },
    });
    expect(out.ok, JSON.stringify(out)).toBe(true);
}

/** Runs the tool as a client does: through its schema. */
const run = (args: object) =>
    setCircuitsTool.run(
        setCircuitsTool.input.parse({ profile: "kourou", layer: "trails", title: "name", ...args }),
        contextOn(root)
    );

type Field = {
    field: string;
    widget: string;
    options?: { actionId?: string; payloadFields?: string[] };
    display?: { surfaces?: string[]; presentation?: { label?: boolean } };
};
const fieldsOf = async (): Promise<Field[]> =>
    ((await json(CONFIG))["attributes"] as unknown as { fields: Field[] }).fields;
const actionsOf = async (): Promise<Array<string | undefined>> =>
    (await fieldsOf()).filter((f) => f.widget === "action").map((f) => f.options?.actionId);

describe("set_circuits", () => {
    it("writes the buttons asked for and switches on what answers them, without an engine", async () => {
        await addTrails();
        // A line that lets clicks through would never show its card.
        const muted = { ...(await json(CONFIG)), interactiveShape: false };
        await writeFile(join(root, "kourou", CONFIG), JSON.stringify(muted), "utf8");
        const out = await run({
            actions: ["profile", "follow"],
            details: [{ field: "km", label: "Length", kind: "number", unit: "km" }],
        });
        expect(out, JSON.stringify(out)).toMatchObject({
            ok: true,
            data: {
                actions: ["profile", "follow"],
                buttons: "Profile, Follow the trail — shown in the language of the map",
                warnings: [],
            },
        });
        expect(out).not.toHaveProperty("data.note");
        expect(await actionsOf()).toEqual(["elevation-profile.open", "routing.circuit"]);
        // The name goes with every press: it tells apart two circuits that share a path.
        const buttons = (await fieldsOf()).filter((f) => f.widget === "action");
        expect(buttons.map((f) => f.options?.payloadFields)).toEqual(Array(2).fill(["name"]));
        const config = await json(CONFIG);
        expect(config["interactiveShape"]).not.toBe(false);
        expect(config["attributes"]).toMatchObject({ titleField: "properties.name" });
        // At their defaults, hence written without a key: present is what loads the plugin.
        expect(await json("config/plugins/elevation-profile.json")).toEqual({});
        expect(await json("config/plugins/navigation.json")).toEqual({});
        // No engine and no button for one: the guidance follows the line already drawn.
        expect(await json("config/plugins/routing.json")).toEqual({});
    });

    it("writes the GPX button, and switches on routing without the guidance", async () => {
        await addTrails();
        const out = await run({ actions: ["export", "profile"] });
        expect(out, JSON.stringify(out)).toMatchObject({
            ok: true,
            data: { buttons: "Profile, GPX — shown in the language of the map", warnings: [] },
        });
        expect(await actionsOf()).toEqual(["elevation-profile.open", "routing.gpx"]);
        expect(await json("config/plugins/routing.json")).toEqual({});
        await expect(
            readFile(join(root, "kourou/config/plugins/navigation.json"))
        ).rejects.toThrow();
        // Left out the next time, it goes like the others.
        await run({ actions: ["profile"] });
        expect(await actionsOf()).toEqual(["elevation-profile.open"]);
    });

    it("keeps the buttons in sight: four facts in the popup, each with its name", async () => {
        const facts = ["a", "b", "c", "d", "e"].map((field) => ({ field, label: field }));
        const values = Object.fromEntries(facts.map(({ field }) => [field, "x"]));
        await addTrails(LINE, { name: "Los Tres", ...values });
        await run({ actions: ["profile"], details: facts });
        const shown = (await fieldsOf()).filter((f) => /^properties\.[a-e]$/.test(f.field));
        expect(shown.map((f) => f.display?.surfaces?.includes("popup"))).toEqual([
            true,
            true,
            true,
            true,
            false,
        ]);
        expect(shown.every((f) => f.display?.surfaces?.includes("sidepanel"))).toBe(true);
        expect(shown.every((f) => f.display?.presentation?.label === true)).toBe(true);
    });

    it("the export names the plugins of the modules, not only those of the layers", async () => {
        await addTrails();
        await run({ actions: ["profile", "follow"] });
        const out = await exportProfile(
            root,
            { profile: "kourou", embed: "none" },
            fakeFetcher({})
        );
        expect(out, JSON.stringify(out)).toMatchObject({ ok: true });
        const [folder] = await readdir(join(root, "_export"));
        const readme = await readFile(join(root, "_export", folder ?? "", "README.md"), "utf8");
        // The guidance last: it refuses to load before the plugin whose route it follows.
        expect(readme).toContain("- elevation-profile\n- print\n- routing\n- navigation\n");
    });

    it("called again, replaces the buttons and keeps the fields already there", async () => {
        await addTrails();
        await run({ actions: ["profile", "follow"], details: [{ field: "km", label: "Length" }] });
        await run({ actions: ["profile"], details: [{ field: "km", label: "Distance" }] });
        expect(await actionsOf()).toEqual(["elevation-profile.open"]);
        const facts = (await fieldsOf()).filter((f) => f.field === "properties.km");
        expect(facts).toEqual([expect.objectContaining({ label: "Distance" })]);
    });

    it("🔴 leaves as they are the settings of a routing module already there, and its button", async () => {
        await addTrails();
        await addRouteLayer(root, "kourou");
        const own = { endpoint: "https://routing.example.org", showButton: true };
        await writeFile(
            join(root, "kourou/config/plugins/routing.json"),
            JSON.stringify(own),
            "utf8"
        );
        const config = await json(CONFIG);
        const go = {
            field: "properties.name",
            label: "Go",
            primitive: "string",
            widget: "action",
            options: { actionId: "routing.destination", requiresPlugin: "routing" },
            display: { surfaces: ["popup"] },
        };
        const attributes = { titleField: "properties.name", fields: [go] };
        await writeFile(
            join(root, "kourou", CONFIG),
            JSON.stringify({ ...config, attributes }),
            "utf8"
        );
        const out = await run({ actions: ["follow"] });
        expect(out, JSON.stringify(out)).toMatchObject({ ok: true });
        expect(await json("config/plugins/routing.json")).toEqual(own);
        expect(await actionsOf()).toEqual(["routing.destination", "routing.circuit"]);
    });

    it("called again with another title, leaves one title on the card", async () => {
        await addTrails();
        await run({ actions: ["profile"] });
        await run({ actions: ["profile"], title: "km" });
        const titles = (await fieldsOf()).filter((f) => JSON.stringify(f).includes('"title"'));
        expect(titles.map((f) => f.field)).toEqual(["properties.km"]);
        expect((await fieldsOf()).map((f) => f.field)).toContain("properties.name");
    });

    it("offers the profile alone by default, and takes elevation tiles", async () => {
        await addTrails();
        const out = await run({ dem: DEM });
        expect(out, JSON.stringify(out)).toMatchObject({
            ok: true,
            data: { actions: ["profile"] },
        });
        expect((await json("config/plugins/elevation-profile.json"))["dem"]).toEqual({
            ...DEM,
            encoding: "terrarium",
            maxZoom: 12,
        });
        await expect(readFile(join(root, "kourou/config/plugins/routing.json"))).rejects.toThrow();
    });

    it("accepts a linked layer, and says its lines were not checked", async () => {
        await addLayerTo(root, {
            profile: "kourou",
            layer: "trails",
            label: "Trails",
            ...CREDIT,
            source: { kind: "geojson", url: "https://data.example.org/trails.geojson" },
        });
        const out = await run({ actions: ["profile"] });
        expect(out, JSON.stringify(out)).toMatchObject({
            ok: true,
            data: { note: expect.stringContaining("not checked") },
        });
    });

    it.each([
        ["no-layer", { layer: "nope", actions: ["profile"] }],
        ["no-property", { title: "nom", actions: ["profile"] }],
        [
            "no-property",
            { actions: ["profile"], details: [{ field: "length_km", label: "Length" }] },
        ],
        ["no-profile-button", { actions: ["follow"], dem: DEM }],
        ["not-a-template", { dem: { ...DEM, url: "https://tiles.example.org/{z}/{x}.webp" } }],
        ["key-in-address", { dem: { ...DEM, url: `${DEM.url}?key={key}` } }],
        ["missing-credit", { dem: { ...DEM, attribution: "  " } }],
        ["address", { dem: { ...DEM, url: "https://10.0.0.1/{z}/{x}/{y}.png" } }],
    ])("refuses %s, and leaves the profile as it was", async (code, args) => {
        await addTrails();
        const before = await json(CONFIG);
        const modules = await readdir(join(root, "kourou/config/plugins"));
        expect(await run(args)).toMatchObject({ ok: false, code });
        expect(await json(CONFIG)).toEqual(before);
        expect(await readdir(join(root, "kourou/config/plugins"))).toEqual(modules);
    });

    it("refuses points", async () => {
        await addTrails(POINT);
        expect(await run({ actions: ["profile"] })).toMatchObject({ ok: false, code: "not-lines" });
    });

    it.each([
        ["pmtiles", "https://data.example.org/trails.pmtiles"],
        ["flatgeobuf", "https://data.example.org/trails.fgb"],
    ])("refuses %s, whose lines the map does not keep", async (_kind, url) => {
        await addTrails();
        const config = await json(CONFIG);
        const data =
            _kind === "pmtiles"
                ? { vectorTiles: { enabled: true, url, sourceLayer: "a" } }
                : { plugin: "flatgeobuf", data: { url } };
        await writeFile(
            join(root, "kourou", CONFIG),
            JSON.stringify({ ...(config as object), data: undefined, ...data }),
            "utf8"
        );
        expect(await run({ actions: ["profile"] })).toMatchObject({
            ok: false,
            code: "unreadable-lines",
        });
    });
});
