/*!
 * @geoleaf/mcp — the HTTP transport, on the loopback address
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Serves the MCP endpoint over HTTP on `127.0.0.1` only. A server listening on the loopback is
 * still reachable from any web page the user opens, by DNS rebinding or by a cross-site request,
 * and from every process of every user of the machine, so three checks run before a request is
 * read:
 *
 * - a request that carries an `Origin` is refused — an MCP client is a program, not a page, and
 *   sends none; a browser always does on a cross-origin request;
 * - the `Host` header must name `127.0.0.1`, the address announced — a rebound domain sends its
 *   own name, and `localhost` may lead to `::1`, which this server does not hold;
 * - the request carries the endpoint's token, as `Authorization: Bearer <token>` — compared in
 *   constant time, a 401 otherwise. The token is drawn at start (256 random bits), or read from
 *   `GEOLEAF_MCP_TOKEN` for a client whose configuration holds it; a drawn token is announced
 *   once, on standard error, with the header a client configuration needs, and nowhere else.
 *
 * The endpoint is `/mcp`. Both eras of the protocol are served by the SDK's handler from the same
 * server factory.
 */

import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

import { createMcpHandler, type McpServerFactory } from "@modelcontextprotocol/server";

import { HTTP_TOKEN_ENV, checkHttpToken } from "./launch-args.js";
import { LOOPBACK, closeServer, listenOnLoopback, refuseForeignHost } from "./net/loopback.js";

/** The path of the MCP endpoint. */
const MCP_PATH = "/mcp";

/** A running HTTP endpoint. */
export interface LocalHttpEndpoint {
    /** The endpoint's URL, with the port the system chose when 0 was asked. */
    readonly url: string;
    /** Stops listening and tears the handler down. */
    close(): Promise<void>;
}

/** How the endpoint gets its token and says so. */
export interface LocalHttpOptions {
    /** The token to require; by default `GEOLEAF_MCP_TOKEN`, or one drawn at start. */
    readonly token?: string;
    /** Where the environment is read; `process.env` by default. */
    readonly env?: Readonly<Record<string, string | undefined>>;
    /**
     * Where the start is announced — the drawn token with it, once; standard error by default.
     * Never standard output, which carries the protocol under stdio.
     */
    readonly announce?: (line: string) => void;
}

/** Random bytes in a drawn token: 256 bits. */
const TOKEN_BYTES = 32;

/** A SHA-256 digest, so that two tokens compare in constant time whatever their lengths. */
const digest = (value: string): Buffer => createHash("sha256").update(value, "utf8").digest();

/**
 * True when the request carries the token as `Authorization: Bearer <token>`, compared in
 * constant time.
 *
 * @param request - The incoming request.
 * @param token - The endpoint's token.
 * @returns Whether the request may be read.
 */
function hasToken(request: Request, token: string): boolean {
    const match = /^Bearer[ ]+(\S+)[ ]*$/i.exec(request.headers.get("authorization") ?? "");
    const given = match?.[1];
    if (given === undefined) return false;
    return timingSafeEqual(digest(given), digest(token));
}

/**
 * The check that runs before a request is read.
 *
 * @param request - The incoming request.
 * @param token - The endpoint's token.
 * @returns The refusal to send, or `undefined` when the request may proceed.
 */
export function guardLocalRequest(request: Request, token: string): Response | undefined {
    if (request.headers.has("origin")) {
        return new Response("Forbidden: a request from a web page is refused", { status: 403 });
    }
    const rejected = refuseForeignHost(request);
    if (rejected) return rejected;
    if (!hasToken(request, token)) {
        return new Response("Unauthorized: this endpoint requires its bearer token", {
            status: 401,
            headers: { "www-authenticate": 'Bearer realm="geoleaf-mcp"' },
        });
    }
    if (new URL(request.url).pathname !== MCP_PATH)
        return new Response("Not Found", { status: 404 });
    return undefined;
}

/**
 * The token the endpoint requires, and whether it was drawn here.
 *
 * @remarks Propagates the `LaunchError` of `checkHttpToken` for a token given or read from
 *   the environment that is too short, too uniform, repeats a short pattern, or is not printable
 *   ASCII.
 */
function resolveToken(options: LocalHttpOptions): { token: string; drawn: boolean } {
    const given = options.token ?? (options.env ?? process.env)[HTTP_TOKEN_ENV];
    if (given !== undefined && given !== "") return { token: checkHttpToken(given), drawn: false };
    return { token: randomBytes(TOKEN_BYTES).toString("base64url"), drawn: true };
}

/**
 * Starts the HTTP endpoint.
 *
 * @param factory - The server factory, called per request by the SDK's handler.
 * @param port - The port to listen on; 0 lets the system pick a free one.
 * @param options - The token, the environment it is read from, where the start is announced.
 * @returns The running endpoint. Every request must carry its token; a drawn token is announced
 *   once, with the header a client sends, and is never written again.
 * @remarks Rejects with the `LaunchError` of `checkHttpToken` when a token given or read
 *   from `GEOLEAF_MCP_TOKEN` is too short, too uniform, repeats a short pattern, or is not
 *   printable ASCII.
 */
export async function serveLocalHttp(
    factory: McpServerFactory,
    port: number,
    options: LocalHttpOptions = {}
): Promise<LocalHttpEndpoint> {
    const { token, drawn: wasDrawn } = resolveToken(options);
    const handler = createMcpHandler(factory);
    const { server, port: bound } = await listenOnLoopback(
        (request) => guardLocalRequest(request, token) ?? handler.fetch(request),
        port
    );
    const url = `http://${LOOPBACK}:${bound}${MCP_PATH}`;
    const tell = options.announce ?? ((line: string) => void process.stderr.write(line));
    tell(
        wasDrawn
            ? `geoleaf-mcp: ${url} requires a bearer token, drawn for this run (set ${HTTP_TOKEN_ENV} to fix one). Client configuration:\n` +
                  `  ${JSON.stringify({ type: "http", url, headers: { Authorization: `Bearer ${token}` } })}\n`
            : `geoleaf-mcp: ${url} requires the bearer token set in ${HTTP_TOKEN_ENV}.\n`
    );
    return {
        url,
        close: async () => {
            await handler.close();
            await closeServer(server);
        },
    };
}
