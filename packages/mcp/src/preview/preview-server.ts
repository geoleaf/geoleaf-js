/*!
 * @geoleaf/mcp — the preview server
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The HTTP side of the preview, on `127.0.0.1`. It serves:
 *
 * - the page and GeoLeaf's files (`/`, `/preview/`, `/core/`, `/engine/`, `/plugins/`), public
 *   code from a closed list — see `assets.ts`;
 * - `POST /_preview/open`: trades the opening code for the session secret, in the answer's body;
 * - with the secret only, as `Authorization: Bearer`: `GET /_preview/profile` (the profile to
 *   boot), `GET /_preview/events` (the server's messages, as a stream of events — the page reads
 *   it by `fetch`, which carries the header) and `POST /_preview/reply` (the page's messages, at a
 *   bounded rate per session);
 * - the page again under `/s/<key>/`, and with the key only, `GET /s/<key>/profiles/<id>/<path>`:
 *   the data files of the profile shown, read inside the folder, for the core's reads, which carry
 *   no header. The key is the session's data key — see `access.ts`.
 *
 * Every request is checked before its body is read: `Host` naming the loopback, then for the
 * channel and the data, a request from the preview's own origin carrying the session secret or
 * the data key. A body is read against a deadline, and the server cuts a client that sends its
 * headers or its request too slowly: a request read before any session must not hold a connection.
 */

import { readFile } from "node:fs/promises";
import type { Server } from "node:http";

import { isSafeProfilePath } from "@geoleaf/profile-kit";

import { closeServer, listenOnLoopback, refuseForeignHost } from "../net/loopback.js";
import { readUnder } from "../profile-root.js";
import { withPreviewAddresses } from "../site/page-address.js";
import { PreviewAccess, fromForeignPage } from "./access.js";
import { SERVED_PLUGINS, type ServedPackages, mediaTypeFor, servedFile } from "./assets.js";
import type { PreviewChannel } from "./channel.js";
import { ANSWER_POLICY, declaredHosts, pagePolicy } from "./page-policy.js";
import { MAX_MESSAGE_BYTES, parsePageMessage, type ServerMessage } from "./messages.js";

/** The profile the page boots, as the server holds it. */
export interface ShownProfile {
    readonly id: string;
    /** Bumped at every application: the page reports the revision it booted. */
    readonly revision: number;
    /** `profile.json`, naming its bundle. */
    readonly profile: Readonly<Record<string, unknown>>;
    /** The compiled bundle. */
    readonly bundle: Readonly<Record<string, unknown>>;
    /** The plugins the profile needs, loaded by the page before it boots. */
    readonly needs: readonly string[];
    /**
     * Policy sources the page may reach besides the hosts the profile writes: those its style
     * documents name, read when the profile was shown.
     */
    readonly styleHosts?: readonly string[];
    /** The hosts of the photos its cards show, read from the data: images only. */
    readonly photoHosts?: readonly string[];
}

/**
 * The policy sources the page may reach for a profile: the hosts its documents write, and those
 * its style documents name.
 *
 * @param shown - The profile shown, or `null`.
 * @returns The sources, for `pagePolicy`.
 */
function reachedHosts(shown: ShownProfile | null): string[] {
    if (shown === null) return [];
    return [...declaredHosts(shown.profile, shown.bundle), ...(shown.styleHosts ?? [])];
}

/** What the server reads and drives. */
export interface PreviewDeps {
    /** The launch root: the data files are read under it. */
    readonly root: string;
    readonly served: ServedPackages;
    readonly channel: PreviewChannel;
    /** The profile shown now, or `null` before the first `show_profile`. */
    shown(): ShownProfile | null;
    /** How long a request body may take to arrive, in milliseconds; for the tests. */
    readonly bodyTimeoutMs?: number;
}

/** A running preview server. */
export interface RunningPreview {
    /** `http://127.0.0.1:<port>` */
    readonly origin: string;
    readonly access: PreviewAccess;
    close(): Promise<void>;
}

/**
 * Headers every answer carries. The policy is the one of an answer that runs nothing; a page, a
 * script or a style sheet replaces it with the page's (`pagePolicy`), a profile's file with a
 * sandbox.
 */
const COMMON_HEADERS = {
    "content-security-policy": ANSWER_POLICY,
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
    "referrer-policy": "no-referrer",
};

/** How often the event stream says it is alive, so a proxy or a sleeping tab does not cut it. */
const HEARTBEAT_MS = 15_000;

/** The largest opening request: a code and nothing else. */
const MAX_OPEN_BYTES = 256;

/** How long a request body may take to arrive: the page posts on the same machine. */
const BODY_TIMEOUT_MS = 5_000;

/**
 * A connection with nothing read nor written for this long is cut; the stream beats faster. The
 * headers and request timeouts are the loopback server's, shared with the MCP endpoint.
 */
const IDLE_TIMEOUT_MS = 30_000;

/** A URL path, decoded; `null` when its escapes are malformed. */
function decodedPath(path: string): string | null {
    try {
        return decodeURIComponent(path);
    } catch {
        return null;
    }
}

const text = (status: number, body: string): Response =>
    new Response(body, {
        status,
        headers: { ...COMMON_HEADERS, "content-type": "text/plain; charset=utf-8" },
    });

/** The answer to a body that did not arrive in time; the connection is not kept. */
const tooSlow = (): Response =>
    new Response("request body too slow", {
        status: 408,
        headers: {
            ...COMMON_HEADERS,
            "content-type": "text/plain; charset=utf-8",
            connection: "close",
        },
    });

/**
 * Reads a request body, refusing it past a ceiling or a deadline without reading the rest.
 *
 * @param request - The request.
 * @param limit - The ceiling, in bytes.
 * @param timeoutMs - How long the whole body may take.
 * @returns The text; `null` when it is larger than the ceiling; `"timeout"` past the deadline.
 */
async function boundedText(
    request: Request,
    limit: number,
    timeoutMs: number
): Promise<string | null | typeof TIMEOUT> {
    const declared = Number(request.headers.get("content-length") ?? "0");
    if (declared > limit) return null;
    if (request.body === null) return "";
    // The stream of a request's body yields bytes; Node's types leave its chunks untyped.
    const reader: ReadableStreamDefaultReader<Uint8Array> = request.body.getReader();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const deadline = new Promise<typeof TIMEOUT>((resolve) => {
        timer = setTimeout(() => resolve(TIMEOUT), timeoutMs);
    });
    const chunks: Uint8Array[] = [];
    let total = 0;
    try {
        for (;;) {
            const next = await Promise.race([reader.read(), deadline]);
            if (next === TIMEOUT) {
                void reader.cancel().catch(() => undefined);
                return TIMEOUT;
            }
            if (next.done) break;
            total += next.value.byteLength;
            if (total > limit) {
                await reader.cancel();
                return null;
            }
            chunks.push(next.value);
        }
    } finally {
        clearTimeout(timer);
    }
    return Buffer.concat(chunks).toString("utf8");
}

/** What {@link boundedText} returns past its deadline. */
const TIMEOUT = "timeout" as const;

/**
 * Starts the preview server.
 *
 * @param deps - What it serves and drives.
 * @returns The running server, on a port the system chose.
 */
export async function startPreviewServer(deps: PreviewDeps): Promise<RunningPreview> {
    let access: PreviewAccess | null = null;
    let port = 0;
    const handle = (request: Request): Promise<Response> | Response =>
        access === null ? text(503, "starting") : route(request, deps, access, port);
    const started = await listenOnLoopback(handle, 0, { idleTimeoutMs: IDLE_TIMEOUT_MS });
    port = started.port;
    access = new PreviewAccess();
    const server: Server = started.server;
    return {
        origin: `http://127.0.0.1:${port}`,
        access,
        close: async () => {
            deps.channel.close();
            await closeServer(server);
        },
    };
}

async function route(
    request: Request,
    deps: PreviewDeps,
    access: PreviewAccess,
    port: number
): Promise<Response> {
    const host = refuseForeignHost(request);
    if (host !== undefined) return host;
    const path = new URL(request.url).pathname;
    const keyed = KEYED_PATH.exec(path);
    if (keyed !== null) return keyedRoute(request, deps, access, port, keyed);
    if (path.startsWith("/_preview/") || path.startsWith("/profiles/")) {
        if (fromForeignPage(request, port)) return text(403, "Forbidden: another origin");
        if (path === "/_preview/open" && request.method === "POST")
            return openSession(request, access, deps.bodyTimeoutMs ?? BODY_TIMEOUT_MS);
        if (!access.hasSession(request)) return text(403, "Forbidden: no session");
        return sessionRoute(request, path, deps, access);
    }
    if (request.method !== "GET" && request.method !== "HEAD")
        return text(405, "Method Not Allowed");
    return staticFile(deps, path);
}

/** A path under a data key: `/s/<key>/<rest>`. */
const KEYED_PATH = /^\/s\/([A-Za-z0-9_-]{1,64})\/(.*)$/;

/**
 * The page's folder named by a data key: the page itself, and the profile's files when the key is
 * a live session's — a read without credentials, from the preview's own origin only.
 */
async function keyedRoute(
    request: Request,
    deps: PreviewDeps,
    access: PreviewAccess,
    port: number,
    [, key = "", rest = ""]: RegExpExecArray
): Promise<Response> {
    if (request.method !== "GET" && request.method !== "HEAD")
        return text(405, "Method Not Allowed");
    if (rest === "" || rest === "index.html") return staticFile(deps, "/");
    if (!rest.startsWith("profiles/")) return text(404, "Not Found");
    if (fromForeignPage(request, port)) return text(403, "Forbidden: another origin");
    if (!access.hasDataKey(key)) return text(403, "Forbidden: unknown key");
    return profileFile(`/${rest}`, deps);
}

/**
 * Trades an opening code for a session. The secret travels in the body, never in a cookie: the
 * page keeps it in memory and sends it as a header, which no other server of the machine receives.
 */
async function openSession(
    request: Request,
    access: PreviewAccess,
    timeoutMs: number
): Promise<Response> {
    const body = await boundedText(request, MAX_OPEN_BYTES, timeoutMs);
    if (body === TIMEOUT) return tooSlow();
    let code: unknown;
    try {
        code = body === null ? null : (JSON.parse(body) as { code?: unknown }).code;
    } catch {
        code = null;
    }
    const session = typeof code === "string" ? access.open(code) : null;
    if (session === null) return text(403, "Forbidden: this opening link is spent or unknown");
    return new Response(JSON.stringify({ session: session.secret }), {
        status: 200,
        headers: { ...COMMON_HEADERS, "content-type": "application/json; charset=utf-8" },
    });
}

async function sessionRoute(
    request: Request,
    path: string,
    deps: PreviewDeps,
    access: PreviewAccess
): Promise<Response> {
    const rank = access.rankOf(request) ?? 0;
    if (path === "/_preview/reply" && request.method === "POST") {
        if (!access.allowMessage(request)) return text(429, "Too Many Requests");
        if (!deps.channel.accepts(rank)) return text(409, STALE_SESSION);
        return pageReply(request, deps, rank);
    }
    if (request.method !== "GET") return text(405, "Method Not Allowed");
    if (path === "/_preview/events") return eventStream(deps.channel, access, rank);
    if (path === "/_preview/profile") {
        const shown = deps.shown();
        if (shown === null) return text(404, "no profile shown yet");
        // The page registers every plugin served, so that the core can load one a layer asks for.
        // The page moves to `/s/<key>/`, so that an address relative to it carries the key.
        const dataBase = `/s/${access.dataKeyOf(request) ?? ""}`;
        const bundle = withPreviewAddresses(shown.bundle, shown.id);
        const answer = { ...shown, bundle, served: SERVED_PLUGINS, dataBase };
        return new Response(JSON.stringify(answer), {
            headers: { ...COMMON_HEADERS, "content-type": "application/json; charset=utf-8" },
        });
    }
    return text(404, "Not Found");
}

/** The refusal of a session older than the page attached, or one that was attached already. */
const STALE_SESSION =
    "Conflict: a newer preview page holds the link, or this session was used; open a new link";

async function pageReply(request: Request, deps: PreviewDeps, rank: number): Promise<Response> {
    const body = await boundedText(
        request,
        MAX_MESSAGE_BYTES,
        deps.bodyTimeoutMs ?? BODY_TIMEOUT_MS
    );
    if (body === TIMEOUT) return tooSlow();
    if (body === null) return text(413, "message too large");
    const parsed = parsePageMessage(body);
    if (!parsed.ok) return text(400, `message refused: ${parsed.refusal}`);
    if (parsed.message.type === "leaving") deps.channel.leave(rank);
    // A reply answers a request sent to the page attached: from any other session, it is a
    // forged diagnosis. A boot status may come while the page's stream opens.
    else if (parsed.message.type === "reply" && !deps.channel.holds(rank))
        return text(409, STALE_SESSION);
    else deps.channel.receive(parsed.message);
    return new Response(null, { status: 204, headers: COMMON_HEADERS });
}

/**
 * The server's messages to a page, as a stream of events. The page's session attaches only if it
 * is newer than every session attached before; otherwise the page that holds the link keeps it.
 * Once a page attaches, the opening codes still pending are revoked: a URL left in a tool's answer
 * can no longer take the page from it. The code of a reload is never among them — the reloaded
 * page trades it before it attaches.
 */
function eventStream(channel: PreviewChannel, access: PreviewAccess, rank: number): Response {
    const encoder = new TextEncoder();
    let detach: (() => void) | null = null;
    let heartbeat: ReturnType<typeof setInterval> | undefined;
    let controllerOf: ReadableStreamDefaultController<Uint8Array> | null = null;
    const link = {
        send: (message: ServerMessage) => write(`data: ${JSON.stringify(message)}\n\n`),
        close: () => {
            clearInterval(heartbeat);
            try {
                controllerOf?.close();
            } catch {
                // Already closed by the page.
            }
        },
    };
    const write = (chunk: string): void => {
        try {
            controllerOf?.enqueue(encoder.encode(chunk));
        } catch {
            stop();
        }
    };
    const stop = (): void => {
        clearInterval(heartbeat);
        detach?.();
        detach = null;
    };
    detach = channel.attach(link, rank);
    if (detach === null) return text(409, STALE_SESSION);
    access.revokeCodes();
    const stream = new ReadableStream<Uint8Array>({
        start(controller) {
            controllerOf = controller;
            heartbeat = setInterval(() => write(": alive\n\n"), HEARTBEAT_MS);
            heartbeat.unref();
            write(": open\n\n");
        },
        cancel: stop,
    });
    return new Response(stream, {
        headers: { ...COMMON_HEADERS, "content-type": "text/event-stream; charset=utf-8" },
    });
}

/** Types a profile's folder may hold that a browser would run, at the preview's own origin. */
const ACTIVE_TYPE = /^(text\/html|text\/javascript)/;

/**
 * The headers of a profile's file. The folder is written by a model and by the sources it read: a
 * page or a script in it must never run with the preview's origin and session. So a page or a
 * script is served as bytes, and every file is a sandboxed document should it be opened — an SVG
 * keeps its type, which the map's icons need, and runs nothing as an image nor, sandboxed, alone.
 */
function dataHeaders(rel: string): Record<string, string> {
    const type = mediaTypeFor(rel);
    return {
        "content-type": ACTIVE_TYPE.test(type) ? "application/octet-stream" : type,
        "content-security-policy": "sandbox; default-src 'none'",
    };
}

async function profileFile(path: string, deps: PreviewDeps): Promise<Response> {
    const shown = deps.shown();
    const [, , id = "", ...rest] = path.split("/");
    const rel = decodedPath(rest.join("/"));
    if (shown === null || id !== shown.id || rel === null || !isSafeProfilePath(rel)) {
        return text(404, "Not Found");
    }
    try {
        const bytes = await readUnder(deps.root, [id, ...rel.split("/")]);
        return new Response(bytes, { headers: { ...COMMON_HEADERS, ...dataHeaders(rel) } });
    } catch {
        return text(404, "Not Found");
    }
}

/**
 * A file of the closed list. A page, a script and a style sheet carry the page's policy: a script
 * run as a worker takes the policy of its own answer, and without one it would reach any host.
 */
async function staticFile(deps: PreviewDeps, path: string): Promise<Response> {
    const decoded = decodedPath(path);
    const file = decoded === null ? null : servedFile(deps.served, decoded);
    if (file === null) return text(404, "Not Found");
    try {
        const bytes = await readFile(file);
        const headers: Record<string, string> = {
            ...COMMON_HEADERS,
            "content-type": mediaTypeFor(file),
            "content-security-policy": pagePolicy(
                reachedHosts(deps.shown()),
                deps.shown()?.photoHosts
            ),
        };
        return new Response(new Uint8Array(bytes), { headers });
    } catch {
        return text(404, "Not Found");
    }
}
