/**
 * A lock whose file is created and cannot be filled — a full disk: it orders nothing, and left in
 * place it would keep the folder busy until it is judged abandoned.
 */

import type { FileHandle } from "node:fs/promises";
import { readdir } from "node:fs/promises";

import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { lockedFolder } from "../profile/folder-lock.js";
import { ok } from "../tool.js";
import { tempRoot } from "./helpers.js";

let isFull = false;
vi.mock("node:fs/promises", async (original) => {
    const real = await original<typeof import("node:fs/promises")>();
    const full = (): Promise<never> =>
        Promise.reject(Object.assign(new Error("ENOSPC: no space left"), { code: "ENOSPC" }));
    return {
        ...real,
        open: async (...args: Parameters<typeof real.open>): Promise<FileHandle> => {
            const handle = await real.open(...args);
            if (isFull) handle.writeFile = full;
            return handle;
        },
    };
});

let root: string;
let cleanup: () => Promise<void>;
beforeEach(async () => {
    ({ root, cleanup } = await tempRoot());
});
afterEach(async () => {
    isFull = false;
    await cleanup();
});

it("🔴 a lock that cannot be written is removed: the next call finds the folder free", async () => {
    isFull = true;
    // The work runs: its own write says why nothing can be written.
    const work = vi.fn(async () => ok(await readdir(root)));
    expect(await lockedFolder({ root, folder: "p" }, work)).toEqual(ok([]));
    isFull = false;
    const next = await lockedFolder({ root, folder: "p", waitMs: 120 }, () =>
        Promise.resolve(ok(1))
    );
    expect(next).toEqual(ok(1));
    expect(await readdir(root)).toEqual([]);
});
