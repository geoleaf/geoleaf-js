/*!
 * @geoleaf/mcp — one server at a time per folder
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Two servers may be launched on one root: two clients, or one client with two windows. Each
 * orders its own writes; between them, a file does — `.geoleaf-mcp-<hash>.lock`, in the root,
 * created exclusively before a folder is read to be changed and removed once it is written. It
 * holds the machine and the process of its writer, and its date is refreshed while the work runs.
 *
 * A server stopped mid-write leaves its lock behind. It is put aside when its process is gone and
 * its date no longer moves, or after {@link ABANDONED_MS} without a refresh when the process cannot
 * be judged — another machine's, on a shared folder.
 *
 * The lock orders servers, not a person: a file saved by hand during a call is not seen.
 */

import { createHash, randomBytes } from "node:crypto";
import { link, lstat, open, readFile, rename, unlink, type FileHandle } from "node:fs/promises";
import { hostname } from "node:os";
import { join } from "node:path";

import { refuse, type Outcome } from "../tool.js";

/** How often a held lock is refreshed. */
const REFRESH_MS = 5_000;

/** Three refreshes missed: a process that is gone is not coming back to this lock. */
const SILENT_MS = 3 * REFRESH_MS;

/** Past this without a refresh, a lock is abandoned whoever wrote it. */
const ABANDONED_MS = 120_000;

/** How long a call waits for another server: twice {@link SILENT_MS}, under a client's patience. */
const WAIT_MS = 2 * SILENT_MS;

/** The pause between two tries. */
const RETRY_MS = 50;

const pause = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** The error code the system gave, or `undefined`. */
function codeOf(err: unknown): unknown {
    return (err as { code?: unknown } | null)?.code;
}

/** Whether the process that wrote a lock is known to be gone: same machine, no such process. */
async function isOwnerGone(path: string): Promise<boolean> {
    const [host, pid] = (await readFile(path, "utf8").catch(() => "")).split("\n");
    if (host !== hostname() || !/^\d{1,10}$/.test(pid ?? "")) return false;
    try {
        process.kill(Number(pid), 0);
        return false;
    } catch (err) {
        return codeOf(err) === "ESRCH";
    }
}

/**
 * Puts an abandoned lock aside, so that the next try creates a new one. The file is moved, then
 * judged: if another server had replaced it meanwhile, it is given back.
 */
async function clearAbandoned(path: string): Promise<void> {
    const info = await lstat(path).catch(() => null);
    if (info === null) return;
    const age = Date.now() - info.mtimeMs;
    const isAbandoned =
        age > ABANDONED_MS || (age > SILENT_MS && info.isFile() && (await isOwnerGone(path)));
    if (!isAbandoned) return;
    const aside = `${path}.${randomBytes(6).toString("hex")}`;
    try {
        await rename(path, aside);
    } catch {
        // Another server cleared it first.
        return;
    }
    const moved = await lstat(aside).catch(() => null);
    if (moved !== null && moved.ino !== info.ino) await link(aside, path).catch(() => undefined);
    await unlink(aside).catch(() => undefined);
}

/**
 * Creates the lock file and writes its owner in it. One that cannot be filled (a full disk) is
 * removed: standing without an owner, it would keep the folder busy until judged abandoned.
 *
 * @returns The open lock; `"taken"` when one stands there; `null` when none can be made.
 */
async function create(path: string): Promise<FileHandle | "taken" | null> {
    let handle: FileHandle;
    try {
        handle = await open(path, "wx", 0o600);
    } catch (err) {
        return codeOf(err) === "EEXIST" ? "taken" : null;
    }
    try {
        await handle.writeFile(`${hostname()}\n${process.pid}\n`);
        return handle;
    } catch {
        await release(path, handle);
        return null;
    }
}

/**
 * Creates the lock, waiting for whoever holds it.
 *
 * @returns The open lock; `"busy"` past the wait; `null` when the root takes no lock at all — the
 *   write itself will then say why.
 */
async function acquire(path: string, waitMs: number): Promise<FileHandle | "busy" | null> {
    const deadline = Date.now() + waitMs;
    for (;;) {
        const lock = await create(path);
        if (lock !== "taken") return lock;
        if (Date.now() >= deadline) return "busy";
        await clearAbandoned(path);
        await pause(RETRY_MS);
    }
}

/** Removes the lock, if the file at its place is still the one this server created. */
async function release(path: string, handle: FileHandle): Promise<void> {
    const own = await handle.stat().catch(() => null);
    await handle.close().catch(() => undefined);
    const standing = await lstat(path).catch(() => null);
    if (own !== null && standing?.ino === own.ino) await unlink(path).catch(() => undefined);
}

/**
 * Runs the change of a folder while no other server changes it.
 *
 * @param target - The launch root, already resolved; the folder changed, relative to it; and how
 *   long to wait for another server, 30 seconds by default.
 * @param work - The read, change and write.
 * @returns What `work` returns, or the refusal `busy` when another server kept the folder all that
 *   time; rejects as `work` rejects.
 * @example
 * ```ts
 * import { lockedFolder } from "./folder-lock.js";
 *
 * await lockedFolder({ root: "/srv/profiles", folder: "kourou" }, () => addLayerTo("/srv/profiles", args));
 * ```
 */
export async function lockedFolder(
    target: { root: string; folder: string; waitMs?: number },
    work: () => Promise<Outcome>
): Promise<Outcome> {
    // Hashed: a folder's name is an argument of the call, not yet checked here.
    const name = createHash("sha256").update(target.folder).digest("hex").slice(0, 16);
    const path = join(target.root, `.geoleaf-mcp-${name}.lock`);
    const held = await acquire(path, target.waitMs ?? WAIT_MS);
    if (held === "busy") {
        return refuse(
            "busy",
            "another GeoLeaf server is writing this folder; nothing was written: call again in a moment"
        );
    }
    if (held === null) return work();
    const beat = setInterval(() => {
        const now = new Date();
        void held.utimes(now, now).catch(() => undefined);
    }, REFRESH_MS);
    try {
        return await work();
    } finally {
        clearInterval(beat);
        await release(path, held);
    }
}
