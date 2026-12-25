import { connect, type Socket } from "node:net";

import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { LaunchError, parseLaunchArgs } from "../launch-args.js";
import { createServerFactory } from "../server.js";
import { ALL_TOOLS } from "../tools/registry.js";
import { type LocalHttpEndpoint, guardLocalRequest, serveLocalHttp } from "../local-http.js";
import { closeServer, listenOnLoopback } from "../net/loopback.js";
import { contextOn } from "./helpers.js";

/** A token as a client configuration would hold it. */
// Built rather than written: a literal token in a test reads as a leaked secret to the scanner.
const TOKEN = Array.from(
    { length: 40 },
    (_, i) => "abcdefghijklmnopqrstuvwxyz0123456789"[i % 36]
).join("");
const BEARER = { authorization: `Bearer ${TOKEN}` };

const factory = () =>
    createServerFactory({ name: "t", version: "0" }, ALL_TOOLS, contextOn("/"), "/nonexistent");

const INIT = JSON.stringify({
    jsonrpc: "2.0",
    id: 1,
    method: "initialize",
    params: {
        protocolVersion: "2025-11-25",
        capabilities: {},
        clientInfo: { name: "t", version: "0" },
    },
});

function post(url: string, headers: Record<string, string> = {}): Promise<Response> {
    return fetch(url, {
        method: "POST",
        headers: {
            "content-type": "application/json",
            accept: "application/json, text/event-stream",
            ...headers,
        },
        body: INIT,
    });
}

describe("guardLocalRequest", () => {
    const guard = (url: string, headers: Record<string, string>) =>
        guardLocalRequest(new Request(url, { headers }), TOKEN)?.status;

    it("refuses a request from a web page, a rebound host and another path", () => {
        expect(guard("http://127.0.0.1/mcp", { origin: "https://evil.test", ...BEARER })).toBe(403);
        expect(guard("http://127.0.0.1/mcp", { host: "evil.test", ...BEARER })).toBe(403);
        expect(guard("http://127.0.0.1/other", { host: "127.0.0.1", ...BEARER })).toBe(404);
        // `localhost` may lead to `::1`, where another program would receive the token.
        expect(guard("http://127.0.0.1/mcp", { host: "localhost:9", ...BEARER })).toBe(403);
        expect(guard("http://127.0.0.1/mcp", { host: "127.0.0.1:9", ...BEARER })).toBeUndefined();
    });

    it("refuses a request without the token, or with another one", () => {
        for (const headers of [
            {},
            { authorization: TOKEN },
            { authorization: `Basic ${TOKEN}` },
            { authorization: `Bearer ${TOKEN}x` },
            { authorization: `Bearer ${TOKEN.slice(0, -1)}` },
            { authorization: "Bearer " },
            { cookie: `token=${TOKEN}` },
        ]) {
            expect(guard("http://127.0.0.1/mcp", { host: "127.0.0.1", ...headers })).toBe(401);
        }
    });
});

/** A folder the server accepts as its root: this package's own, which exists on every machine. */
const fit = process.cwd();

describe("the token of the HTTP endpoint", () => {
    it("is drawn at start and announced once, with the client's header", async () => {
        const lines: string[] = [];
        const endpoint = await serveLocalHttp(factory(), 0, {
            env: {},
            announce: (line) => lines.push(line),
        });
        try {
            expect(lines).toHaveLength(1);
            const token = /Bearer ([\w-]+)/.exec(lines[0] ?? "")?.[1] ?? "";
            expect(token).toMatch(/^[\w-]{43}$/);
            expect(lines[0]).toContain(endpoint.url);
            const init = (headers: Record<string, string>) => ({
                method: "POST",
                headers: {
                    "content-type": "application/json",
                    accept: "application/json, text/event-stream",
                    ...headers,
                },
                body: INIT,
            });
            expect((await fetch(endpoint.url, init({}))).status).toBe(401);
            expect(
                (await fetch(endpoint.url, init({ authorization: `Bearer ${token}` }))).status
            ).toBe(200);
        } finally {
            await endpoint.close();
        }
        // Another start draws another token.
        const again: string[] = [];
        const second = await serveLocalHttp(factory(), 0, {
            env: {},
            announce: (l) => again.push(l),
        });
        await second.close();
        const tokenOf = (line: string | undefined) => /Bearer ([\w-]+)/.exec(line ?? "")?.[1];
        expect(tokenOf(again[0])).toMatch(/^[\w-]{43}$/);
        expect(tokenOf(again[0])).not.toBe(tokenOf(lines[0]));
    });

    it("is read from GEOLEAF_MCP_TOKEN, never written out, and refused too short", async () => {
        const lines: string[] = [];
        const endpoint = await serveLocalHttp(factory(), 0, {
            env: { GEOLEAF_MCP_TOKEN: TOKEN },
            announce: (line) => lines.push(line),
        });
        await endpoint.close();
        expect(lines.join("")).toContain("GEOLEAF_MCP_TOKEN");
        expect(lines.join("")).not.toContain(TOKEN);
        const short = "short-token";
        await expect(
            serveLocalHttp(factory(), 0, { env: { GEOLEAF_MCP_TOKEN: short }, announce: () => {} })
        ).rejects.toBeInstanceOf(LaunchError);
        await expect(
            serveLocalHttp(factory(), 0, {
                env: { GEOLEAF_MCP_TOKEN: `${TOKEN} with space` },
                announce: () => {},
            })
        ).rejects.toThrow(/printable ASCII/);
        // Long enough, but one letter repeated: not a secret.
        expect(() =>
            parseLaunchArgs(["--root", fit, "--http"], { GEOLEAF_MCP_TOKEN: "ab".repeat(20) })
        ).toThrow(/too few characters/);
        // The launch refuses it before anything starts, without quoting it.
        expect(() =>
            parseLaunchArgs(["--root", fit, "--http"], { GEOLEAF_MCP_TOKEN: short })
        ).toThrow(/too short/);
        try {
            parseLaunchArgs(["--root", fit, "--http"], { GEOLEAF_MCP_TOKEN: short });
        } catch (err) {
            expect(String(err)).not.toContain(short);
        }
        // Under stdio, the variable is not the server's business.
        expect(parseLaunchArgs(["--root", fit], { GEOLEAF_MCP_TOKEN: short }).transport).toEqual({
            kind: "stdio",
        });
    });
});

describe("serveLocalHttp", () => {
    let endpoint: LocalHttpEndpoint;
    beforeEach(async () => {
        endpoint = await serveLocalHttp(factory(), 0, { token: TOKEN, announce: () => {} });
    });
    afterEach(() => endpoint.close());

    it("refuses a call from another local process that has not the token", async () => {
        expect((await post(endpoint.url)).status).toBe(401);
        expect(
            (
                await post(endpoint.url, {
                    authorization: "Bearer guessed-0123456789-abcdefghij-xyz",
                })
            ).status
        ).toBe(401);
        expect((await post(endpoint.url, BEARER)).status).toBe(200);
        // Without the token, a raw client reaches no tool either.
        const client = new Client({ name: "intruder", version: "0" });
        await expect(
            client.connect(new StreamableHTTPClientTransport(new URL(endpoint.url)))
        ).rejects.toThrow();
    });

    it("listens on the loopback only, on the port the system chose", () => {
        expect(endpoint.url).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/mcp$/);
    });

    it("refuses before reading: an Origin header, a forged Host", async () => {
        expect((await post(endpoint.url, { origin: "https://evil.test", ...BEARER })).status).toBe(
            403
        );
        // fetch() will not let a page forge Host; a raw client can, and is refused.
        const { request } = await import("node:http");
        const status = await new Promise<number>((resolve, reject) => {
            const u = new URL(endpoint.url);
            const req = request(
                {
                    host: u.hostname,
                    port: u.port,
                    path: u.pathname,
                    method: "POST",
                    headers: {
                        host: "rebound.test",
                        "content-type": "application/json",
                        ...BEARER,
                    },
                },
                (res) => resolve(res.statusCode ?? 0)
            );
            req.on("error", reject);
            req.end(INIT);
        });
        expect(status).toBe(403);
    });

    /** Opens a raw connection to the endpoint; resolves with how long it stayed open. */
    function held(write: (socket: Socket, port: number) => void, giveUpMs: number) {
        const { port } = new URL(endpoint.url);
        const started = Date.now();
        return new Promise<number>((resolve) => {
            const socket = connect(Number(port), "127.0.0.1");
            const giveUp = setTimeout(() => socket.destroy(), giveUpMs);
            socket.on("error", () => undefined);
            socket.on("close", () => {
                clearTimeout(giveUp);
                resolve(Date.now() - started);
            });
            write(socket, Number(port));
        });
    }

    it("cuts a client without the token that trickles its headers", async () => {
        const ms = await held((socket, port) => {
            socket.write(`GET /mcp HTTP/1.1\r\nHost: 127.0.0.1:${port}\r\n`);
            const drip = setInterval(() => socket.write("x-drip: 1\r\n"), 500);
            socket.on("close", () => clearInterval(drip));
        }, 12_000);
        expect(ms).toBeLessThan(8_000);
    }, 15_000);

    it("cuts a client without the token that trickles a body it was refused", async () => {
        const ms = await held((socket, port) => {
            socket.write(
                `POST /mcp HTTP/1.1\r\nHost: 127.0.0.1:${port}\r\ncontent-type: application/json\r\ncontent-length: 100000000\r\n\r\n`
            );
            const drip = setInterval(() => socket.write("a".repeat(64)), 200);
            socket.on("close", () => clearInterval(drip));
        }, 20_000);
        expect(ms).toBeLessThan(14_000);
    }, 25_000);

    it("holds a bounded number of connections, and serves again once they go", async () => {
        const { port } = new URL(endpoint.url);
        const sockets = Array.from({ length: 64 }, () => {
            const socket = connect(Number(port), "127.0.0.1");
            socket.on("error", () => undefined);
            return socket;
        });
        const dropped = sockets.map(
            (socket) =>
                new Promise<boolean>((resolve) => {
                    socket.on("close", () => resolve(true));
                    setTimeout(() => resolve(false), 1_000);
                })
        );
        const count = (await Promise.all(dropped)).filter(Boolean).length;
        for (const socket of sockets) socket.destroy();
        // Each connection past the ceiling is closed at once, before a byte is read.
        expect(count).toBeGreaterThanOrEqual(16);
        expect(count).toBeLessThan(64);
        await new Promise((r) => setTimeout(r, 100));
        expect((await post(endpoint.url, BEARER)).status).toBe(200);
    });

    for (const [mode, revision] of [
        ["legacy", "2025-11-25"],
        [{ pin: "2026-07-28" }, "2026-07-28"],
    ] as const) {
        it(`serves an MCP client at ${revision}`, async () => {
            const client = new Client(
                { name: "test", version: "0" },
                { versionNegotiation: { mode } }
            );
            await client.connect(
                new StreamableHTTPClientTransport(new URL(endpoint.url), {
                    requestInit: { headers: BEARER },
                })
            );
            expect(client.getNegotiatedProtocolVersion()).toBe(revision);
            const { tools } = await client.listTools();
            expect(tools.map((t) => t.name)).toContain("validate_profile");
            await client.close();
        });
    }
});

describe("the limits both local servers share", () => {
    it("never cut an answer that takes longer than the request timeout, silent meanwhile", async () => {
        // A tool may run for long, and its stream stay silent meanwhile: the request ended where
        // its body did, and no idle timeout is set unless a server asks for one.
        const { server, port } = await listenOnLoopback(async (request) => {
            await new Promise((r) => setTimeout(r, 11_500));
            return new Response(new URL(request.url).pathname);
        }, 0);
        try {
            const res = await fetch(`http://127.0.0.1:${port}/slow`);
            expect(res.status).toBe(200);
            expect(await res.text()).toBe("/slow");
        } finally {
            await closeServer(server);
        }
    }, 20_000);
});
