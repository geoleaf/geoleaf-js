/**
 * A folder of the root that is not a profile is nobody's to write: someone's working folder, a
 * cloned repository, a folder that only shares the shape of a profile. Each write tool is driven
 * against one, and its content must come out byte for byte as it went in — nothing rewritten,
 * nothing removed, nothing added.
 */

import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { ALL_TOOLS } from "../tools/registry.js";
import { contextOn, fakeFetcher, tempRoot } from "./helpers.js";
import { CASES, POINTS, tool } from "./write-cases.js";

/** The folder that is not a profile: its files sit where a profile's would. */
const FOREIGN: Readonly<Record<string, string>> = {
    "config/core/settings.json": '{"mine": true}',
    "layers/a/data/mesures.csv": "a,b\n1,2\n",
    "layers/a/todo.md": "to do\n",
    "layers/a/a_config.json": '{"id": "a", "note": "mine"}',
    ".env": "PLACEHOLDER=not-a-secret\n",
    "notes.txt": "mine\n",
};

let root: string;
let cleanup: () => Promise<void>;

beforeEach(async () => {
    ({ root, cleanup } = await tempRoot());
    await mkdir(join(root, "_prepared"));
    await writeFile(join(root, "_prepared", "a.geojson"), POINTS, "utf8");
    await writeFile(join(root, "_prepared", "t.csv"), "code;n\n01;1\n", "utf8");
    for (const [path, text] of Object.entries(FOREIGN)) {
        const full = join(root, "monprojet", path);
        await mkdir(dirname(full), { recursive: true });
        await writeFile(full, text, "utf8");
    }
});
afterEach(() => cleanup());

/** Every file under a folder with the digest of its bytes, and every sub-folder. */
async function fingerprint(folder: string): Promise<string[]> {
    const out: string[] = [];
    const items = await readdir(folder, { recursive: true, withFileTypes: true });
    for (const item of items) {
        const full = join(item.parentPath, item.name);
        const shown = full.slice(folder.length + 1);
        if (item.isDirectory()) out.push(`${shown}/`);
        else
            out.push(
                `${shown} ${createHash("sha256")
                    .update(await readFile(full))
                    .digest("hex")}`
            );
    }
    return out.sort();
}

describe("the tools this guard runs", () => {
    it("🔴 are every tool that writes: one added and left out would pass unseen", () => {
        const writing = ALL_TOOLS.filter((t) => !t.readOnly).map((t) => t.name);
        expect(CASES.map(([name]) => name).sort()).toEqual(writing.sort());
    });
});

describe("a folder of the root that is not a profile", () => {
    it.each(CASES.map(([name, args]) => [name, args] as const))(
        "%s leaves it as it was",
        async (name, base) => {
            const before = await fingerprint(join(root, "monprojet"));
            const def = tool(name);
            const args = "profile" in base ? { ...base, profile: "monprojet" } : base;
            const ctx = contextOn(
                root,
                fakeFetcher({ "https://data.example.org/a.geojson": { body: POINTS } })
            );
            const out = await def.run(def.input.parse(args), ctx);
            if ("profile" in base) {
                expect(out, JSON.stringify(out)).toMatchObject({
                    ok: false,
                    code: "not-a-profile",
                });
                // The names of its files are nobody's to hand to the model.
                expect(JSON.stringify(out)).not.toMatch(/\.env|todo\.md|mesures|notes\.txt/);
            }
            expect(await fingerprint(join(root, "monprojet"))).toEqual(before);
            expect((await readdir(root)).sort()).toEqual(
                expect.arrayContaining(["_prepared", "monprojet"])
            );
            await expect(readdir(join(root, "_export", "monprojet"))).rejects.toThrow();
        }
    );

    it("is not listed by a read-only tool either", async () => {
        const def = tool("validate_profile");
        const out = await def.run(def.input.parse({ profile: "monprojet" }), contextOn(root));
        expect(out, JSON.stringify(out)).toMatchObject({ ok: false, code: "not-a-profile" });
        expect(JSON.stringify(out)).not.toMatch(/\.env|todo\.md|mesures|notes\.txt/);
    });
});

describe("where a profile is created", () => {
    const first = CASES[0]?.[1] ?? {};

    it("in a folder that does not exist", async () => {
        const def = tool("add_layer");
        const out = await def.run(def.input.parse({ ...first, profile: "neuf" }), contextOn(root));
        expect(out, JSON.stringify(out)).toMatchObject({ ok: true });
        expect(await readdir(join(root, "neuf"))).toContain("profile.json");
    });

    it("in a folder that exists and is empty", async () => {
        await mkdir(join(root, "vide"));
        const def = tool("add_layer");
        const out = await def.run(def.input.parse({ ...first, profile: "vide" }), contextOn(root));
        expect(out, JSON.stringify(out)).toMatchObject({ ok: true });
        expect(await readdir(join(root, "vide"))).toContain("profile.json");
    });

    it("never in a folder that holds one file, whatever its name", async () => {
        await mkdir(join(root, "presque"));
        await writeFile(join(root, "presque", "README.md"), "mine\n", "utf8");
        const def = tool("add_layer");
        const out = await def.run(
            def.input.parse({ ...first, profile: "presque" }),
            contextOn(root)
        );
        expect(out).toMatchObject({ ok: false, code: "not-a-profile" });
        expect(await readdir(join(root, "presque"))).toEqual(["README.md"]);
    });

    it("never over a profile.json that is not a JSON object", async () => {
        await mkdir(join(root, "casse"));
        await writeFile(join(root, "casse", "profile.json"), "[1, 2", "utf8");
        const def = tool("add_layer");
        const out = await def.run(def.input.parse({ ...first, profile: "casse" }), contextOn(root));
        expect(out).toMatchObject({ ok: false, code: "not-a-profile" });
        expect(await readFile(join(root, "casse", "profile.json"), "utf8")).toBe("[1, 2");
    });
});
