/**
 * No tool writes outside the folder given at launch, whatever path its arguments carry and
 * whatever link stands in the folder. Each write tool is driven through its own input schema, as
 * a client drives it: an argument the schema lets through is run, and must be refused there. A
 * folder next to the root, holding one sentinel file, must come out as it went in.
 */

import { mkdir, readdir, rm, symlink, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { ALL_TOOLS } from "../tools/registry.js";
import { contextOn, fakeFetcher, tempRoot } from "./helpers.js";
import { CASES, POINTS, tool } from "./write-cases.js";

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

/** A copy of `args` with the value at `path` replaced. */
function withValue(args: Record<string, unknown>, path: string[], value: string): unknown {
    const [head, ...rest] = path;
    if (head === undefined) return value;
    const inner = (args[head] ?? {}) as Record<string, unknown>;
    return { ...args, [head]: rest.length === 0 ? value : withValue(inner, rest, value) };
}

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
                fakeFetcher({ "https://data.example.org/a.geojson": { body: POINTS } })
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
            fakeFetcher({ "https://data.example.org/a.geojson": { body: POINTS } })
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
