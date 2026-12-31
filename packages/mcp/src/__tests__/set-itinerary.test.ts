import { readFile, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { exportProfile } from "../tools/export-profile.js";
import { setItineraryTool } from "../tools/set-itinerary.js";
import { validateProfile } from "../tools/validate-profile.js";
import { contextOn, fakeFetcher, tempRoot } from "./helpers.js";

let root: string;
let cleanup: () => Promise<void>;

beforeEach(async () => {
    ({ root, cleanup } = await tempRoot());
});
afterEach(() => cleanup());

/** Runs the tool as a client does: through its schema. */
const setItinerary = (args: object) =>
    setItineraryTool.run(setItineraryTool.input.parse(args), contextOn(root));

const json = async (path: string) =>
    JSON.parse(await readFile(join(root, "kourou", path), "utf8")) as Record<string, unknown>;
/** An engine of one's own: the tool names none by itself. */
const ENGINE = { profile: "kourou", endpoint: "https://routing.example.org" };
const PUBLIC_OSRM = "https://router.project-osrm.org";
const FOSSGIS = "https://valhalla1.openstreetmap.de";
const ROUTING = "config/plugins/routing.json";
const LAYER = "layers/routing-route/routing-route_config.json";

describe("set_itinerary", () => {
    it("writes the module and the empty layer its route is drawn in", async () => {
        const out = await setItinerary({
            ...ENGINE,
            mode: "hike",
            modes: ["hike", "foot", "hike"],
            maxHikingDifficulty: 4,
            label: "Itinéraire",
        });
        expect(out, JSON.stringify(out)).toMatchObject({
            ok: true,
            data: { routeLayer: { id: "routing-route", created: true }, warnings: [] },
        });
        expect(await json(ROUTING)).toMatchObject({
            showButton: true,
            profile: "hike",
            modes: ["hike", "foot"],
            maxHikingDifficulty: 4,
        });
        const config = await json(LAYER);
        expect(config).toMatchObject({ label: "Itinéraire", interactiveShape: false });
        expect(config["inlineData"]).toEqual({ type: "FeatureCollection", features: [] });
        const style = await json("layers/routing-route/styles/default.json");
        expect(JSON.stringify(style["styleRules"])).toContain("properties.direct");
    });

    it("switches the module back on when the profile had it off", async () => {
        await setItinerary({ ...ENGINE });
        const path = join(root, "kourou", ROUTING);
        await writeFile(path, JSON.stringify({ ...(await json(ROUTING)), enabled: false }), "utf8");
        await setItinerary({ ...ENGINE });
        expect((await json(ROUTING))["enabled"]).not.toBe(false);
    });

    it("called again, keeps the settings not given and the layer already there", async () => {
        await setItinerary({ ...ENGINE, mode: "hike", label: "Itinéraire" });
        const before = await json(LAYER);
        const out = await setItinerary({ profile: "kourou", maxHikingDifficulty: 2 });
        expect(out).toMatchObject({ ok: true, data: { routeLayer: { created: false } } });
        expect(await json(ROUTING)).toMatchObject({ profile: "hike", maxHikingDifficulty: 2 });
        expect(await json(LAYER)).toEqual(before);
    });

    it.each([
        ["mode-not-offered", { mode: "hike", modes: ["car"] }],
        ["no-engine", { endpoint: undefined }],
        ["car-only-engine", { mode: "hike", provider: "osrm", endpoint: PUBLIC_OSRM }],
        ["car-only-engine", { modes: ["car", "bike"], provider: "osrm", endpoint: PUBLIC_OSRM }],
        ["address", { endpoint: "https://10.0.0.1/route" }],
    ] as const)("refuses %s, and writes nothing", async (code, args) => {
        const out = await setItinerary({
            ...ENGINE,
            ...args,
            ...("modes" in args ? { modes: [...args.modes] } : {}),
        });
        expect(out, JSON.stringify(out)).toMatchObject({ ok: false, code });
        await expect(readdir(root)).resolves.toEqual([]);
    });

    it("judges the module as written: an engine changed later is held to the modes kept", async () => {
        await setItinerary({ ...ENGINE, mode: "hike" });
        const before = await json(ROUTING);
        const out = await setItinerary({
            profile: "kourou",
            provider: "osrm",
            endpoint: PUBLIC_OSRM,
        });
        expect(out).toMatchObject({ ok: false, code: "car-only-engine" });
        expect(await json(ROUTING)).toEqual(before);
    });

    it("another engine does not inherit the address of the previous one", async () => {
        const own = { provider: "valhalla", endpoint: "https://valhalla.example.org" };
        await setItinerary({ profile: "kourou", ...own });
        await setItinerary({ profile: "kourou", ...own, endpoint: undefined, mode: "car" });
        expect(await json(ROUTING)).toMatchObject({ endpoint: own.endpoint });
        const before = await json(ROUTING);
        expect(await setItinerary({ profile: "kourou", provider: "osrm" })).toMatchObject({
            ok: false,
            code: "no-engine",
        });
        expect(await json(ROUTING)).toEqual(before);
    });

    it("a label given later renames the layer and its legend, and keeps the style", async () => {
        const STYLE = "layers/routing-route/styles/default.json";
        await setItinerary({ ...ENGINE });
        const before = await json(STYLE);
        await setItinerary({ ...ENGINE, label: "Itinéraire" });
        expect((await json(LAYER))["label"]).toBe("Itinéraire");
        const after = await json(STYLE);
        expect(after).toEqual({
            ...before,
            legend: { ...(before["legend"] as object), label: "Itinéraire" },
        });
    });

    it("says who runs the public engine, and its terms, when none is given", async () => {
        const out = await setItinerary({ profile: "kourou" });
        const text = JSON.stringify(out);
        expect(text).toContain(FOSSGIS);
        expect(text).toContain("10 requests a minute");
        expect(text).toContain("fossgis.de");
    });

    it("the public engine's credit, with the link its terms ask for, follows the address", async () => {
        const credit = async () => JSON.stringify((await json(LAYER))["data"] ?? {});
        await setItinerary({ profile: "kourou", endpoint: FOSSGIS });
        expect(await credit()).toContain("https://www.openstreetmap.org/fixthemap");
        expect(await credit()).toContain("https://www.openstreetmap.org/copyright");
        await setItinerary({ ...ENGINE });
        expect(await credit()).not.toContain("fixthemap");
        await setItinerary({ profile: "kourou", endpoint: FOSSGIS });
        expect(await credit()).toContain("fixthemap");
    });

    it("accepts OSRM for other modes on an engine of one's own", async () => {
        const out = await setItinerary({
            ...ENGINE,
            mode: "foot",
            provider: "osrm",
            endpoint: "https://osrm.example.org/route/v1",
        });
        expect(out, JSON.stringify(out)).toMatchObject({ ok: true });
    });
});

describe("the layer a route is drawn in, judged by the other tools", () => {
    it("owes no credit while it is empty, and is exported", async () => {
        await setItinerary({ ...ENGINE });
        const valid = await validateProfile(root, "kourou");
        expect(JSON.stringify(valid)).not.toContain("credit.missing");
        const out = await exportProfile(
            root,
            { profile: "kourou", embed: "none" },
            fakeFetcher({})
        );
        expect(JSON.stringify(out)).not.toContain("routing-route");
        expect(out.ok, JSON.stringify(out)).toBe(true);
        // Nothing to credit, so nothing announced: an empty list reads as a fault of the export.
        const [folder] = await readdir(join(root, "_export"));
        const readme = await readFile(join(root, "_export", folder ?? "", "README.md"), "utf8");
        expect(readme).toContain("No data layer to credit.");
        expect(readme).not.toContain("Show every credit below");
    });

    it("owes one as soon as it holds a feature", async () => {
        await setItinerary({ ...ENGINE });
        const path = join(root, "kourou", LAYER);
        const config = await json(LAYER);
        config["inlineData"] = {
            type: "FeatureCollection",
            features: [
                {
                    type: "Feature",
                    properties: {},
                    geometry: {
                        type: "LineString",
                        coordinates: [
                            [1, 2],
                            [3, 4],
                        ],
                    },
                },
            ],
        };
        await writeFile(path, JSON.stringify(config), "utf8");
        expect(JSON.stringify(await validateProfile(root, "kourou"))).toContain("credit.missing");
    });

    it("is not exempted under another name", async () => {
        await setItinerary({ ...ENGINE });
        const path = join(root, "kourou", ROUTING);
        const routing = await json(ROUTING);
        await writeFile(path, JSON.stringify({ ...routing, layerId: "other" }), "utf8");
        expect(JSON.stringify(await validateProfile(root, "kourou"))).toContain("credit.missing");
    });
});
