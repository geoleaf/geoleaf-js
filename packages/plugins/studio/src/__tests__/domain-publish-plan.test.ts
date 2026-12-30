// @vitest-environment node
/*!
 * @geoleaf-plugins/studio — naming and pointing at a republished data file
 * © 2026 Mattieu Pottier — MIT License
 *
 * A changed data file is written under a name carrying its content hash, and the documents that
 * named it follow: the layer's own configuration, or its instance entry when the layer comes from
 * a template — and nothing else, not even a sibling instance of the same template.
 */
import { describe, expect, it } from "vitest";

import type { JsonObject } from "@geoleaf/profile-kit";
import { contentNamedPath, isContentNamed, renameDataReferences } from "../domain/publish-plan.js";

const HASH = "89abcdef0123456789abcdef0123456789abcdef0123456789abcdef01234567";

describe("content-named paths", () => {
    it("replaces a previous hash rather than piling a second one on", () => {
        const renamed = contentNamedPath("layers/a/data/a-0123abcd.geojson", HASH);
        expect(renamed).toBe("layers/a/data/a-89abcdef.geojson");
        expect(isContentNamed(renamed, HASH)).toBe(true);
        expect(isContentNamed("layers/a/data/a.geojson", HASH)).toBe(false);
    });
});

describe("renameDataReferences", () => {
    const oldPath = "layers/b/data/b.geojson";
    const newPath = "layers/b/data/b-89abcdef.geojson";

    it("points a template instance at the new name, and leaves its siblings alone", () => {
        const layers: JsonObject = {
            layers: [],
            layerTemplates: [
                "not a template",
                { template: {} },
                {
                    template: { data: { directory: "data" } },
                    instances: [
                        { id: "a", dataFile: "b.geojson" },
                        { id: "b", dataFile: "b.geojson" },
                        "not an instance",
                    ],
                },
            ],
        };
        const out = renameDataReferences(
            new Map([["config/core/layers.json", layers]]),
            oldPath,
            newPath
        );
        const templates = out.get("config/core/layers.json")?.["layerTemplates"] as JsonObject[];
        expect(templates[0]).toBe("not a template");
        expect(templates[1]).toEqual({ template: {} });
        expect(templates[2]?.["instances"]).toEqual([
            { id: "a", dataFile: "b.geojson" },
            { id: "b", dataFile: "b-89abcdef.geojson" },
            "not an instance",
        ]);
    });

    it("follows the file into a layer that shares it, and leaves a namesake alone", () => {
        const sharing: JsonObject = { data: { directory: "../layers/b/data", file: "b.geojson" } };
        const namesake: JsonObject = { data: { file: "b.geojson" } };
        const out = renameDataReferences(
            new Map([
                ["layers/c/c_config.json", sharing],
                ["layers/d/d_config.json", namesake],
            ]),
            oldPath,
            newPath
        );
        expect(out.get("layers/c/c_config.json")).toEqual({
            data: { directory: "../layers/b/data", file: "b-89abcdef.geojson" },
        });
        expect(out.get("layers/d/d_config.json")).toBe(namesake);
    });

    it("rewrites the layer's configuration, by name and by profile path", () => {
        const config: JsonObject = {
            data: { file: "b.geojson" },
            offline: { source: { url: oldPath } },
            keep: [1, true, null, "other.geojson"],
        };
        const out = renameDataReferences(
            new Map([["layers/b/b_config.json", config]]),
            oldPath,
            newPath
        );
        expect(out.get("layers/b/b_config.json")).toEqual({
            data: { file: "b-89abcdef.geojson" },
            offline: { source: { url: newPath } },
            keep: [1, true, null, "other.geojson"],
        });
    });

    it("touches nothing for a file outside a layer", () => {
        const sources = new Map<string, JsonObject>([["profile.json", { id: "p" }]]);
        const out = renameDataReferences(sources, "icons/a.svg", "icons/a-89abcdef.svg");
        expect(out).toEqual(sources);
    });
});
