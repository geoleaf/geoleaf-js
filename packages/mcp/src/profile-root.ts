/*!
 * @geoleaf/mcp — the folder the server may touch
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Every read and write of the server goes through here, and stays inside the folder given at
 * launch (`--root`). A profile is named by its identifier, never by a path: the folder is
 * `<root>/<id>`, and every file under it is named by the profile structure of the kit
 * (`isSafeProfilePath`), never by a string a client sent.
 *
 * What a checked path leaves open is closed here:
 * - a symbolic link anywhere on the way is refused, read or write — it would lead out of the
 *   folder while its path looks inside;
 * - a file is opened without following a link (`O_NOFOLLOW` where the system has it) and without
 *   blocking (`O_NONBLOCK`), then judged on its descriptor: anything but a regular file (a FIFO, a
 *   device) is refused, and so is a file with more than one name — a hard link to a file outside
 *   the folder looks like a regular file inside it;
 * - a file is never written in place: its bytes go to a new file of random name in the same
 *   folder, created exclusively, which then takes the place of the old entry. A link or a second
 *   name standing at the target is replaced, never written through, and a failed write leaves the
 *   previous file whole;
 * - every opened file is checked to sit under the root once open: under Linux by the path of its
 *   descriptor (`/proc/self/fd`), elsewhere by the entry at its path being that very file in a
 *   folder that resolves under the root. A folder is checked again just before a rename or a
 *   removal in it.
 *
 * Node has no `openat`, so these checks narrow a race without closing it: a folder swapped for a
 * link in the instant between the last check and the system call still wins — for a rename or a
 * removal everywhere, for an open outside Linux. The root must not be written by anyone but the
 * user while the server runs (the README says so).
 *
 * Reads are bounded: a profile of more folders, files or bytes than the kit accepts is refused,
 * and a file is read through its descriptor up to its ceiling, never further — a file that grows
 * after it was sized is refused, not loaded.
 *
 * A refusal never names a path in its sentence: a file name is chosen by whoever wrote the folder
 * (a cloned repository, a link, a FIFO), and a sentence is read by the model as the server
 * speaking. The path travels beside it, as data ({@link rootRefusal}). An error of the file system
 * itself (a folder that cannot be read, a rename refused) becomes a refusal of the same form: its
 * own message names absolute paths.
 *
 * A folder the server removes (`_export/<id>.old`, `.next`) is removed entry by entry, never by a
 * recursive `rm`: Node's follows a sub-folder swapped for a link after its check and empties the
 * folder it leads to. Here every entry is checked, a link refused, and the folder that holds it
 * checked again before each removal — a swap costs one removal at most.
 *
 * Two folders of the root are not profiles: `_prepared/`, where `prepare_data` leaves its files,
 * and `_export/`, where `export_profile` writes. Their names start with `_`, which no profile
 * identifier can, so neither is ever opened as a profile.
 */

import { randomBytes } from "node:crypto";
import { type Stats, constants } from "node:fs";
import {
    type FileHandle,
    lstat,
    mkdir,
    open,
    readdir,
    realpath,
    rename,
    rmdir,
    unlink,
} from "node:fs/promises";
import { dirname, join, relative, sep } from "node:path";

import {
    MAX_FILE_BYTES,
    MAX_PROFILE_BYTES,
    type ReadEntry,
    isIdentifier,
    isSafeProfilePath,
} from "@geoleaf/profile-kit";

import { MAX_PATH, boundedText } from "./net/sniff.js";
import { type Outcome, refuse } from "./tool.js";

/** More files than this in one profile folder is refused before reading. */
const MAX_PROFILE_FILES = 2000;

/** More folders than this in one profile folder is refused before reading. */
const MAX_PROFILE_FOLDERS = 500;

/** A file is read through its descriptor this many bytes at a time. */
const READ_CHUNK = 1024 * 1024;

/** The sentence of a link refused. */
const LINK = "A symbolic link stands on the way: the server never follows one.";

/** The sentence of anything but a regular file. */
const NOT_REGULAR = "Something other than a regular file stands on the way.";

/** The sentence of a path that leads out of the root. */
const OUTSIDE = "The path leads out of the folder.";

/** The sentence of an entry that changed between its check and its open. */
const CHANGED = "A file changed while it was opened.";

/** The sentence of a file that is not there. */
const NOT_FOUND = "No file at that path.";

/** A read or write the folder refuses. */
export class RootError extends Error {
    override readonly name = "RootError";

    /**
     * @param code - A stable code: `invalid-id`, `no-profile`, `not-found`, `symlink`,
     *   `not-regular` (a FIFO, a device, anything but a file or a folder), `hard-link` (a file with
     *   more than one name), `outside-root`, `unsafe-path`, `too-large`, `unreadable` (the file
     *   system refused a read), `unwritable` (it refused a write), `set-aside` (a write would
     *   replace a file the opening set aside).
     * @param message - One fixed sentence, which never names a path: a name on disk is a third
     *   party's text.
     * @param path - The path concerned, relative to the root, as written on disk — handed back as
     *   data only, by {@link rootRefusal}.
     * @param setAside - For `set-aside`: why the opening set the file aside.
     */
    constructor(
        readonly code: string,
        message: string,
        readonly path?: string,
        readonly setAside?: string
    ) {
        super(message);
    }
}

/**
 * The refusal a tool answers with for a `RootError`: the fixed sentence, and the path beside it as
 * data, cleaned and bounded.
 *
 * @param err - The error.
 * @returns The refusal.
 */
export function rootRefusal(err: RootError): Outcome {
    if (err.path === undefined) return refuse(err.code, err.message);
    return refuse(err.code, err.message, {
        path: boundedText(err.path, MAX_PATH),
        ...(err.setAside !== undefined ? { setAside: err.setAside } : {}),
    });
}

/**
 * An error of the file system as a `RootError` of fixed sentence: its own message names absolute
 * paths. A `RootError`, or anything but a system error, passes unchanged.
 */
function systemRefusal(err: unknown, code: "unreadable" | "unwritable", path: string): unknown {
    if (err instanceof RootError) return err;
    const errno = (err as { code?: unknown } | null)?.code;
    if (typeof errno !== "string" || !errno.startsWith("E")) return err;
    return new RootError(
        code,
        code === "unreadable"
            ? "The file system refused to read a file of the folder."
            : "The file system refused to write a file of the folder.",
        path
    );
}

/** The files of a profile folder, as read. */
interface ProfileFiles {
    readonly id: string;
    /** Every regular file, path relative to the profile folder. */
    readonly entries: readonly ReadEntry[];
}

/**
 * The folder of a profile.
 *
 * @param root - The launch root, already resolved.
 * @param id - The profile identifier.
 * @returns The absolute folder path.
 * @throws {RootError} `invalid-id` when the identifier is not one the kit accepts.
 */
export function profileDir(root: string, id: string): string {
    if (!isIdentifier(id)) {
        throw new RootError("invalid-id", "The name given is not a profile identifier.", id);
    }
    return join(root, id);
}

/**
 * Reads every file of a profile folder.
 *
 * @param root - The launch root, already resolved.
 * @param id - The profile identifier.
 * @returns The files, paths relative to the profile folder, in a stable order.
 * @throws {RootError} `no-profile` when the folder does not exist; `symlink` when a link is met;
 *   `not-regular` for anything but a file or a folder; `hard-link` for a file with another name;
 *   `outside-root` when a file opened resolves outside the root; `too-large` beyond
 *   {@link MAX_PROFILE_FOLDERS} folders, {@link MAX_PROFILE_FILES} files, {@link MAX_FILE_BYTES}
 *   for one file or {@link MAX_PROFILE_BYTES} in all; `unreadable` when the system refuses to
 *   read a folder or a file.
 */
export async function readProfile(root: string, id: string): Promise<ProfileFiles> {
    const dir = profileDir(root, id);
    try {
        const info = await lstat(dir).catch(() => null);
        if (info === null || !info.isDirectory()) {
            if (info?.isSymbolicLink()) throw new RootError("symlink", LINK, id);
            throw new RootError("no-profile", "No profile of that name in the folder.", id);
        }
        await ensureUnder(root, dir);
        const paths = await listFiles(dir, id);
        let total = 0;
        const entries: ReadEntry[] = [];
        for (const path of paths) {
            // Bounded by what is left of the profile's budget, on the descriptor: a file of
            // several gigabytes, or one that grows while it is read, is refused, not loaded.
            const bytes = await readRegular(root, join(dir, path), `${id}/${path}`, {
                limit: Math.min(MAX_FILE_BYTES, MAX_PROFILE_BYTES - total),
                tooLarge: "The profile is larger than a profile may be.",
            });
            total += bytes.byteLength;
            entries.push({ path, bytes });
        }
        return { id, entries };
    } catch (err) {
        throw systemRefusal(err, "unreadable", id);
    }
}

/**
 * Every regular file under a folder, relative to it, sorted. A link or anything but a file or a
 * folder is refused, said, never skipped: a profile read without it would be written back without
 * it too.
 */
async function listFiles(base: string, id: string): Promise<string[]> {
    const found: string[] = [];
    const queue: string[] = [""];
    let folders = 0;
    while (queue.length > 0) {
        const rel = queue.shift() ?? "";
        const shown = rel === "" ? id : `${id}/${rel}`;
        const items = await readdir(join(base, rel), { withFileTypes: true }).catch(
            (err: unknown) => {
                throw systemRefusal(err, "unreadable", shown);
            }
        );
        for (const item of items.sort((a, b) => a.name.localeCompare(b.name))) {
            const path = rel === "" ? item.name : `${rel}/${item.name}`;
            if (item.isSymbolicLink()) throw new RootError("symlink", LINK, `${id}/${path}`);
            if (item.isDirectory()) {
                folders += 1;
                queue.push(path);
            } else if (item.isFile()) found.push(path);
            else throw new RootError("not-regular", NOT_REGULAR, `${id}/${path}`);
            if (found.length > MAX_PROFILE_FILES || folders > MAX_PROFILE_FOLDERS) {
                throw new RootError(
                    "too-large",
                    `More than ${MAX_PROFILE_FILES} files or ${MAX_PROFILE_FOLDERS} folders in the profile.`,
                    id
                );
            }
        }
    }
    return found;
}

/** The folder `prepare_data` writes its files in. */
export const PREPARED_DIR = "_prepared";

/** The folder `export_profile` writes in, one sub-folder per profile. */
export const EXPORT_DIR = "_export";

/** A prepared file's name: a short safe name, and one of the three formats prepared. */
const PREPARED_NAME = /^([a-z0-9][a-z0-9_-]{0,63})\.(geojson|fgb|csv)$/;

/**
 * Checks the name of a prepared file.
 *
 * @param name - The name a client gave.
 * @returns The name, unchanged.
 * @throws {RootError} `unsafe-path` for any other name — a name whose stem is not an identifier
 *   of the kit included, such as a device name of Windows (`nul.csv`).
 */
export function preparedName(name: string): string {
    const stem = PREPARED_NAME.exec(name)?.[1];
    if (stem === undefined || !isIdentifier(stem)) {
        throw new RootError(
            "unsafe-path",
            "Not a prepared file name: a short name ending in .geojson, .fgb or .csv.",
            name
        );
    }
    return name;
}

/**
 * Writes one file of a profile, creating its folders.
 *
 * @param root - The launch root, already resolved.
 * @param id - The profile identifier.
 * @param path - The file, relative to the profile folder, as the kit's structure names it.
 * @param bytes - The content.
 * @returns Nothing once written. Rejects with a `RootError`: `unsafe-path` for a path the kit
 *   refuses, `symlink` when a folder on the way or the file itself is a link, `not-regular` when
 *   the target is not a file, `outside-root` when a folder or the file written resolves outside
 *   the root, `unwritable` when the system refuses the write.
 */
export async function writeProfileFile(
    root: string,
    id: string,
    path: string,
    bytes: Uint8Array
): Promise<void> {
    await writeUnder(root, [profileSegment(id), ...checkedPath(path)], bytes);
}

/**
 * Removes one file of a profile — a file the profile no longer names. Absent, nothing happens.
 *
 * @param root - The launch root, already resolved.
 * @param id - The profile identifier.
 * @param path - The file, relative to the profile folder, as the kit's structure names it.
 * @throws {RootError} `unsafe-path` for a path the kit refuses; `symlink` when a folder on the way
 *   or the file itself is a link; `outside-root` when its folder resolves outside the root;
 *   `unwritable` when the system refuses the removal.
 */
export async function removeProfileFile(root: string, id: string, path: string): Promise<void> {
    const segments = [profileSegment(id), ...checkedPath(path)];
    const label = segments.join("/");
    try {
        const target = await walkExisting(root, segments);
        if (target === null) return;
        const info = await lstat(target);
        if (!info.isFile()) throw new RootError("symlink", NOT_REGULAR, label);
        await ensureUnder(root, dirname(target));
        await unlink(target);
    } catch (err) {
        throw systemRefusal(err, "unwritable", label);
    }
}

function profileSegment(id: string): string {
    profileDir("", id);
    return id;
}

function checkedPath(path: string): string[] {
    if (!isSafeProfilePath(path)) {
        throw new RootError(
            "unsafe-path",
            "The path is not one the profile structure names.",
            path
        );
    }
    return path.split("/");
}

/**
 * Writes bytes at a path of checked segments under the root, creating its folders. The bytes go
 * to a new file of random name in the target's folder, which is then renamed over the target: a
 * link or a second name at the target is replaced, never written through. A file replaced keeps
 * its permissions; a file that already holds these very bytes is left as it is.
 *
 * @param root - The launch root, already resolved.
 * @param segments - The path under the root, each segment already checked by its caller.
 * @param bytes - The content.
 * @throws {RootError} `symlink` when a folder on the way or the file is a link; `not-regular` when
 *   the target is not a file; `outside-root` when a folder, or the file opened, resolves outside
 *   the root; `unwritable` when the system refuses the write.
 */
export async function writeUnder(
    root: string,
    segments: readonly string[],
    bytes: Uint8Array
): Promise<void> {
    const label = segments.join("/");
    try {
        await writeChecked(root, segments, bytes, label);
    } catch (err) {
        throw systemRefusal(err, "unwritable", label);
    }
}

async function writeChecked(
    root: string,
    segments: readonly string[],
    bytes: Uint8Array,
    label: string
): Promise<void> {
    let dir = root;
    for (const segment of segments.slice(0, -1)) {
        dir = join(dir, segment);
        await ensureRealFolder(root, dir);
    }
    const target = join(dir, segments[segments.length - 1] ?? "");
    const existing = await lstat(target).catch(() => null);
    if (existing?.isSymbolicLink()) throw new RootError("symlink", LINK, label);
    if (existing && !existing.isFile()) throw new RootError("not-regular", NOT_REGULAR, label);
    // A file whose bytes are the same is left alone: its entry, its mode, its date.
    if (existing && (await sameBytes(root, target, label, existing, bytes))) return;
    // Same folder, so the rename never crosses a file system; the dot keeps it out of a listing
    // that a crash would leave it in — the kit sets aside any file its structure does not name.
    const temp = join(dir, `.geoleaf-${randomBytes(8).toString("hex")}.tmp`);
    // A new file takes the system's default (0o666) less the user's umask, as any program's; a
    // file replaced keeps the permissions it had — one the user made private stays private.
    const flags = constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | flagOf("O_NOFOLLOW");
    const handle = await openChecked(temp, flags, label);
    let placed = false;
    try {
        try {
            await checkOpened(root, handle, temp, label);
            // Before any byte is written: the content is never readable under a wider mode.
            if (existing) await handle.chmod(existing.mode & 0o777);
            await handle.writeFile(bytes);
        } finally {
            await handle.close();
        }
        await ensureUnder(root, dir);
        await rename(temp, target);
        placed = true;
    } finally {
        if (!placed) await unlink(temp).catch(() => undefined);
    }
}

/**
 * Whether the file at `target` already holds exactly these bytes, read through the same checks as
 * any read. A file that cannot be read so — a second name, a link put in its place — is not the
 * same: it is replaced, never written through.
 */
async function sameBytes(
    root: string,
    target: string,
    label: string,
    existing: Stats,
    bytes: Uint8Array
): Promise<boolean> {
    if (existing.size !== bytes.byteLength) return false;
    const current = await readRegular(root, target, label, {
        limit: bytes.byteLength,
        tooLarge: "The file is larger than a profile file may be.",
    }).catch(() => null);
    return current !== null && Buffer.from(current).equals(bytes);
}

/**
 * Reads a file at a path of checked segments under the root.
 *
 * @param root - The launch root, already resolved.
 * @param segments - The path under the root.
 * @returns The bytes.
 * @throws {RootError} `not-found` when absent; `symlink` when a folder on the way or the file is a
 *   link; `not-regular` for anything but a file; `hard-link` for a file with another name;
 *   `outside-root` when the file opened resolves outside the root; `too-large` beyond the kit's
 *   file ceiling; `unreadable` when the system refuses the read.
 */
export async function readUnder(root: string, segments: readonly string[]): Promise<Uint8Array> {
    const label = segments.join("/");
    try {
        const target = await walkExisting(root, segments);
        const info = target === null ? null : await lstat(target).catch(() => null);
        if (target === null || info === null) throw new RootError("not-found", NOT_FOUND, label);
        if (info.isSymbolicLink()) throw new RootError("symlink", LINK, label);
        // A FIFO is refused before it is opened, and again on its descriptor if it took the place
        // of the file meanwhile.
        if (!info.isFile()) throw new RootError("not-regular", NOT_REGULAR, label);
        return await readRegular(root, target, label, {
            limit: MAX_FILE_BYTES,
            tooLarge: "The file is larger than a profile file may be.",
        });
    } catch (err) {
        throw systemRefusal(err, "unreadable", label);
    }
}

/**
 * Writes a whole folder of the root at once: the files go into a sibling folder first, which then
 * takes the place of the previous one. A write that fails midway leaves the previous folder as it
 * was, never a mix of both. The sibling and the previous folder are removed entry by entry, a link
 * among them refused.
 *
 * @param root - The launch root, already resolved.
 * @param parent - The folder that holds it, under the root: `_export`.
 * @param name - The folder written: a checked identifier.
 * @param files - Its files, by path relative to it, as the kit's structure names them.
 * @returns Nothing once in place. Rejects with a `RootError` (`symlink`, `outside-root`,
 *   `unsafe-path`, `unwritable`) and leaves the previous folder untouched.
 */
export async function replaceFolder(
    root: string,
    parent: readonly string[],
    name: string,
    files: ReadonlyMap<string, Uint8Array>
): Promise<void> {
    profileSegment(name);
    const label = [...parent, name].join("/");
    try {
        await replaceChecked(root, parent, name, files);
    } catch (err) {
        throw systemRefusal(err, "unwritable", label);
    }
}

async function replaceChecked(
    root: string,
    parent: readonly string[],
    name: string,
    files: ReadonlyMap<string, Uint8Array>
): Promise<void> {
    // `.` cannot appear in an identifier: these two names never meet a profile's.
    const next = `${name}.next`;
    const old = `${name}.old`;
    let dir = root;
    for (const segment of parent) {
        dir = join(dir, segment);
        await ensureRealFolder(root, dir);
    }
    await removeTree(root, dir, next);
    await removeTree(root, dir, old);
    for (const [path, bytes] of files) {
        await writeUnder(root, [...parent, next, ...checkedPath(path)], bytes);
    }
    const target = join(dir, name);
    const previous = await lstat(target).catch(() => null);
    await ensureUnder(root, dir);
    if (previous !== null) {
        if (!previous.isDirectory()) {
            throw new RootError(
                "symlink",
                "The folder to replace is not a real folder.",
                shownPath(root, target)
            );
        }
        await rename(target, join(dir, old));
    }
    await rename(join(dir, next), target);
    await removeTree(root, dir, old);
}

/** A path as handed back: relative to the root, `/`-separated. */
function shownPath(root: string, path: string): string {
    return relative(root, path).split(sep).join("/");
}

/**
 * Removes an entry of a folder of the root and, for a folder, everything under it — one entry at
 * a time, never by a recursive `rm`. Each entry is read without following it, a link refused, and
 * the folder that holds it checked to resolve under the root just before its removal: a folder
 * swapped for a link between two checks costs one removal at most, never a whole folder outside.
 * Absent, nothing happens.
 */
async function removeTree(root: string, parent: string, name: string): Promise<void> {
    const path = join(parent, name);
    const info = await lstat(path).catch((err: NodeJS.ErrnoException) => {
        if (err.code === "ENOENT") return null;
        throw err;
    });
    if (info === null) return;
    if (info.isSymbolicLink()) throw new RootError("symlink", LINK, shownPath(root, path));
    if (info.isDirectory()) {
        await ensureUnder(root, path);
        for (const item of await readdir(path)) await removeTree(root, path, item);
        await ensureUnder(root, parent);
        await rmdir(path);
        return;
    }
    await ensureUnder(root, parent);
    await unlink(path);
}

/**
 * The absolute path of segments under the root, every folder on the way checked to be a real
 * folder; `null` when one of them, or the last segment, does not exist.
 */
async function walkExisting(root: string, segments: readonly string[]): Promise<string | null> {
    let current = root;
    for (const segment of segments.slice(0, -1)) {
        current = join(current, segment);
        const info = await lstat(current).catch(() => null);
        if (info === null) return null;
        if (!info.isDirectory()) {
            throw new RootError(
                "symlink",
                "A folder on the way is not a real folder.",
                shownPath(root, current)
            );
        }
    }
    const last = segments[segments.length - 1] ?? "";
    if (last === ".") return current;
    const target = join(current, last);
    return (await lstat(target).catch(() => null)) === null ? null : target;
}

/** Creates the folder if absent; refuses a link and a folder that resolves outside the root. */
async function ensureRealFolder(root: string, dir: string): Promise<void> {
    let info = await lstat(dir).catch(() => null);
    if (info === null) {
        // Another write may create it between the check and here: that is not a failure.
        await mkdir(dir).catch((err: NodeJS.ErrnoException) => {
            if (err.code !== "EEXIST") throw err;
        });
        info = await lstat(dir);
    }
    if (info.isSymbolicLink()) throw new RootError("symlink", LINK, shownPath(root, dir));
    else if (!info.isDirectory()) {
        throw new RootError(
            "unsafe-path",
            "A folder on the way is not a folder.",
            shownPath(root, dir)
        );
    }
    await ensureUnder(root, dir);
}

/** Refuses a folder whose real path is not the root or under it. */
async function ensureUnder(root: string, dir: string): Promise<void> {
    const real = await realpath(dir).catch(() => null);
    if (real === null || !isUnder(root, real)) {
        throw new RootError("outside-root", OUTSIDE, shownPath(root, dir));
    }
}

function isUnder(root: string, path: string): boolean {
    return path === root || path.startsWith(root.endsWith(sep) ? root : root + sep);
}

/**
 * A flag of `fs.constants`, or `0` where the system has none: `O_NOFOLLOW` does not exist under
 * Windows, and `x | undefined` would drop every flag without a word.
 */
function flagOf(name: "O_NOFOLLOW" | "O_NONBLOCK"): number {
    const value: unknown = (constants as Record<string, unknown>)[name];
    return typeof value === "number" ? value : 0;
}

/** Opens a file, a link at its place refused (`ELOOP` under `O_NOFOLLOW`). */
async function openChecked(path: string, flags: number, label: string): Promise<FileHandle> {
    return open(path, flags).catch((err: NodeJS.ErrnoException) => {
        if (err.code === "ELOOP") throw new RootError("symlink", LINK, label);
        if (err.code === "ENOENT") throw new RootError("not-found", NOT_FOUND, label);
        // Any other refusal of the system: its message names the absolute path.
        throw systemRefusal(
            err,
            (flags & constants.O_WRONLY) !== 0 ? "unwritable" : "unreadable",
            label
        );
    });
}

/**
 * Checks that a file just opened sits under the root, and returns its status read on the
 * descriptor. Under Linux the descriptor names its own path; elsewhere the entry at `path` must be
 * that very file — not a link, same inode where the system gives one — in a folder that resolves
 * under the root.
 */
async function checkOpened(
    root: string,
    handle: FileHandle,
    path: string,
    label: string
): Promise<Stats> {
    const stats = await handle.stat();
    const opened =
        process.platform === "linux"
            ? await realpath(`/proc/self/fd/${handle.fd}`).catch(() => null)
            : null;
    if (opened !== null) {
        if (!isUnder(root, opened)) {
            throw new RootError("outside-root", OUTSIDE, label);
        }
        return stats;
    }
    const entry = await lstat(path).catch(() => null);
    if (entry === null || entry.isSymbolicLink()) {
        throw new RootError("symlink", CHANGED, label);
    }
    const known = stats.ino !== 0 && entry.ino !== 0;
    if (known && (stats.ino !== entry.ino || stats.dev !== entry.dev)) {
        throw new RootError("symlink", CHANGED, label);
    }
    await ensureUnder(root, dirname(path));
    return stats;
}

/** How a read is bounded, and what its refusal says. */
interface ReadBound {
    readonly limit: number;
    readonly tooLarge: string;
}

/**
 * The bytes of a regular file, opened without following a link nor blocking, judged on its
 * descriptor, and read through it up to the bound.
 */
async function readRegular(
    root: string,
    path: string,
    label: string,
    bound: ReadBound
): Promise<Uint8Array> {
    const flags = constants.O_RDONLY | flagOf("O_NOFOLLOW") | flagOf("O_NONBLOCK");
    const handle = await openChecked(path, flags, label);
    try {
        const stats = await checkOpened(root, handle, path, label);
        if (!stats.isFile()) throw new RootError("not-regular", NOT_REGULAR, label);
        if (stats.nlink > 1) {
            throw new RootError(
                "hard-link",
                "The file has another name, possibly outside the folder.",
                label
            );
        }
        if (stats.size > bound.limit) throw new RootError("too-large", bound.tooLarge, label);
        return await readBounded(handle, bound, label);
    } finally {
        await handle.close();
    }
}

/** Reads a descriptor to its end, refusing once more than the bound has come. */
async function readBounded(
    handle: FileHandle,
    bound: ReadBound,
    label: string
): Promise<Uint8Array> {
    const chunks: Uint8Array[] = [];
    let total = 0;
    for (;;) {
        // One byte past the bound at most: enough to tell a file that grew.
        const chunk = new Uint8Array(Math.min(READ_CHUNK, bound.limit + 1 - total));
        const { bytesRead } = await handle.read(chunk, 0, chunk.byteLength, null);
        if (bytesRead === 0) break;
        total += bytesRead;
        if (total > bound.limit) throw new RootError("too-large", bound.tooLarge, label);
        chunks.push(chunk.subarray(0, bytesRead));
    }
    const out = new Uint8Array(total);
    let at = 0;
    for (const chunk of chunks) {
        out.set(chunk, at);
        at += chunk.byteLength;
    }
    return out;
}
