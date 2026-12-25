/*!
 * @geoleaf/mcp — listening on the loopback address
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * What the two local HTTP servers share — the MCP endpoint and the preview page: they bind to
 * `127.0.0.1` only, refuse a request whose `Host` header names anything but that address (a
 * domain rebound to `127.0.0.1` sends its own name; `localhost` may lead to `::1`, where another
 * program of the machine could listen and receive the token), cut a connection that sends no
 * request, and hand each request to a web-standard handler.
 */

import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

import { hostHeaderValidationResponse } from "@modelcontextprotocol/server";

/** The only address the servers bind to. */
export const LOOPBACK = "127.0.0.1";

/**
 * The host a request may name: the address the servers listen on and announce. `localhost` is not
 * among them: a resolver may answer `::1` for it, which these servers do not hold.
 */
const LOOPBACK_HOSTNAMES = [LOOPBACK];

/** A web-standard handler: a request in, a response out. */
type Handler = (request: Request) => Response | Promise<Response>;

/**
 * The refusal of a request whose `Host` header does not name the loopback.
 *
 * @param request - The incoming request.
 * @returns A 403 response, or `undefined` when the header names the loopback.
 */
export function refuseForeignHost(request: Request): Response | undefined {
    return hostHeaderValidationResponse(request, LOOPBACK_HOSTNAMES);
}

/** How often Node looks for connections past their headers or request timeout, in milliseconds. */
const CHECK_INTERVAL_MS = 1_000;

/**
 * How long a client may take to send its headers, then its whole request — counted from the
 * connection, before any token is read. A local client sends both at once; Node's defaults let one
 * that trickles them hold a connection for minutes. A response that takes long is not cut: the
 * request ends where its body does.
 */
const HEADERS_TIMEOUT_MS = 5_000;
const REQUEST_TIMEOUT_MS = 10_000;

/**
 * Connections held at once: a browser opens six per host, an MCP client a few. Past it, a new
 * connection is closed at once, so that a flood of idle sockets cannot exhaust the process.
 */
const MAX_CONNECTIONS = 32;

/**
 * How long a connection may stay open without having sent a request: a client connects to ask.
 * The headers timeout counts from the first byte; a connection that sends none would otherwise
 * hold one of the {@link MAX_CONNECTIONS} for as long as it likes.
 */
const SILENT_TIMEOUT_MS = 3_000;

/** What differs between the two servers. */
interface LoopbackOptions {
    /**
     * A connection with nothing read nor written for this long is cut; none by default — an MCP
     * stream may stay silent for as long as a tool runs.
     */
    readonly idleTimeoutMs?: number;
}

/**
 * Starts an HTTP server on the loopback address, with the limits both servers share: headers and
 * request timeouts, a connection that sends nothing cut after a few seconds, and a ceiling on the
 * connections held at once.
 *
 * @param handle - The handler every request goes to.
 * @param port - The port to listen on; 0 lets the system pick a free one.
 * @param options - An idle timeout, for a server whose streams beat faster than it.
 * @returns The server and the port it listens on.
 */
export async function listenOnLoopback(
    handle: Handler,
    port: number,
    options: LoopbackOptions = {}
): Promise<{ server: Server; port: number }> {
    // Node checks the headers and request timeouts on this beat, fixed at creation: its default of
    // 30 s would let a client that trickles its headers hold a connection far past the timeout set.
    const server = createServer(
        {
            connectionsCheckingInterval: CHECK_INTERVAL_MS,
            headersTimeout: HEADERS_TIMEOUT_MS,
            requestTimeout: REQUEST_TIMEOUT_MS,
        },
        (req, res) => void answer(req, res, handle)
    );
    server.maxConnections = MAX_CONNECTIONS;
    // A connection that has sent nothing when its time is up is cut; one byte hands it to the
    // headers timeout.
    server.on("connection", (socket) => {
        const silent = setTimeout(() => socket.destroy(), SILENT_TIMEOUT_MS);
        silent.unref();
        const spoke = (): void => clearTimeout(silent);
        socket.once("data", spoke);
        socket.once("close", spoke);
    });
    if (options.idleTimeoutMs !== undefined) server.timeout = options.idleTimeoutMs;
    await new Promise<void>((resolve, reject) => {
        server.once("error", reject);
        server.listen(port, LOOPBACK, () => {
            server.off("error", reject);
            resolve();
        });
    });
    return { server, port: (server.address() as AddressInfo).port };
}

/**
 * Stops a server, cutting the connections still open — a stream the page holds would otherwise
 * keep it alive.
 *
 * @param server - The server to stop.
 * @returns Nothing once it no longer listens.
 */
export function closeServer(server: Server): Promise<void> {
    return new Promise<void>((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
    });
}

/** Bridges a Node request to the web-standard handler and writes its response back. */
async function answer(req: IncomingMessage, res: ServerResponse, handle: Handler): Promise<void> {
    try {
        const response = await handle(toWebRequest(req));
        const headers = new Map<string, string[]>();
        response.headers.forEach((value, name) => headers.set(name, [value]));
        // `Headers` joins several cookies into one line, which a browser would not split back.
        const cookies = response.headers.getSetCookie();
        if (cookies.length > 0) headers.set("set-cookie", cookies);
        res.writeHead(response.status, Object.fromEntries(headers));
        if (response.body === null) {
            res.end();
            return;
        }
        // A pipeline, not `pipe`: when the client goes away, the response's stream is cancelled, and
        // a handler that holds a page by it — the preview's event stream — learns that it left.
        await pipeline(Readable.fromWeb(response.body), res).catch(() => undefined);
    } catch {
        // The handlers answer their own errors: what reaches here is a broken connection.
        if (!res.headersSent) res.writeHead(500);
        res.end();
    }
}

function toWebRequest(req: IncomingMessage): Request {
    const headers = new Headers();
    for (const [name, value] of Object.entries(req.headers)) {
        if (Array.isArray(value)) for (const v of value) headers.append(name, v);
        else if (value !== undefined) headers.set(name, value);
    }
    // The URL is built on the loopback, never on the Host header: the header is checked, not trusted.
    const url = new URL(req.url ?? "/", `http://${LOOPBACK}`);
    const hasBody = req.method !== "GET" && req.method !== "HEAD";
    return new Request(url, {
        method: req.method ?? "GET",
        headers,
        ...(hasBody ? { body: Readable.toWeb(req) as ReadableStream, duplex: "half" } : {}),
    });
}
