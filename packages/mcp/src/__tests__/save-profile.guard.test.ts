/**
 * A change that fails on the way leaves the profile as it was: the refusal says nothing was
 * written, and that must be true of the folder. A new profile appears whole or not at all; an
 * existing one has every file already touched put back.
 */

import { createHash } from "node:crypto";
import { chmod, mkdir, readFile, readdir, symlink, utimes, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { removedNote } from "../profile/save-profile.js";
import { contextOn, tempRoot } from "./helpers.js";
import { POINTS, tool } from "./write-cases.js";

const CREDIT = { licence: "ODbL-1.0", attribution: "© OpenStreetMap contributors" };

let root: string;
let cleanup: () => Promise<void>;

beforeEach(async () => {
    ({ root, cleanup } = await tempRoot());
    await mkdir(join(root, "_prepared"));
    await writeFile(join(root, "_prepared", "a.geojson"), POINTS, "utf8");
});
afterEach(async () => {
    // A folder a test made read-only is opened again, or the cleanup fails.
    await chmod(join(root, "kourou", "layers"), 0o755).catch(() => undefined);
    await chmod(root, 0o755).catch(() => undefined);
    await cleanup();
});

/** Every file under a folder with the digest of its bytes. */
async function fingerprint(folder: string): Promise<string[]> {
    const out: string[] = [];
    for (const item of await readdir(folder, { recursive: true, withFileTypes: true })) {
        if (!item.isFile()) continue;
        const full = join(item.parentPath, item.name);
        const digest = createHash("sha256")
            .update(await readFile(full))
            .digest("hex");
        out.push(`${full.slice(folder.length + 1)} ${digest}`);
    }
    return out.sort();
}

const run = (name: string, args: Record<string, unknown>) => {
    const def = tool(name);
    return def.run(def.input.parse(args), contextOn(root));
};

const layer = (id: string) => ({
    profile: "kourou",
    layer: id,
    label: id.toUpperCase(),
    ...CREDIT,
    source: { kind: "prepared", file: "a.geojson" },
});

describe("a change to an existing profile that fails on the way", () => {
    // Root writes through a read-only folder: the failure this test needs cannot be made.
    it.skipIf(process.getuid?.() === 0)(
        "🔴 puts back every file it had already written",
        async () => {
            expect((await run("add_layer", layer("a"))).ok).toBe(true);
            const before = await fingerprint(join(root, "kourou"));
            // The new layer's folder cannot be made: the write fails after the first files.
            await chmod(join(root, "kourou", "layers"), 0o555);
            const out = await run("add_layer", layer("b"));
            expect(out, JSON.stringify(out)).toMatchObject({ ok: false, code: "unwritable" });
            await chmod(join(root, "kourou", "layers"), 0o755);
            expect(await fingerprint(join(root, "kourou"))).toEqual(before);
        }
    );
});

describe("a new profile whose write fails on the way", () => {
    it.skipIf(process.getuid?.() === 0)("leaves no folder of its name", async () => {
        await chmod(root, 0o555);
        const out = await run("add_layer", layer("a"));
        expect(out, JSON.stringify(out)).toMatchObject({ ok: false });
        await chmod(root, 0o755);
        expect((await readdir(root)).sort()).toEqual(["_prepared"]);
    });

    it("🔴 a link that bears a working folder's name is neither followed nor removed", async () => {
        // The first as a copy could be named, the second as a stopped server names its own.
        const links = ["kourou.next", ".geoleaf-kourou-0123456789abcdef.old"];
        for (const link of links) await symlink(join(root, "_prepared"), join(root, link));
        const out = await run("add_layer", layer("a"));
        expect(out, JSON.stringify(out)).toMatchObject({ ok: true });
        expect((await readdir(root)).sort()).toEqual(["_prepared", "kourou", ...links].sort());
        expect(await readdir(join(root, "_prepared"))).toEqual(["a.geojson"]);
    });

    it("is written beside its place, and leaves no working folder behind", async () => {
        expect((await run("add_layer", layer("a"))).ok).toBe(true);
        expect((await readdir(root)).sort()).toEqual(["_prepared", "kourou"]);
    });
});

describe("what a change removes", () => {
    it("is named in the answer, the replaced bundle aside", () => {
        const removed = ["profile-bundle.0123456789abcdef.json", "layers/a/data/a.geojson"];
        expect(removedNote({ removed })).toEqual({ removed: ["layers/a/data/a.geojson"] });
        expect(removedNote({ removed: removed.slice(0, 1) })).toEqual({});
    });

    it("says nothing when only the bundle was replaced", async () => {
        expect((await run("add_layer", layer("a"))).ok).toBe(true);
        const out = await run("set_map", { profile: "kourou", title: "Kourou" });
        expect(out.ok, JSON.stringify(out)).toBe(true);
        expect(JSON.stringify(out)).not.toContain('"removed"');
    });

    it("includes a temporary file a stopped write left behind, once it is old", async () => {
        expect((await run("add_layer", layer("a"))).ok).toBe(true);
        const old = join(root, "kourou", ".geoleaf-0123456789abcdef.tmp");
        const fresh = join(root, "kourou", "layers", ".geoleaf-fedcba9876543210.tmp");
        await writeFile(old, "half", "utf8");
        await writeFile(fresh, "half", "utf8");
        const past = new Date(Date.now() - 3_600_000);
        await utimes(old, past, past);
        const out = await run("set_map", { profile: "kourou", title: "Kourou" });
        expect(out, JSON.stringify(out)).toMatchObject({
            ok: true,
            data: { removed: [".geoleaf-0123456789abcdef.tmp"] },
        });
        await expect(readFile(old)).rejects.toThrow();
        // Written a moment ago: it may be another write in progress.
        expect(await readFile(fresh, "utf8")).toBe("half");
    });
});

describe("data nested deeper than a map's", () => {
    it("is refused before it is embedded, and nothing is written", async () => {
        const deep = `{"type":"FeatureCollection","features":[{"type":"Feature","properties":{"a":${"[".repeat(
            200
        )}${"]".repeat(200)}},"geometry":{"type":"Point","coordinates":[1,2]}}]}`;
        await writeFile(join(root, "_prepared", "deep.geojson"), deep, "utf8");
        const out = await run("add_layer", {
            ...layer("a"),
            source: { kind: "prepared", file: "deep.geojson" },
        });
        expect(out, JSON.stringify(out).slice(0, 300)).toMatchObject({
            ok: false,
            code: "too-deep",
        });
        expect((await readdir(root)).sort()).toEqual(["_prepared"]);
    });
});

describe("a prototype key as a name of the data", () => {
    it.each(["__proto__", "constructor", "prototype"])("%s is refused by set_style", (key) => {
        const parsed = tool("set_style").input.safeParse({
            profile: "kourou",
            layer: "a",
            style: { mode: "categorized", field: key },
        });
        expect(parsed.success).toBe(false);
    });

    it.each(["__proto__", "constructor", "prototype"])("%s is refused by add_join", (key) => {
        const base = {
            profile: "kourou",
            layer: "a",
            table: { kind: "prepared", file: "t.csv", profilesBase: "profiles" },
            licence: "Licence Ouverte 2.0",
            attribution: "Insee",
        };
        const input = tool("add_join").input;
        const asColumn = { on: { feature: "code", table: key }, fields: { n: { column: "n" } } };
        const asField = {
            on: { feature: "code", table: "code" },
            fields: { [key]: { column: "n" } },
        };
        expect(input.safeParse({ ...base, ...asColumn }).success).toBe(false);
        const parsed = input.safeParse({ ...base, ...asField });
        // The schema library drops a `__proto__` key of a record itself; the two others are refused.
        const fields: unknown = parsed.success ? Reflect.get(parsed.data as object, "fields") : {};
        expect(Object.keys(fields as object)).not.toContain(key);
        if (key !== "__proto__") expect(parsed.success).toBe(false);
    });

    it("a column that holds a dot stays a column", () => {
        const parsed = tool("add_join").input.safeParse({
            profile: "kourou",
            layer: "a",
            table: { kind: "prepared", file: "t.csv", profilesBase: "profiles" },
            on: { feature: "code", table: "Code.Insee" },
            fields: { n: { column: "n", type: "number" } },
            licence: "Licence Ouverte 2.0",
            attribution: "Insee",
        });
        expect(parsed.success, JSON.stringify(parsed.error?.issues)).toBe(true);
    });
});
