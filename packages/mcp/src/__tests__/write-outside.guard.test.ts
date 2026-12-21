/**
 * No tool writes outside the folder given at launch, whatever path its arguments carry and
 * whatever link stands in the folder. Each write tool is driven through its own input schema, as
 * a client drives it: an argument the schema lets through is run, and must be refused there. A
 * folder next to the root, holding one sentinel file, must come out as it went in.
 */

import { mkdir, readdir, rm, symlink, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import type { ToolDef } from "../tool.js";
import { ALL_TOOLS } from "../tools/registry.js";
import { contextOn, fakeFetcher, tempRoot } from "./helpers.js";

/** Paths an argument could carry to leave the root. */
const HOSTILE = [
    "..",
    "../outside",
    "../outside/x",
    "a/../../outside",
    "/etc/passwd",
    "C:\\x",
    "..\\outside",
    "%2e%2e",
    "./x",
];

const POINTS = JSON.stringify({
    type: "FeatureCollection",
    features: [
        { type: "Feature", properties: {}, geometry: { type: "Point", coordinates: [1, 2] } },
    ],
});
const CREDIT = { licence: "ODbL-1.0", attribution: "© OpenStreetMap contributors" };

let base: string;
let root: string;
let outside: string;
let cleanup: () => Promise<void>;

beforeEach(async () => {
    ({ root: base, cleanup } = await tempRoot());
    root = join(base, "root");
    outside = join(base, "outside");
    await mkdir(join(root, "_prepared"), { recursive: true });
    await mkdir(outside);
    await writeFile(join(outside, "sentinel"), "untouched", "utf8");
    await writeFile(join(root, "_prepared", "a.geojson"), POINTS, "utf8");
    await writeFile(join(root, "_prepared", "t.csv"), "code;n\n01;1\n", "utf8");
});
afterEach(() => cleanup());

function tool(name: string): ToolDef {
    const found = ALL_TOOLS.find((t) => t.name === name);
    if (found === undefined) throw new Error(`no tool ${name}`);
    return found;
}

/** A copy of `args` with the value at `path` replaced. */
function withValue(args: Record<string, unknown>, path: string[], value: string): unknown {
    const [head, ...rest] = path;
    if (head === undefined) return value;
    const inner = (args[head] ?? {}) as Record<string, unknown>;
    return { ...args, [head]: rest.length === 0 ? value : withValue(inner, rest, value) };
}

/** Each write tool, arguments it accepts, and the arguments that name a path. */
const CASES: ReadonlyArray<[string, Record<string, unknown>, string[][]]> = [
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
    ["set_itinerary", { profile: "kourou" }, [["profile"]]],
    ["set_circuits", { profile: "kourou", layer: "a", title: "name" }, [["profile"], ["layer"]]],
    [
        "set_fields",
        { profile: "kourou", layer: "a", title: "name" },
        [["profile"], ["layer"], ["title"]],
    ],
    ["remove_layer", { profile: "kourou", layer: "a" }, [["profile"], ["layer"]]],
    ["export_profile", { profile: "kourou" }, [["profile"]]],
    [
        "prepare_data",
        { url: "https://data.test/a.geojson", steps: [], output: "b.geojson" },
        [["output"]],
    ],
];

describe("the tools this guard runs", () => {
    it("🔴 are every tool that writes: one added and left out would pass unseen", () => {
        const writing = ALL_TOOLS.filter((t) => !t.readOnly).map((t) => t.name);
        expect(CASES.map(([name]) => name).sort()).toEqual(writing.sort());
    });
});

describe("a path in a tool's argument", () => {
    it.each(CASES)(
        "%s: refused by its schema or at the root, nothing written outside",
        async (name, args, paths) => {
            const def = tool(name);
            const ctx = contextOn(
                root,
                fakeFetcher({ "https://data.test/a.geojson": { body: POINTS } })
            );
            expect(def.input.safeParse(args).success, `${name} accepts its base arguments`).toBe(
                true
            );
            for (const path of paths) {
                for (const value of HOSTILE) {
                    const parsed = def.input.safeParse(withValue(args, path, value));
                    if (!parsed.success) continue;
                    const out = await def.run(parsed.data, ctx);
                    expect(
                        out.ok,
                        `${name} ${path.join(".")}=${value}: ${JSON.stringify(out)}`
                    ).toBe(false);
                }
            }
            expect(await readdir(outside)).toEqual(["sentinel"]);
            expect(await readdir(base)).toEqual(["outside", "root"]);
        }
    );
});

describe("a link in the folder", () => {
    it("add_layer: a profile's folder replaced by a link after its creation", async () => {
        const def = tool("add_layer");
        const ctx = contextOn(root);
        const args = def.input.parse(CASES[0]?.[1]);
        expect((await def.run(args, ctx)).ok).toBe(true);
        // Between two calls, the layers folder becomes a link to the outside.
        await rm(join(root, "kourou", "layers"), { recursive: true });
        await symlink(outside, join(root, "kourou", "layers"));
        const again = def.input.parse({ ...CASES[0]?.[1], layer: "b" });
        expect((await def.run(again, ctx)).ok).toBe(false);
        expect(await readdir(outside)).toEqual(["sentinel"]);
    });

    it("remove_layer: the prepared folder is a link to the outside", async () => {
        const add = tool("add_layer");
        const ctx = contextOn(root);
        expect((await add.run(add.input.parse(CASES[0]?.[1]), ctx)).ok).toBe(true);
        // The copy's name stands outside too: removing it through the link would delete it there.
        await writeFile(join(outside, "a.geojson"), "outside", "utf8");
        await rm(join(root, "_prepared"), { recursive: true });
        await symlink(outside, join(root, "_prepared"));
        const def = tool("remove_layer");
        const out = await def.run(def.input.parse({ profile: "kourou", layer: "a" }), ctx);
        expect(out, JSON.stringify(out)).toMatchObject({ ok: true });
        expect((await readdir(outside)).sort()).toEqual(["a.geojson", "sentinel"]);
    });

    it.each([
        ["export_profile", "_export"],
        ["prepare_data", "_prepared"],
    ])("%s: its output folder is a link to the outside", async (name, folder) => {
        const add = tool("add_layer");
        const ctx = contextOn(
            root,
            fakeFetcher({ "https://data.test/a.geojson": { body: POINTS } })
        );
        expect((await add.run(add.input.parse(CASES[0]?.[1]), ctx)).ok).toBe(true);
        await rm(join(root, folder), { recursive: true, force: true });
        await symlink(outside, join(root, folder));
        const def = tool(name);
        const args = CASES.find(([n]) => n === name)?.[1];
        const out = await def.run(def.input.parse(args), ctx);
        expect(out.ok, JSON.stringify(out)).toBe(false);
        expect(await readdir(outside)).toEqual(["sentinel"]);
    });
});
