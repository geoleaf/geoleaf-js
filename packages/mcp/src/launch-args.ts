/*!
 * @geoleaf/mcp — the launch arguments
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Reads the command line a client launches the server with:
 *
 *     geoleaf-mcp --root <folder> [--http [port]] [--tools name,name…]
 *
 * `--root` is required: the server reads and writes in that one folder and nowhere else, so the
 * person who configures the client decides, once, what the model may touch. `--http` serves over
 * HTTP on the loopback address instead of stdio, behind a bearer token (see `local-http.ts`).
 * `--tools` exposes a subset of the tools — a model with a small context cannot hold the schemas
 * of every tool of every server it is given.
 */

import { realpathSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { parse, sep } from "node:path";

/** How the server talks to its client. */
export type TransportChoice =
    { readonly kind: "stdio" } | { readonly kind: "http"; readonly port: number };

/** The launch arguments, checked. */
export interface LaunchArgs {
    /** The folder the server may read and write, resolved to its real path. */
    readonly root: string;
    readonly transport: TransportChoice;
    /** The tools to expose, or `null` for all of them. */
    readonly tools: readonly string[] | null;
}

/** A launch the server refuses, with the sentence to print. */
export class LaunchError extends Error {
    override readonly name = "LaunchError";
}

/** The usage line printed with every launch error. */
export const USAGE = "usage: geoleaf-mcp --root <folder> [--http [port]] [--tools name,name…]";

/** Port 0 lets the system pick a free one, printed at start. */
const DEFAULT_HTTP_PORT = 0;

/** The variable that fixes the token of the HTTP endpoint, for a client that reads a config. */
export const HTTP_TOKEN_ENV = "GEOLEAF_MCP_TOKEN";

/** The shortest token accepted; a drawn one has 43 characters (256 bits). */
const MIN_HTTP_TOKEN_LENGTH = 32;

/** The fewest distinct characters accepted: a long run of one or two letters guesses fast. */
const MIN_HTTP_TOKEN_VARIETY = 12;

/**
 * The fewest distinct pairs of neighbouring characters accepted: a short pattern repeated
 * (`abcdefghijkl` three times) has many characters and few pairs; a drawn token of the shortest
 * length has about thirty.
 */
const MIN_HTTP_TOKEN_PAIRS = 20;

/** How many distinct pairs of neighbouring characters a text holds. */
function distinctPairs(text: string): number {
    const pairs = new Set<string>();
    for (let i = 0; i + 1 < text.length; i++) pairs.add(text.slice(i, i + 2));
    return pairs.size;
}

/**
 * Checks a token given for the HTTP endpoint.
 *
 * @param token - The token, as set in `GEOLEAF_MCP_TOKEN`.
 * @returns The token.
 * @throws {LaunchError} When it is shorter than {@link MIN_HTTP_TOKEN_LENGTH} characters, has
 *   fewer than {@link MIN_HTTP_TOKEN_VARIETY} distinct ones (`aaaa…` is not a secret), repeats a
 *   short pattern (fewer than {@link MIN_HTTP_TOKEN_PAIRS} distinct pairs of neighbours), or holds a
 *   character a header cannot carry (a space, a control character, non-ASCII). The error never
 *   quotes the token.
 */
export function checkHttpToken(token: string): string {
    if (token.length < MIN_HTTP_TOKEN_LENGTH) {
        throw new LaunchError(
            `${HTTP_TOKEN_ENV} is too short: at least ${MIN_HTTP_TOKEN_LENGTH} characters`
        );
    }
    if (new Set(token).size < MIN_HTTP_TOKEN_VARIETY) {
        throw new LaunchError(
            `${HTTP_TOKEN_ENV} repeats too few characters: at least ${MIN_HTTP_TOKEN_VARIETY} distinct ones, as a drawn token has`
        );
    }
    if (distinctPairs(token) < MIN_HTTP_TOKEN_PAIRS) {
        throw new LaunchError(
            `${HTTP_TOKEN_ENV} repeats a short pattern: draw it at random, as the server does when none is set`
        );
    }
    if (!/^[\x21-\x7e]+$/.test(token)) {
        throw new LaunchError(
            `${HTTP_TOKEN_ENV} holds a character a header cannot carry: printable ASCII only, no space`
        );
    }
    return token;
}

/**
 * Parses and checks the command line.
 *
 * @param argv - The arguments after the command name.
 * @param env - The environment: under `--http`, a `GEOLEAF_MCP_TOKEN` set there is checked now,
 *   before anything starts.
 * @returns The checked arguments.
 * @throws {LaunchError} When `--root` is missing or is not a folder, when a port is not a number
 *   from 0 to 65535, when `--tools` is empty, on an unknown argument, or under `--http` when
 *   `GEOLEAF_MCP_TOKEN` is set but refused by {@link checkHttpToken}.
 */
export function parseLaunchArgs(
    argv: readonly string[],
    env: Readonly<Record<string, string | undefined>> = process.env
): LaunchArgs {
    let root: string | null = null;
    let transport: TransportChoice = { kind: "stdio" };
    let tools: string[] | null = null;

    for (let i = 0; i < argv.length; i++) {
        const arg = argv[i];
        const next = argv[i + 1];
        if (arg === "--root") {
            root = requireValue(arg, next);
            i++;
        } else if (arg === "--http") {
            const hasPort = next !== undefined && !next.startsWith("--");
            transport = { kind: "http", port: hasPort ? parsePort(next) : DEFAULT_HTTP_PORT };
            if (hasPort) i++;
        } else if (arg === "--tools") {
            tools = parseToolList(requireValue(arg, next));
            i++;
        } else {
            throw new LaunchError(`unknown argument "${arg ?? ""}"`);
        }
    }
    if (root === null)
        throw new LaunchError("--root is required: the folder the server may write in");
    const token = env[HTTP_TOKEN_ENV];
    if (transport.kind === "http" && token !== undefined && token !== "") checkHttpToken(token);
    return { root: resolveRoot(root, env), transport, tools };
}

/** @throws {LaunchError} When the option has no value. */
function requireValue(option: string, value: string | undefined): string {
    if (value === undefined || value.startsWith("--")) {
        throw new LaunchError(`${option} needs a value`);
    }
    return value;
}

/** @throws {LaunchError} When the port is not an integer from 0 to 65535. */
function parsePort(raw: string): number {
    const port = Number(raw);
    if (!Number.isInteger(port) || port < 0 || port > 65535) {
        throw new LaunchError(`--http port must be an integer from 0 to 65535, got "${raw}"`);
    }
    return port;
}

/** @throws {LaunchError} When the list names no tool. */
function parseToolList(raw: string): string[] {
    const names = raw
        .split(",")
        .map((n) => n.trim())
        .filter((n) => n.length > 0);
    if (names.length === 0) throw new LaunchError("--tools names no tool");
    return names;
}

/** @throws {LaunchError} When the path does not exist or is not a folder. */
function resolveRoot(path: string, env: Record<string, string | undefined>): string {
    let real: string;
    try {
        real = realpathSync(path);
    } catch {
        throw new LaunchError(`--root "${path}" does not exist`);
    }
    if (!statSync(real).isDirectory()) throw new LaunchError(`--root "${path}" is not a folder`);
    const why = unfitRoot(real, env);
    if (why !== null) {
        throw new LaunchError(
            `--root "${path}" is ${why}: the server writes and removes files under its root. Give it a folder made for the maps, such as ~/GeoLeaf`
        );
    }
    return real;
}

/** Folders of the system: a root is neither one of them nor under one. */
const SYSTEM_FOLDERS: readonly string[] = [
    "/bin",
    "/boot",
    "/dev",
    "/etc",
    "/lib",
    "/lib64",
    "/proc",
    "/sbin",
    "/sys",
    "/usr",
    "/System",
    "/Library",
];

/** Folders that hold everybody's files: a root is not one of them, though it may sit under one. */
const SHARED_FOLDERS: readonly string[] = ["/home", "/Users", "/var", "/opt", "/root", "/tmp"];

/** Whether `path` is `folder` or sits under it. */
const within = (path: string, folder: string): boolean =>
    path === folder || path.startsWith(folder.endsWith(sep) ? folder : folder + sep);

/** A path resolved when it exists, as given otherwise. */
function resolved(path: string): string {
    try {
        return realpathSync(path);
    } catch {
        return path;
    }
}

/**
 * Why a folder is not one the server may be given as its root: the root of a disk, the home
 * folder or a folder above it, a folder of the system. Every sub-folder of the root is a profile
 * the tools may write; in such a folder, they would be somebody's files.
 *
 * @param real - The root, resolved.
 * @param env - The environment the Windows folders are read from (`SystemRoot`, `ProgramFiles`).
 * @returns What the folder is, to end the sentence "--root is …"; `null` for a folder that fits.
 */
function unfitRoot(real: string, env: Record<string, string | undefined>): string | null {
    if (real === parse(real).root) return "the root of a disk";
    const home = resolved(homedir());
    if (real === home) return "your home folder";
    if (within(home, real)) return "a folder above your home folder";
    const system = [
        ...SYSTEM_FOLDERS,
        ...[env["SystemRoot"], env["ProgramFiles"], env["ProgramFiles(x86)"]].filter(
            (folder): folder is string => folder !== undefined && folder !== ""
        ),
    ].map(resolved);
    if (system.some((folder) => within(real, folder))) return "a folder of the system";
    if (SHARED_FOLDERS.map(resolved).includes(real)) return "a folder everybody's files are in";
    return null;
}
