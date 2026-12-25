/**
 * What the server removes when it writes a whole folder, a new profile or an export: its own
 * working folders, and nothing that only bears a likely name. A copy kept by hand as
 * `kourou.old`, a draft in `kourou.next`, once went away without a word.
 */

import { mkdir, readFile, readdir, rename, symlink, utimes, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { replaceFolder, writeUnder } from "../profile-root.js";
import type { Outcome } from "../tool.js";
import { contextOn, tempRoot } from "./helpers.js";
import { CASES, POINTS, tool } from "./write-cases.js";

/**
 * The disk fails the renames of a call: the first whose source matches `once`, or every one that
 * comes after a rename onto `after` — a server stopped there, since nothing it wrote is undone,
 * unless `isAlive`: the disk refuses the renames, and the call still tidies what it can.
 */
let fault: { once?: RegExp; after?: RegExp; isAlive?: boolean } = {};
let isStopped = false;
vi.mock("node:fs/promises", async (original) => {
    const real = await original<typeof import("node:fs/promises")>();
    const refused = (): Error => Object.assign(new Error("EIO: i/o error"), { code: "EIO" });
    return {
        ...real,
        rename: async (from: string, to: string) => {
            if (isStopped) throw refused();
            if (fault.once?.test(from) === true) {
                fault = {};
                throw refused();
            }
            await real.rename(from, to);
            isStopped = fault.after?.test(to) === true;
        },
        rmdir: async (path: string) => {
            if (isStopped && fault.isAlive !== true) throw refused();
            await real.rmdir(path);
        },
    };
});

/** Ends the fault: the server is started again, on a disk that works. */
function restart(): void {
    fault = {};
    isStopped = false;
}

let root: string;
let cleanup: () => Promise<void>;

beforeEach(async () => {
    ({ root, cleanup } = await tempRoot());
    await mkdir(join(root, "_prepared"));
    await writeFile(join(root, "_prepared", "a.geojson"), POINTS, "utf8");
});
afterEach(async () => {
    restart();
    await cleanup();
});

async function answer(name: string, args: Record<string, unknown>): Promise<Outcome> {
    const def = tool(name);
    return def.run(def.input.parse(args), contextOn(root));
}
async function run(name: string, args: Record<string, unknown>): Promise<Outcome> {
    const out = await answer(name, args);
    expect(out, JSON.stringify(out)).toMatchObject({ ok: true });
    return out;
}
const create = () => run("add_layer", CASES[0]?.[1] ?? {});
const exportIt = () => run("export_profile", { profile: "kourou" });

/** A folder with one file of the user's. */
async function theirs(...path: string[]): Promise<string> {
    const folder = join(root, ...path);
    await mkdir(folder, { recursive: true });
    await writeFile(join(folder, "notes.txt"), "mine", "utf8");
    return join(folder, "notes.txt");
}

/** The server's working folders left in a folder. */
const working = async (dir: string): Promise<string[]> =>
    (await readdir(dir)).filter((name) => name.startsWith(".geoleaf-"));

const FILES = new Map([["profile.json", new TextEncoder().encode("{}")]]);

describe("a folder the user named like a copy", () => {
    it("🔴 a profile created beside `kourou.old` and `kourou.next` leaves both", async () => {
        const files = [await theirs("kourou.old"), await theirs("kourou.next")];
        await create();
        for (const file of files) expect(await readFile(file, "utf8")).toBe("mine");
        expect(await working(root)).toEqual([]);
    });

    it("🔴 an export written again beside them leaves both, `.git` included", async () => {
        await create();
        await exportIt();
        await rename(join(root, "_export", "kourou"), join(root, "_export", "kourou.old"));
        const files = [
            await theirs("_export", "kourou.old", ".git"),
            await theirs("_export", "kourou.next"),
        ];
        await exportIt();
        // A second one, over a folder that stands: the previous export is set aside, then removed.
        await exportIt();
        for (const file of files) expect(await readFile(file, "utf8")).toBe("mine");
        expect(await working(join(root, "_export"))).toEqual([]);
    });
});

describe("a server stopped while it wrote a folder", () => {
    const LEFT = [
        ".geoleaf-kourou-0123456789abcdef.next",
        ".geoleaf-kourou-0123456789abcdef.old",
    ] as const;

    it("🔴 the next write of that folder removes what was left, and only that", async () => {
        await theirs(LEFT[0]);
        // Nothing in it: the copy of nothing.
        await mkdir(join(root, LEFT[1], "layers"), { recursive: true });
        const kept = [
            // Another folder's, a name of another form, a longer identifier.
            await theirs(".geoleaf-cayenne-0123456789abcdef.old"),
            await theirs(".geoleaf-kourou-mine.old"),
            await theirs(".geoleaf-kourou-2-0123456789abcdef.old"),
        ];
        await writeFile(join(root, ".geoleaf-kourou-fedcba9876543210.old"), "a file", "utf8");
        await create();
        const names = await readdir(root);
        for (const name of LEFT) expect(names).not.toContain(name);
        for (const file of kept) expect(await readFile(file, "utf8")).toBe("mine");
        expect(names).toContain(".geoleaf-kourou-fedcba9876543210.old");
    });

    it("🔴 a rename that fails puts the previous folder back, and leaves nothing behind", async () => {
        await writeUnder(root, ["_export", "p", "before.txt"], new Uint8Array([1]));
        fault = { once: /\.next$/ };
        await expect(replaceFolder(root, ["_export"], "p", FILES)).rejects.toMatchObject({
            code: "unwritable",
        });
        expect(await readdir(join(root, "_export"))).toEqual(["p"]);
        expect(await readdir(join(root, "_export", "p"))).toEqual(["before.txt"]);
    });
});

describe("a server stopped between the two renames of a folder", () => {
    /** Sets the folder aside, and stops there: `name` is gone, its only copy is the `.old`. */
    async function stopBetween(parent: string[], name = "kourou", isAlive = false): Promise<void> {
        fault = { after: /\.old$/, isAlive };
        await expect(replaceFolder(root, parent, name, FILES)).rejects.toMatchObject({
            code: "unwritable",
            ...(isAlive ? { message: expect.stringContaining("set aside") } : {}),
        });
        expect(isStopped).toBe(true);
        expect(await readdir(join(root, ...parent))).not.toContain(name);
        restart();
    }
    const layersOf = async (): Promise<string[]> =>
        (await readdir(join(root, "kourou", "layers"))).sort();
    const LAYER_B = { ...CASES[0]?.[1], layer: "b", label: "B" };

    it.each([
        ["stopped there", false],
        ["the way back refused too", true],
    ])("🔴 a profile, %s: the next change completes it, and says so", async (_what, isAlive) => {
        await create();
        await stopBetween([], "kourou", isAlive);
        const out = await run("add_layer", LAYER_B);
        expect(await layersOf()).toEqual(["a", "b"]);
        expect(out).toMatchObject({ data: { restored: [{ folder: "kourou" }] } });
        expect(await working(root)).toEqual([]);
        // Said once: the next change has nothing to put back.
        expect(
            JSON.stringify(await run("set_map", { profile: "kourou", title: "K" }))
        ).not.toContain("restored");
    });

    it("🔴 a refusal says the profile was put back, and it is", async () => {
        await create();
        await stopBetween([]);
        const out = await answer("add_layer", CASES[0]?.[1] ?? {});
        expect(out).toMatchObject({ ok: false, reason: expect.stringContaining("put back") });
        expect(await layersOf()).toEqual(["a"]);
    });

    it("🔴 an export is put back, the user's edits in it said and kept", async () => {
        await create();
        await exportIt();
        const theirsNow = await theirs("_export", "kourou", ".git");
        await stopBetween(["_export"]);
        const out = await run("export_profile", { profile: "kourou" });
        expect(await readFile(theirsNow, "utf8")).toBe("mine");
        expect(out).toMatchObject({ data: { restored: [{ folder: "_export/kourou" }] } });
        expect(await working(join(root, "_export"))).toEqual([]);
    });

    it("🔴 an export written over the one put back is said too", async () => {
        await create();
        await exportIt();
        await stopBetween(["_export"]);
        const out = await run("export_profile", { profile: "kourou" });
        expect(out).toMatchObject({ data: { restored: [{ folder: "_export/kourou" }] } });
        expect(await readdir(join(root, "_export"))).toEqual(["kourou"]);
    });

    it("🔴 a refused export says the folder was put back", async () => {
        await create();
        await theirs("_export", "kourou");
        await stopBetween(["_export"]);
        const out = await answer("export_profile", { profile: "kourou" });
        expect(out).toMatchObject({
            ok: false,
            code: "unknown-files",
            reason: expect.stringContaining("put back"),
        });
        expect(await readdir(join(root, "_export"))).toEqual(["kourou"]);
    });

    it("🔴 of two folders set aside, the latest is put back and the other stays", async () => {
        const older = ".geoleaf-kourou-ffffffffffffffff.old";
        await create();
        await exportIt();
        await theirs("_export", "aside");
        await rename(join(root, "_export", "aside"), join(root, "_export", older));
        // The date a folder is set aside is the file system's: let it move on.
        await new Promise((resolve) => setTimeout(resolve, 50));
        await stopBetween(["_export"]);
        const out = await run("export_profile", { profile: "kourou" });
        expect(out).toMatchObject({
            data: { restored: [{ folder: "_export/kourou", stillAside: [older] }] },
        });
        expect((await readdir(join(root, "_export"))).sort()).toEqual([older, "kourou"]);
        // The export stood when this one started: what is aside is not its only copy.
        await exportIt();
        expect(await readdir(join(root, "_export"))).toEqual(["kourou"]);
    });

    it("🔴 an empty folder at its place does not stand for the profile", async () => {
        await create();
        await stopBetween([]);
        await mkdir(join(root, "kourou"));
        await run("add_layer", LAYER_B);
        expect(await layersOf()).toEqual(["a", "b"]);
    });

    it("🔴 a folder aside that holds a link, or is one, is neither followed nor put back", async () => {
        const outside = await tempRoot();
        try {
            await writeFile(join(outside.root, "notes.txt"), "mine", "utf8");
            const holds = ".geoleaf-kourou-0123456789abcdef.old";
            const isLink = ".geoleaf-kourou-fedcba9876543210.old";
            await theirs(holds);
            await symlink(outside.root, join(root, holds, "z"));
            await symlink(outside.root, join(root, isLink));
            const out = await run("add_layer", CASES[0]?.[1] ?? {});
            expect(JSON.stringify(out)).not.toContain("restored");
            await run("add_layer", LAYER_B);
            expect(await layersOf()).toEqual(["a", "b"]);
            expect((await working(root)).sort()).toEqual([holds, isLink]);
            expect(await readFile(join(root, holds, "notes.txt"), "utf8")).toBe("mine");
            expect(await readFile(join(outside.root, "notes.txt"), "utf8")).toBe("mine");
        } finally {
            await outside.cleanup();
        }
    });

    it("🔴 an export leaves whole a folder aside that holds a link", async () => {
        await create();
        await exportIt();
        const holds = ".geoleaf-kourou-0123456789abcdef.old";
        const file = await theirs("_export", holds);
        await symlink(root, join(root, "_export", holds, "z"));
        await exportIt();
        expect(await readFile(file, "utf8")).toBe("mine");
    });

    it.each(["show_profile", "validate_profile", "diagnose_boot"])(
        "🔴 %s says a copy is set aside, and moves nothing",
        async (name) => {
            await create();
            await stopBetween([]);
            const before = await readdir(root);
            const out = await answer(name, { profile: "kourou" });
            expect(out).toMatchObject({
                ok: false,
                code: "no-profile",
                reason: expect.stringContaining("puts it back"),
            });
            expect(await readdir(root)).toEqual(before);
        }
    );
});

describe("an export stopped on the way, over a folder that holds the user's files", () => {
    const folder = () => join(root, "_export", "kourou");

    beforeEach(async () => {
        await create();
        await exportIt();
        await theirs("_export", "kourou", ".git");
    });

    /** Adds a layer, then exports again, the server stopped once the layer's folder is written. */
    async function stoppedExport(): Promise<void> {
        await run("add_layer", { ...CASES[0]?.[1], layer: "b", label: "B" });
        fault = { after: /_export[\\/]kourou[\\/]layers[\\/]b[\\/]b_config\.json$/ };
        const def = tool("export_profile");
        const out = await def.run(def.input.parse({ profile: "kourou" }), contextOn(root));
        expect(out).toMatchObject({ ok: false, code: "unwritable" });
        expect(isStopped).toBe(true);
        restart();
    }

    it("🔴 the next one goes through, and leaves the user's files", async () => {
        await stoppedExport();
        await exportIt();
        expect(await readFile(join(folder(), ".git", "notes.txt"), "utf8")).toBe("mine");
        expect((await readdir(join(folder(), "layers"))).sort()).toEqual(["a", "b"]);
        // The record of what was under way is gone with it.
        const manifest = await readFile(join(folder(), ".geoleaf-export.json"), "utf8");
        expect(Object.keys(JSON.parse(manifest) as object)).toEqual(["version", "files"]);
    });

    it("🔴 a file it wrote and the next one no longer writes is removed", async () => {
        await stoppedExport();
        await run("remove_layer", { profile: "kourou", layer: "b" });
        await exportIt();
        const left = join(folder(), "layers", "b", "b_config.json");
        await expect(readFile(left)).rejects.toMatchObject({ code: "ENOENT" });
    });

    it("🔴 a file the user wrote meanwhile, where it was to write, is not taken for its own", async () => {
        await stoppedExport();
        const theirsNow = join(folder(), "layers", "b", "b_config.json");
        await writeFile(theirsNow, "my own", "utf8");
        const def = tool("export_profile");
        const out = await def.run(def.input.parse({ profile: "kourou" }), contextOn(root));
        expect(out).toMatchObject({ ok: false, code: "unknown-files" });
        expect(await readFile(theirsNow, "utf8")).toBe("my own");
    });

    it("🔴 a temporary file left behind goes away with the next export", async () => {
        const left = join(folder(), "layers", ".geoleaf-0123456789abcdef.tmp");
        await writeFile(left, "half", "utf8");
        const past = new Date(Date.now() - 120_000);
        await utimes(left, past, past);
        await exportIt();
        await expect(readFile(left)).rejects.toMatchObject({ code: "ENOENT" });
    });
});
