import { readFile, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { exportProfile } from "../tools/export-profile.js";
import { validateProfile } from "../tools/validate-profile.js";
import { addRouteLayer, fakeFetcher, tempRoot } from "./helpers.js";

let root: string;
let cleanup: () => Promise<void>;

beforeEach(async () => {
    ({ root, cleanup } = await tempRoot());
});
afterEach(() => cleanup());

const json = async (path: string) =>
    JSON.parse(await readFile(join(root, "kourou", path), "utf8")) as Record<string, unknown>;
const ROUTING = "config/plugins/routing.json";
const LAYER = "layers/routing-route/routing-route_config.json";

describe("the layer a route is drawn in, judged by the other tools", () => {
    it("owes no credit while it is empty, and is exported", async () => {
        await addRouteLayer(root, "kourou");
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
        await addRouteLayer(root, "kourou");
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
        await addRouteLayer(root, "kourou");
        const path = join(root, "kourou", ROUTING);
        const routing = await json(ROUTING);
        await writeFile(path, JSON.stringify({ ...routing, layerId: "other" }), "utf8");
        expect(JSON.stringify(await validateProfile(root, "kourou"))).toContain("credit.missing");
    });
});
