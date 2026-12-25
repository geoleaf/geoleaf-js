/**
 * Two servers on one root: each has its own write queue, and only the lock in the folder orders
 * them. The second server is a second copy of the module, with a queue of its own.
 */

import { spawnSync } from "node:child_process";
import { mkdir, readFile, readdir, symlink, unlink, utimes, writeFile } from "node:fs/promises";
import { hostname } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { lockedFolder } from "../profile/folder-lock.js";
import { ok, type Outcome } from "../tool.js";
import { contextOn, tempRoot, writeEmptyProfile } from "./helpers.js";
import { tool } from "./write-cases.js";

type Serialized = (r: string, f: string, work: () => Promise<Outcome>) => Promise<Outcome>;

let root: string;
let cleanup: () => Promise<void>;

beforeEach(async () => {
    ({ root, cleanup } = await tempRoot());
});
afterEach(() => cleanup());

/** The lock files standing in the root. */
const locks = async (): Promise<string[]> =>
    (await readdir(root)).filter((f) => f.startsWith(".geoleaf-mcp-"));

/** Leaves the lock of `p` as a server would, and returns its path. */
async function leaveLock(owner: string, ageMs: number): Promise<string> {
    let name = "";
    await lockedFolder({ root, folder: "p" }, async () => {
        name = (await locks())[0] ?? "";
        return ok(null);
    });
    const path = join(root, name);
    await writeFile(path, owner);
    const date = new Date(Date.now() - ageMs);
    await utimes(path, date, date);
    return path;
}

/** A process number that was one, and is no more. */
const goneProcess = (): number => spawnSync(process.execPath, ["-e", ""]).pid;

describe("two servers on one root", () => {
    it("🔴 change one folder one after the other: no change is lost", async () => {
        vi.resetModules();
        const first = (await import("../profile/write-queue.js")).serialized as Serialized;
        vi.resetModules();
        const second = (await import("../profile/write-queue.js")).serialized as Serialized;
        expect(first).not.toBe(second);
        const file = join(root, "count");
        await writeFile(file, "0");
        const addOne = async (): Promise<Outcome> => {
            const count = Number(await readFile(file, "utf8"));
            await new Promise((resolve) => setTimeout(resolve, 5));
            await writeFile(file, String(count + 1));
            return ok(null);
        };
        await Promise.all(
            Array.from({ length: 20 }, (_, i) => (i % 2 === 0 ? first : second)(root, "p", addOne))
        );
        expect(await readFile(file, "utf8")).toBe("20");
        expect(await locks()).toEqual([]);
    });

    it("🔴 a tool answers busy, and writes nothing, while the other holds the folder", async () => {
        await writeEmptyProfile(root, "p");
        const before = await readFile(join(root, "p", "profile.json"), "utf8");
        await leaveLock(`${hostname()}\n${process.pid}\n`, 0);
        const work = vi.fn(() =>
            tool("set_map").run({ profile: "p", title: "T" } as never, contextOn(root))
        );
        expect(await lockedFolder({ root, folder: "p", waitMs: 120 }, work)).toMatchObject({
            ok: false,
            code: "busy",
        });
        expect(work).not.toHaveBeenCalled();
        expect(await readFile(join(root, "p", "profile.json"), "utf8")).toBe(before);
        // Another folder is not concerned.
        expect(
            await lockedFolder({ root, folder: "q", waitMs: 120 }, () => Promise.resolve(ok(1)))
        ).toEqual(ok(1));
    });
});

describe("a lock left behind", () => {
    it("is put aside when its process is gone and it no longer moves", async () => {
        await leaveLock(`${hostname()}\n${goneProcess()}\n`, 20_000);
        expect(
            await lockedFolder({ root, folder: "p", waitMs: 500 }, () => Promise.resolve(ok(1)))
        ).toEqual(ok(1));
        expect(await locks()).toEqual([]);
    });

    it("is put aside after two minutes, whoever wrote it", async () => {
        await leaveLock("another-machine\n1\n", 121_000);
        expect(
            await lockedFolder({ root, folder: "p", waitMs: 500 }, () => Promise.resolve(ok(1)))
        ).toEqual(ok(1));
    });

    it.each([
        ["a living process that is slow", () => `${hostname()}\n${process.pid}\n`, 60_000],
        ["another machine", () => `another-machine\n${goneProcess()}\n`, 60_000],
        ["a process gone a moment ago", () => `${hostname()}\n${goneProcess()}\n`, 0],
    ])("is respected when it is of %s", async (_what, owner, age) => {
        const content = owner();
        const path = await leaveLock(content, age);
        const work = vi.fn(() => Promise.resolve(ok(1)));
        expect(await lockedFolder({ root, folder: "p", waitMs: 120 }, work)).toMatchObject({
            code: "busy",
        });
        expect(work).not.toHaveBeenCalled();
        expect(await locks()).toHaveLength(1);
        expect(await readFile(path, "utf8")).toBe(content);
    });

    it("🔴 a link in its place is never followed", async () => {
        const path = await leaveLock("x", 0);
        const outside = join(root, "elsewhere");
        await mkdir(outside);
        const target = join(outside, "kept");
        await writeFile(target, "kept");
        await unlink(path);
        await symlink(target, path);
        expect(
            await lockedFolder({ root, folder: "p", waitMs: 120 }, () => Promise.resolve(ok(1)))
        ).toMatchObject({
            code: "busy",
        });
        expect(await readFile(target, "utf8")).toBe("kept");
    });
});

describe("the lock of a work that fails", () => {
    it("is removed, and the failure passes through", async () => {
        await expect(
            lockedFolder({ root, folder: "p" }, () => Promise.reject(new Error("boom")))
        ).rejects.toThrow("boom");
        expect(await locks()).toEqual([]);
    });
});
