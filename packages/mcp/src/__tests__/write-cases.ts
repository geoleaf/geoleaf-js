/**
 * Every tool that writes, with arguments its schema accepts: the table the root guards drive.
 * A tool added to the registry and left out of it fails those guards.
 */

import type { ToolDef } from "../tool.js";
import { ALL_TOOLS } from "../tools/registry.js";

/** One point, as a prepared file. */
export const POINTS = JSON.stringify({
    type: "FeatureCollection",
    features: [
        { type: "Feature", properties: {}, geometry: { type: "Point", coordinates: [1, 2] } },
    ],
});
const CREDIT = { licence: "ODbL-1.0", attribution: "© OpenStreetMap contributors" };

/** A tool of the registry, by name. */
export function tool(name: string): ToolDef {
    const found = ALL_TOOLS.find((t) => t.name === name);
    if (found === undefined) throw new Error(`no tool ${name}`);
    return found;
}

/** Each write tool, arguments it accepts, and the arguments that name a path. */
export const CASES: ReadonlyArray<[string, Record<string, unknown>, string[][]]> = [
    [
        "add_layer",
        {
            profile: "kourou",
            layer: "a",
            label: "A",
            ...CREDIT,
            source: { kind: "prepared", file: "a.geojson" },
        },
        [["profile"], ["layer"], ["source", "file"]],
    ],
    [
        "add_join",
        {
            profile: "kourou",
            layer: "a",
            table: { kind: "prepared", file: "t.csv", profilesBase: "profiles" },
            on: { feature: "code", table: "code" },
            fields: { n: { column: "n", type: "number" } },
            licence: "Licence Ouverte 2.0",
            attribution: "Insee",
        },
        [["profile"], ["layer"], ["table", "file"]],
    ],
    [
        "set_style",
        { profile: "kourou", layer: "a", style: { mode: "simple" } },
        [["profile"], ["layer"]],
    ],
    ["set_view", { profile: "kourou" }, [["profile"]]],
    ["set_map", { profile: "kourou", title: "Kourou" }, [["profile"]]],
    ["set_menu", { profile: "kourou" }, [["profile"]]],
    [
        "set_basemap",
        {
            profile: "kourou",
            source: { kind: "xyz", url: "https://tiles.example.org/{z}/{x}/{y}.png" },
            label: "Plan",
            attribution: "© Example",
        },
        [["profile"]],
    ],
    [
        "set_itinerary",
        { profile: "kourou", endpoint: "https://routing.example.org" },
        [["profile"]],
    ],
    ["set_circuits", { profile: "kourou", layer: "a", title: "name" }, [["profile"], ["layer"]]],
    [
        "set_timeline",
        { profile: "kourou", dated: [{ by: "period", layer: "a", from: "2010" }] },
        [["profile"], ["dated", "0", "layer"]],
    ],
    [
        "set_fields",
        { profile: "kourou", layer: "a", title: "name" },
        [["profile"], ["layer"], ["title"]],
    ],
    ["remove_layer", { profile: "kourou", layer: "a" }, [["profile"], ["layer"]]],
    ["export_profile", { profile: "kourou" }, [["profile"]]],
    // It writes no file, but it is not read-only: it starts the preview and changes what it shows.
    ["show_profile", { profile: "kourou" }, [["profile"]]],
    [
        "prepare_data",
        { url: "https://data.example.org/a.geojson", steps: [], output: "b.geojson" },
        [["output"]],
    ],
];
