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
 * A whole folder is written and set aside under names drawn at random, `.geoleaf-<name>-<16 hex>`
 * ending in `.next` or `.old`: the only folders the server removes, and the form by which it knows
 * those a stopped server left. An `.old` may be the only copy of what stood at `<name>`: when
 * nothing stands there, it is put back ({@link restoreFolder}), and it is removed only when a
 * folder with files stood there before the write. A folder of any other name — a copy kept as `<name>.old` — is the
 * user's. Such a folder is removed entry by entry, never by a recursive `rm`: Node's follows a
 * sub-folder swapped for a link after its check and empties the folder it leads to. Here every
 * entry is checked, a link refused, and the folder that holds it checked again before each
 * removal — a swap costs one removal at most.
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

/** The sentence of a write that could neither end nor put back the folder it was replacing. */
const SET_ASIDE =
    "The file system refused the write, then to put the previous folder back: it is set aside, whole, and the next write of this folder puts it back.";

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

/** The code the system gave an error (`ENOENT`, `ELOOP`), or `undefined` for anything else. */
function errnoOf(err: unknown): string | undefined {
    const code = (err as { code?: unknown } | null)?.code;
    return typeof code === "string" ? code : undefined;
}

/**
 * An error of the file system as a `RootError` of fixed sentence: its own message names absolute
 * paths. A `RootError`, or anything but a system error, passes unchanged.
 */
function systemRefusal(err: unknown, code: "unreadable" | "unwritable", path: string): unknown {
    if (err instanceof RootError) return err;
    if (errnoOf(err)?.startsWith("E") !== true) return err;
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

/**
 * The file an export lists what it wrote in: the next export removes those files and no other.
 * Its name starts with a dot, which no file of a profile does.
 */
export const EXPORT_MANIFEST = ".geoleaf-export.json";

/** More entries than this under a folder to list is refused. */
const MAX_LISTED = 20_000;

/**
 * Every entry under a folder of the root that is not a folder — files, and links, which are
 * named and never followed.
 *
 * @param root - The launch root, already resolved.
 * @param segments - The folder, as checked segments under the root.
 * @returns The entries, relative to the folder, `/`-separated, sorted; `null` when the folder
 *   does not exist.
 * @throws {RootError} `symlink` when the folder or one on its way is a link; `not-regular` when
 *   the path is not a folder; `outside-root` when it resolves outside the root; `too-large` past
 *   {@link MAX_LISTED} entries; `unreadable` when the system refuses a listing.
 */
export async function listUnder(
    root: string,
    segments: readonly string[]
): Promise<string[] | null> {
    const label = segments.join("/");
    try {
        const base = await walkExisting(root, [...segments, "."]);
        const info = base === null ? null : await lstat(base).catch(() => null);
        if (base === null || info === null) return null;
        if (info.isSymbolicLink()) throw new RootError("symlink", LINK, label);
        if (!info.isDirectory()) throw new RootError("not-regular", NOT_REGULAR, label);
        await ensureUnder(root, base);
        const found: string[] = [];
        const queue: string[] = [""];
        while (queue.length > 0) {
            const rel = queue.shift() ?? "";
            for (const item of await readdir(join(base, rel), { withFileTypes: true })) {
                const path = rel === "" ? item.name : `${rel}/${item.name}`;
                if (item.isDirectory()) queue.push(path);
                else found.push(path);
                if (found.length + queue.length > MAX_LISTED) {
                    throw new RootError("too-large", "Too many files in the folder.", label);
                }
            }
        }
        return found.sort();
    } catch (err) {
        throw systemRefusal(err, "unreadable", label);
    }
}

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
 * @returns Nothing once removed. Rejects with a `RootError`: `unsafe-path` for a path the kit
 *   refuses, `symlink` when a folder on the way or the file itself is a link, `not-regular` when
 *   something else than a file stands in its place, `outside-root` when its folder resolves
 *   outside the root, `unwritable` when the system refuses the removal.
 */
export async function removeProfileFile(root: string, id: string, path: string): Promise<void> {
    await removeUnder(root, [profileSegment(id), ...checkedPath(path)]);
}

/** A temporary file a write of this server left behind: `.geoleaf-<16 hex>.tmp`. */
const STALE_TEMP = /^\.geoleaf-[0-9a-f]{16}\.tmp$/;

/** A temporary file younger than this may be a write in progress, of this server or another. */
const STALE_AFTER_MS = 60_000;

/**
 * Whether a file of a profile or of an export is a temporary file a write left behind.
 *
 * @param path - The file, relative to its folder.
 * @returns `true` for a name this server gives its temporary files, at any depth.
 */
export function isLeftTemp(path: string): boolean {
    return STALE_TEMP.test(path.slice(path.lastIndexOf("/") + 1));
}

/**
 * Removes a temporary file a write left behind — a server stopped between its write and its
 * rename. One written less than a minute ago is left: it may be a write in progress.
 *
 * @param root - The launch root, already resolved.
 * @param folder - The folder that listed it, as checked segments under the root.
 * @param path - The file, relative to that folder, as the folder listed it.
 * @returns Whether the file was removed. Rejects with the `RootError` of {@link removeUnder}.
 */
export async function removeLeftTemp(
    root: string,
    folder: readonly string[],
    path: string
): Promise<boolean> {
    const segments = [...folder, ...path.split("/")];
    if (!isLeftTemp(path) || segments.some((s) => s === "" || s === "." || s === "..")) {
        return false;
    }
    const info = await lstat(join(root, ...segments)).catch(() => null);
    if (info === null || !info.isFile() || Date.now() - info.mtimeMs < STALE_AFTER_MS) return false;
    await removeUnder(root, segments);
    return true;
}

/**
 * Removes one file at a path of checked segments under the root. Absent, nothing happens.
 *
 * @param root - The launch root, already resolved.
 * @param segments - The path under the root, each segment already checked by the caller.
 * @throws {RootError} `symlink` when a folder on the way or the file itself is a link;
 *   `not-regular` when a folder, a FIFO or a device stands in its place; `outside-root` when its
 *   folder resolves outside the root; `unwritable` when the system refuses the removal.
 */
export async function removeUnder(root: string, segments: readonly string[]): Promise<void> {
    const label = segments.join("/");
    try {
        const target = await walkExisting(root, segments);
        if (target === null) return;
        const info = await lstat(target);
        if (info.isSymbolicLink()) throw new RootError("symlink", LINK, label);
        if (!info.isFile()) throw new RootError("not-regular", NOT_REGULAR, label);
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
    let wasPlaced = false;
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
        wasPlaced = true;
    } finally {
        if (!wasPlaced) await unlink(temp).catch(() => undefined);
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
 * was, never a mix of both. The sibling and the previous folder, set aside, bear names drawn for
 * this write; they are removed entry by entry, a link among them refused.
 *
 * A server stopped midway leaves them behind, known by the form of their name. The next write of
 * the same folder removes a `.next`; an `.old`, when it holds no file or when files stood at `name`
 * before this write — else it may be the only copy of what the user had. One stopped between its
 * two renames leaves no folder at `name`: the caller first calls {@link restoreFolder}. Two writes
 * of one folder never run at once — the caller holds its lock — so no folder of that form is
 * another write's.
 *
 * @param root - The launch root, already resolved.
 * @param parent - The folder that holds it, under the root: `_export`.
 * @param name - The folder written: a checked identifier.
 * @param files - Its files, by path relative to it, as the kit's structure names them.
 * @param isRestored - Whether this write put the folder back first: the other folders set aside
 *   are then left where they are.
 * @returns Nothing once in place. Rejects with a `RootError` (`symlink`, `outside-root`,
 *   `unsafe-path`, `unwritable`) and leaves the previous folder untouched — or, when the system
 *   refuses to put it back, set aside, which the message says.
 */
export async function replaceFolder(
    root: string,
    parent: readonly string[],
    name: string,
    files: ReadonlyMap<string, Uint8Array>,
    isRestored = false
): Promise<void> {
    profileSegment(name);
    const label = [...parent, name].join("/");
    try {
        const target = await walkExisting(root, [...parent, name]);
        const didHoldFiles = target !== null && (await contentOf(target)) === "files";
        const dir = await replaceChecked(root, parent, name, files);
        await removeLeftFolders(root, { dir, name }, didHoldFiles && !isRestored);
    } catch (err) {
        throw systemRefusal(err, "unwritable", label);
    }
}

async function replaceChecked(
    root: string,
    parent: readonly string[],
    name: string,
    files: ReadonlyMap<string, Uint8Array>
): Promise<string> {
    // Neither name can be an identifier, nor one the user gave: a copy kept as `<name>.old` is not
    // the server's to remove.
    const own = `.geoleaf-${name}-${randomBytes(8).toString("hex")}`;
    const next = `${own}.next`;
    const old = `${own}.old`;
    let dir = root;
    for (const segment of parent) {
        dir = join(dir, segment);
        await ensureRealFolder(root, dir);
    }
    // Created here and nowhere else: a folder already at that name is refused, never filled.
    await mkdir(join(dir, next));
    let hasPrevious: boolean;
    try {
        for (const [path, bytes] of files) {
            const inside = path === EXPORT_MANIFEST ? [path] : checkedPath(path);
            await writeUnder(root, [...parent, next, ...inside], bytes);
        }
        hasPrevious = await swapFolders(root, dir, { name, next, old });
    } catch (err) {
        // The first failure is the one to report.
        await removeTree(root, dir, next).catch(() => undefined);
        throw err;
    }
    if (hasPrevious) await removeTree(root, dir, old);
    return dir;
}

/**
 * Puts `next` at the place of `name`, the folder that stood there moved to `old`; when that cannot
 * be done, the previous folder goes back where it was, or the error says that it is set aside.
 * Returns whether there was one.
 */
async function swapFolders(
    root: string,
    dir: string,
    { name, next, old }: { name: string; next: string; old: string }
): Promise<boolean> {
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
        // Before anything moves: a link under the folder would stop its removal half-way.
        await refuseLinksUnder(root, target);
        await rename(target, join(dir, old));
    }
    try {
        await rename(join(dir, next), target);
    } catch (err) {
        if (previous === null) throw err;
        await rename(join(dir, old), target).catch(() => {
            throw new RootError("unwritable", SET_ASIDE, shownPath(root, target));
        });
        throw err;
    }
    return previous !== null;
}

/** The working folders left for `name`: directories — never a link — of the form drawn for them. */
async function leftFolders(dir: string, name: string, ending: "next" | "old"): Promise<string[]> {
    const head = `.geoleaf-${name}-`;
    return (await readdir(dir, { withFileTypes: true }))
        .filter((item) => item.isDirectory() && item.name.startsWith(head))
        .map((item) => item.name)
        .filter((left) => left.endsWith(`.${ending}`))
        .filter((left) => /^[0-9a-f]{16}\.[a-z]+$/.test(left.slice(head.length)));
}

/** What a folder holds, at any depth, nothing followed: a link, files, or only folders. */
async function contentOf(folder: string): Promise<"link" | "files" | "nothing"> {
    let found: "files" | "nothing" = "nothing";
    for (const item of await readdir(folder, { withFileTypes: true })) {
        if (item.isSymbolicLink()) return "link";
        const inside = item.isDirectory() ? await contentOf(join(folder, item.name)) : "files";
        if (inside === "link") return inside;
        if (inside === "files") found = inside;
    }
    return found;
}

/**
 * Removes the working folders a stopped server left for a folder. One set aside goes only when it
 * holds no file, or when it is not the only copy (`isSuperseded`); one that holds a link is left
 * whole. What cannot be removed is left: the write it follows is done.
 */
async function removeLeftFolders(
    root: string,
    { dir, name }: { dir: string; name: string },
    isSuperseded: boolean
): Promise<void> {
    for (const left of await leftFolders(dir, name, "next")) {
        await removeTree(root, dir, left).catch(() => undefined);
    }
    for (const left of await leftFolders(dir, name, "old")) {
        const content = await contentOf(join(dir, left)).catch(() => "link" as const);
        if (content === "nothing" || (content === "files" && isSuperseded)) {
            await removeTree(root, dir, left).catch(() => undefined);
        }
    }
}

/**
 * The folders a stopped write set aside for a folder that is no longer there, the latest first:
 * those that hold files and no link. None when files, or anything but a folder, stand at its place.
 *
 * The latest is the one whose status changed last: a rename leaves the other dates of a folder as
 * they were.
 */
async function foldersAside(dir: string, name: string): Promise<string[]> {
    const standing = await lstat(join(dir, name)).catch(() => null);
    if (standing !== null) {
        if (!standing.isDirectory() || (await contentOf(join(dir, name))) !== "nothing") return [];
    }
    const found: { left: string; at: number }[] = [];
    for (const left of await leftFolders(dir, name, "old")) {
        if ((await contentOf(join(dir, left))) !== "files") continue;
        found.push({ left, at: (await lstat(join(dir, left))).ctimeMs });
    }
    return found.sort((a, b) => b.at - a.at).map(({ left }) => left);
}

/**
 * Whether a folder that is not there has a copy a stopped write set aside, which
 * {@link restoreFolder} would put back. Reads only.
 *
 * @param root - The launch root, already resolved.
 * @param name - The folder, directly under the root: a checked identifier.
 * @returns `true` when there is one; `false` too when the root cannot be read.
 */
export async function isSetAside(root: string, name: string): Promise<boolean> {
    return (await foldersAside(root, name).catch(() => [])).length > 0;
}

/**
 * Puts back a folder that a write stopped between its two renames had set aside: when no file
 * stands at its place, the latest folder set aside for it — one that holds files and no link —
 * goes back there. To call under the folder's lock, before anything of it is read: a change then
 * completes what the user had instead of starting it again.
 *
 * @param root - The launch root, already resolved.
 * @param parent - The folder that holds it, under the root: `[]` or `_export`.
 * @param name - The folder: a checked identifier.
 * @returns The names of the other folders still set aside, in the same parent; `null` when nothing
 *   was put back. Rejects with a `RootError` (`symlink`, `outside-root`, `unwritable`): the folder
 *   is then still set aside, and the caller writes nothing.
 */
export async function restoreFolder(
    root: string,
    parent: readonly string[],
    name: string
): Promise<string[] | null> {
    profileSegment(name);
    try {
        const dir = await walkExisting(root, [...parent, "."]);
        if (dir === null) return null;
        const [latest, ...others] = await foldersAside(dir, name);
        if (latest === undefined) return null;
        await ensureUnder(root, dir);
        // Folders without a file: Windows refuses to rename over one.
        await removeTree(root, dir, name);
        await rename(join(dir, latest), join(dir, name));
        await removeLeftFolders(root, { dir, name }, false);
        return others;
    } catch (err) {
        throw systemRefusal(err, "unwritable", [...parent, name].join("/"));
    }
}

/** Rejects when a folder holds a link, at any depth; nothing is followed. */
async function refuseLinksUnder(root: string, folder: string): Promise<void> {
    for (const item of await readdir(folder, { withFileTypes: true })) {
        const path = join(folder, item.name);
        if (item.isSymbolicLink()) throw new RootError("symlink", LINK, shownPath(root, path));
        if (item.isDirectory()) await refuseLinksUnder(root, path);
    }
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
    const info = await lstat(path).catch((err: unknown) => {
        if (errnoOf(err) === "ENOENT") return null;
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
        await mkdir(dir).catch((err: unknown) => {
            if (errnoOf(err) !== "EEXIST") throw err;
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
    return open(path, flags).catch((err: unknown) => {
        if (errnoOf(err) === "ELOOP") throw new RootError("symlink", LINK, label);
        if (errnoOf(err) === "ENOENT") throw new RootError("not-found", NOT_FOUND, label);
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
    const isComparable = stats.ino !== 0 && entry.ino !== 0;
    if (isComparable && (stats.ino !== entry.ino || stats.dev !== entry.dev)) {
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
