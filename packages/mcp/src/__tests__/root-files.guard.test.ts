/**
 * What a checked path cannot see, replayed against the folder's reads and writes: a hard link to a
 * file outside the root, a FIFO, a file that grows after it was sized, a folder swapped for a link
 * between the check and the open, a system without `O_NOFOLLOW`. Each case is an attack the
 * server once let through; the outside folder must come out as it went in.
 *
 * The file system is the real one. Its `open`, `lstat` and `unlink` are wrapped so a test can act
 * at the exact moment between a check and the call it guards — the window an attacker races for.
 */

import { execFileSync } from "node:child_process";
import {
    closeSync,
    constants as fsConstants,
    linkSync,
    mkdirSync,
    openSync,
    readFileSync,
    readdirSync,
    renameSync,
    rmSync,
    statSync,
    symlinkSync,
    truncateSync,
    writeFileSync,
} from "node:fs";
import { join, sep } from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { MAX_FILE_BYTES } from "@geoleaf/profile-kit";

import {
    RootError,
    preparedName,
    profileDir,
    readProfile,
    readUnder,
    removeProfileFile,
    writeProfileFile,
} from "../profile-root.js";
import type { ToolDef } from "../tool.js";
import { ALL_TOOLS } from "../tools/registry.js";
import { contextOn, tempRoot, writeEmptyProfile } from "./helpers.js";

type Hook = (call: string, path: string, flags?: number) => void;

const hooks = vi.hoisted(() => ({
    /** Runs before each wrapped call, with its name and path. */
    before: null as Hook | null,
    /** Runs once a handle's status is read — after the size check of a read. */
    afterStat: null as ((path: string) => void) | null,
    /** Hides `O_NOFOLLOW` and `O_NONBLOCK`, as on Windows. */
    dropFlags: false,
    /** The flags of every `open`. */
    flags: [] as number[],
}));

vi.mock("node:fs/promises", async (importOriginal) => {
    const real = await importOriginal<typeof import("node:fs/promises")>();
    const open: typeof real.open = async (path, flags, mode) => {
        if (typeof flags === "number") hooks.flags.push(flags);
        hooks.before?.("open", String(path), typeof flags === "number" ? flags : undefined);
        const handle = await real.open(path, flags, mode);
        const after = hooks.afterStat;
        if (after !== null) {
            const stat = handle.stat.bind(handle);
            Object.assign(handle, {
                stat: async () => {
                    const s = await stat();
                    after(String(path));
                    return s;
                },
            });
        }
        return handle;
    };
    const lstat = ((path: string, opts?: object) => {
        hooks.before?.("lstat", String(path));
        return real.lstat(path, opts);
    }) as typeof real.lstat;
    const unlink: typeof real.unlink = (path) => {
        hooks.before?.("unlink", String(path));
        return real.unlink(path);
    };
    const wrapped = { ...real, open, lstat, unlink };
    return { ...wrapped, default: wrapped };
});

vi.mock("node:fs", async (importOriginal) => {
    const real = await importOriginal<typeof import("node:fs")>();
    // A copy: the real object is frozen, and a proxy may not hide a frozen property.
    const constants = new Proxy(
        { ...real.constants },
        {
            get: (target, key) =>
                hooks.dropFlags && (key === "O_NOFOLLOW" || key === "O_NONBLOCK")
                    ? undefined
                    : Reflect.get(target, key),
        }
    );
    return { ...real, constants, default: { ...real, constants } };
});

const POINTS = JSON.stringify({
    type: "FeatureCollection",
    features: [
        {
            type: "Feature",
            properties: { code: "01" },
            geometry: { type: "Point", coordinates: [1, 2] },
        },
    ],
});
const CREDIT = { licence: "ODbL-1.0", attribution: "© OpenStreetMap contributors" };
const SECRET = "code;n\n01;secret-of-the-user\n";

let base: string;
let root: string;
let outside: string;
let cleanup: () => Promise<void>;
const platform = process.platform;

beforeEach(async () => {
    ({ root: base, cleanup } = await tempRoot());
    root = join(base, "root");
    outside = join(base, "outside");
    mkdirSync(join(root, "_prepared"), { recursive: true });
    mkdirSync(outside);
    writeFileSync(join(outside, "secret.csv"), SECRET, "utf8");
    writeFileSync(join(root, "_prepared", "a.geojson"), POINTS, "utf8");
});
afterEach(async () => {
    hooks.before = null;
    hooks.afterStat = null;
    hooks.dropFlags = false;
    hooks.flags.length = 0;
    Object.defineProperty(process, "platform", { value: platform });
    await cleanup();
});

function tool(name: string): ToolDef {
    const found = ALL_TOOLS.find((t) => t.name === name);
    if (found === undefined) throw new Error(`no tool ${name}`);
    return found;
}

async function run(name: string, args: Record<string, unknown>) {
    const def = tool(name);
    return def.run(def.input.parse(args), contextOn(root));
}

/** A profile `kourou` with one layer `a`, embedded from `_prepared/a.geojson`. */
async function profileWithLayer(): Promise<void> {
    const out = await run("add_layer", {
        profile: "kourou",
        layer: "a",
        label: "A",
        ...CREDIT,
        source: { kind: "prepared", file: "a.geojson" },
    });
    expect(out.ok, JSON.stringify(out)).toBe(true);
}

/** The embedded data file of layer `a`, absolute. */
function dataFileOfA(): string {
    const dir = join(root, "kourou", "layers", "a");
    const found = readdirSync(dir, { recursive: true, encoding: "utf8" }).find((p) =>
        p.endsWith(".geojson")
    );
    if (found === undefined) throw new Error("layer a has no data file");
    return join(dir, found);
}

/** Settles within `ms`, or says it blocked. */
function within<T>(promise: Promise<T>, ms = 2000): Promise<T> {
    return Promise.race([
        promise,
        new Promise<T>((_, reject) =>
            setTimeout(() => reject(new Error(`blocked more than ${ms} ms`)), ms)
        ),
    ]);
}

/** A FIFO at `path`. Test-only: the server itself never runs a command. */
function mkfifo(path: string): void {
    execFileSync("mkfifo", [path]);
}

/** Opens the write side of a FIFO without blocking: frees a reader stuck on it, if any. */
function unblock(path: string): void {
    try {
        closeSync(openSync(path, fsConstants.O_WRONLY | fsConstants.O_NONBLOCK));
    } catch {
        // No reader waits on it: nothing to free.
    }
}

describe("a hard link to a file outside the root", () => {
    it("set_view: profile.json linked to an outside file is refused, the file untouched", async () => {
        await profileWithLayer();
        const victim = join(outside, "victim.json");
        const own = join(root, "kourou", "profile.json");
        writeFileSync(victim, readFileSync(own));
        const before = readFileSync(victim, "utf8");
        rmSync(own);
        linkSync(victim, own);
        const out = await run("set_view", {
            profile: "kourou",
            bounds: { west: -60, south: 0, east: -50, north: 10 },
        });
        expect(out, JSON.stringify(out)).toMatchObject({ ok: false, code: "hard-link" });
        expect(readFileSync(victim, "utf8")).toBe(before);
    });

    it("a write replaces the entry, never writes through a second name", async () => {
        await writeEmptyProfile(root, "demo");
        const victim = join(outside, "victim.json");
        writeFileSync(victim, "kept", "utf8");
        rmSync(join(root, "demo", "profile.json"));
        linkSync(victim, join(root, "demo", "profile.json"));
        await writeProfileFile(root, "demo", "profile.json", new TextEncoder().encode("{}"));
        expect(readFileSync(victim, "utf8")).toBe("kept");
        expect(readFileSync(join(root, "demo", "profile.json"), "utf8")).toBe("{}");
    });

    it("export_profile: a data file linked to a secret is not copied into _export", async () => {
        await profileWithLayer();
        const data = dataFileOfA();
        rmSync(data);
        linkSync(join(outside, "secret.csv"), data);
        const out = await run("export_profile", { profile: "kourou" });
        expect(out, JSON.stringify(out)).toMatchObject({ ok: false, code: "hard-link" });
        expect(JSON.stringify(out)).not.toContain("secret-of-the-user");
        const exported = join(root, "_export");
        const copied = readdirSync(root).includes("_export")
            ? readdirSync(exported, { recursive: true, encoding: "utf8" })
                  .map((p) => join(exported, p))
                  .filter((p) => statSync(p).isFile())
                  .map((p) => readFileSync(p, "utf8"))
            : [];
        expect(copied.join("\n")).not.toContain("secret-of-the-user");
    });

    it("add_join: a prepared table linked to a secret gives none of its values", async () => {
        await profileWithLayer();
        linkSync(join(outside, "secret.csv"), join(root, "_prepared", "t.csv"));
        const out = await run("add_join", {
            profile: "kourou",
            layer: "a",
            table: { kind: "prepared", file: "t.csv", profilesBase: "profiles" },
            on: { feature: "code", table: "code" },
            fields: { n: { column: "n", type: "string" } },
            licence: "Licence Ouverte 2.0",
            attribution: "Insee",
        });
        expect(out, JSON.stringify(out)).toMatchObject({ ok: false, code: "hard-link" });
        expect(JSON.stringify(out)).not.toContain("secret-of-the-user");
    });
});

describe("a FIFO in the root", () => {
    it("in a profile folder: refused by name, never skipped, without blocking", async () => {
        await writeEmptyProfile(root, "demo");
        mkfifo(join(root, "demo", "pipe.json"));
        await expect(within(readProfile(root, "demo"))).rejects.toMatchObject({
            code: "not-regular",
        });
    });

    it("as a prepared table: add_join answers instead of blocking", async () => {
        await profileWithLayer();
        const fifo = join(root, "_prepared", "t.csv");
        mkfifo(fifo);
        try {
            const out = await within(
                run("add_join", {
                    profile: "kourou",
                    layer: "a",
                    table: { kind: "prepared", file: "t.csv", profilesBase: "profiles" },
                    on: { feature: "code", table: "code" },
                    fields: { n: { column: "n", type: "string" } },
                    licence: "Licence Ouverte 2.0",
                    attribution: "Insee",
                })
            );
            expect(out).toMatchObject({ ok: false, code: "not-regular" });
        } finally {
            unblock(fifo);
        }
    });

    it("put in a file's place between its check and its open: refused on the descriptor", async () => {
        const file = join(root, "_prepared", "a.geojson");
        hooks.before = (call, path) => {
            if (call !== "open" || path !== file) return;
            hooks.before = null;
            rmSync(file);
            mkfifo(file);
        };
        try {
            await expect(within(readUnder(root, ["_prepared", "a.geojson"]))).rejects.toMatchObject(
                { code: "not-regular" }
            );
        } finally {
            unblock(file);
        }
    });
});

describe("a file read is bounded by its descriptor", () => {
    it("a file that grows past the ceiling after it was sized is refused", async () => {
        const file = join(root, "_prepared", "a.geojson");
        hooks.afterStat = (path) => {
            if (path !== file) return;
            hooks.afterStat = null;
            // Sparse: past the ceiling on paper, nothing on disk.
            truncateSync(file, MAX_FILE_BYTES + 1024);
        };
        // The size only, never the bytes: a failure would print fifty megabytes.
        const outcome = await readUnder(root, ["_prepared", "a.geojson"]).then(
            (bytes) => bytes.byteLength,
            (err: unknown) => err
        );
        expect(outcome).toMatchObject({ code: "too-large" });
    });

    it("a profile of too many folders is refused before it is read", async () => {
        await writeEmptyProfile(root, "demo");
        for (let i = 0; i <= 500; i++) mkdirSync(join(root, "demo", `d${i}`));
        await expect(readProfile(root, "demo")).rejects.toMatchObject({ code: "too-large" });
    });
});

/** Swaps `<root>/kourou` for a link to the outside, keeping its content aside. */
function swapProfileFolder(): void {
    renameSync(join(root, "kourou"), join(base, "aside"));
    symlinkSync(outside, join(root, "kourou"));
}

describe("a folder swapped for a link between the check and the open", () => {
    it.each(["linux", "darwin"])(
        "set_view (%s): the write is refused, nothing lands outside",
        async (system) => {
            await profileWithLayer();
            Object.defineProperty(process, "platform", { value: system });
            const inside = join(root, "kourou") + sep;
            hooks.before = (call, path, flags) => {
                if (call !== "open" || !path.startsWith(inside)) return;
                if (((flags ?? 0) & fsConstants.O_WRONLY) === 0) return;
                hooks.before = null;
                swapProfileFolder();
            };
            const out = await run("set_view", {
                profile: "kourou",
                bounds: { west: -60, south: 0, east: -50, north: 10 },
            });
            expect(out, JSON.stringify(out)).toMatchObject({ ok: false, code: "outside-root" });
            expect(readdirSync(outside)).toEqual(["secret.csv"]);
        }
    );

    it.each(["linux", "darwin"])(
        "a read (%s): the file opened through the link is refused, its bytes never returned",
        async (system) => {
            await profileWithLayer();
            const data = dataFileOfA();
            const rel = data.slice(join(root, "kourou").length + 1);
            // The same path under the outside folder holds the secret.
            mkdirSync(join(outside, rel, ".."), { recursive: true });
            writeFileSync(join(outside, rel), SECRET, "utf8");
            Object.defineProperty(process, "platform", { value: system });
            hooks.before = (call, path) => {
                if (call !== "open" || path !== data) return;
                hooks.before = null;
                swapProfileFolder();
            };
            await expect(readUnder(root, ["kourou", ...rel.split(sep)])).rejects.toMatchObject({
                code: "outside-root",
            });
        }
    );

    it("a removal: the folder is checked again before the unlink", async () => {
        await writeEmptyProfile(root, "kourou");
        mkdirSync(join(root, "kourou", "layers", "a"), { recursive: true });
        writeFileSync(join(root, "kourou", "layers", "a", "old.json"), "{}", "utf8");
        mkdirSync(join(outside, "layers", "a"), { recursive: true });
        writeFileSync(join(outside, "layers", "a", "old.json"), "victim", "utf8");
        const target = join(root, "kourou", "layers", "a", "old.json");
        let seen = 0;
        hooks.before = (call, path) => {
            if (call !== "lstat" || path !== target || ++seen < 2) return;
            hooks.before = null;
            swapProfileFolder();
        };
        await expect(removeProfileFile(root, "kourou", "layers/a/old.json")).rejects.toMatchObject({
            code: "outside-root",
        });
        expect(readFileSync(join(outside, "layers", "a", "old.json"), "utf8")).toBe("victim");
    });
});

describe("a system without O_NOFOLLOW (Windows)", () => {
    beforeEach(() => {
        hooks.dropFlags = true;
        Object.defineProperty(process, "platform", { value: "win32" });
    });

    it("never ORs a missing flag: every open gets a whole number", async () => {
        await writeEmptyProfile(root, "demo");
        await readProfile(root, "demo");
        await writeProfileFile(root, "demo", "profile.json", new TextEncoder().encode("{}"));
        expect(hooks.flags.length).toBeGreaterThan(0);
        for (const flags of hooks.flags) {
            expect(Number.isInteger(flags)).toBe(true);
            expect(flags & fsConstants.O_NOFOLLOW).toBe(0);
        }
    });

    it("a link put in a file's place before its open is caught after it", async () => {
        const file = join(root, "_prepared", "a.geojson");
        hooks.before = (call, path) => {
            if (call !== "open" || path !== file) return;
            hooks.before = null;
            rmSync(file);
            symlinkSync(join(outside, "secret.csv"), file);
        };
        await expect(readUnder(root, ["_prepared", "a.geojson"])).rejects.toMatchObject({
            code: "symlink",
        });
    });

    it("a hard link is refused on its descriptor", async () => {
        linkSync(join(outside, "secret.csv"), join(root, "_prepared", "t.csv"));
        await expect(readUnder(root, ["_prepared", "t.csv"])).rejects.toMatchObject({
            code: "hard-link",
        });
    });
});

describe("device names of Windows", () => {
    it.each(["con", "nul", "com1", "lpt9", "aux", "prn"])(
        "refuses %j as a profile, and as a folder of a profile",
        async (name) => {
            expect(() => profileDir(root, name)).toThrow(RootError);
            await expect(
                writeProfileFile(
                    root,
                    "demo",
                    `layers/${name}/${name}_config.json`,
                    new Uint8Array()
                )
            ).rejects.toMatchObject({ code: "unsafe-path" });
        }
    );

    it.each(["nul.csv", "con.geojson", "com1.csv"])("refuses %j as a prepared file", (name) => {
        expect(() => preparedName(name)).toThrow(RootError);
    });

    it("refuses NUL.json as a file of a profile", async () => {
        await expect(
            writeProfileFile(root, "demo", "NUL.json", new Uint8Array())
        ).rejects.toMatchObject({ code: "unsafe-path" });
    });
});

describe("the files written follow the user's umask", () => {
    it("0o666 less the umask, not a mode of its own", async () => {
        const previous = process.umask(0o002);
        try {
            await writeProfileFile(root, "demo", "profile.json", new TextEncoder().encode("{}"));
        } finally {
            process.umask(previous);
        }
        expect(statSync(join(root, "demo", "profile.json")).mode & 0o777).toBe(0o664);
    });

    it("leaves no temporary file behind", async () => {
        await writeProfileFile(root, "demo", "profile.json", new TextEncoder().encode("{}"));
        expect(readdirSync(join(root, "demo"))).toEqual(["profile.json"]);
    });
});
