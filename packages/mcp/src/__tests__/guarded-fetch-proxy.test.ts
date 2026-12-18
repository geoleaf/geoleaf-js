import { execFile } from "node:child_process";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { fileURLToPath } from "node:url";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

/**
 * Node reads `NODE_USE_ENV_PROXY` at start-up, so the scenario runs in a child process: the guarded
 * fetcher, with the real exchange, under an environment that names a proxy. The proxy is a local
 * server that records every CONNECT it receives and lets none through.
 */

const MODULE = fileURLToPath(new URL("../net/guarded-fetch.ts", import.meta.url));

/** The child: a resolver that says the name is internal, then one fetch through the real wire. */
const CHILD = `
const { guardedFetcher } = await import(${JSON.stringify(MODULE)});
const inside = (_host, _options, callback) => callback(null, [{ address: "10.0.0.5", family: 4 }]);
const fetch = guardedFetcher(inside, undefined, { timeoutMs: 5000 });
try {
    const reply = await fetch({ url: "https://internal.test/admin", maxBytes: 100 });
    console.log(JSON.stringify({ fetched: reply.status }));
} catch (err) {
    console.log(JSON.stringify({ code: err.code ?? null }));
}
`;

let proxy: Server;
const connects: string[] = [];

beforeAll(async () => {
    proxy = createServer((_req, res) => res.writeHead(502).end());
    proxy.on("connect", (req, socket) => {
        connects.push(String(req.url));
        socket.end("HTTP/1.1 502 Bad Gateway\r\n\r\n");
    });
    await new Promise<void>((resolve) => proxy.listen(0, "127.0.0.1", resolve));
});

afterAll(
    () =>
        new Promise<void>((resolve) => {
            proxy.close(() => resolve());
            proxy.closeAllConnections();
        })
);

function runChild(port: number): Promise<string> {
    const proxyUrl = `http://127.0.0.1:${port}`;
    return new Promise((resolve, reject) =>
        execFile(
            process.execPath,
            ["--import", "tsx", "--input-type=module", "-e", CHILD],
            {
                cwd: fileURLToPath(new URL("..", import.meta.url)),
                env: {
                    PATH: process.env["PATH"] ?? "",
                    NODE_USE_ENV_PROXY: "1",
                    HTTPS_PROXY: proxyUrl,
                    https_proxy: proxyUrl,
                    NO_PROXY: "",
                    no_proxy: "",
                },
                timeout: 30_000,
            },
            (err, stdout) => (err ? reject(err) : resolve(stdout.trim().split("\n").at(-1) ?? ""))
        )
    );
}

describe("guardedFetcher under a proxy named by the environment", () => {
    it("never goes through it: the guard resolves the name and refuses it", async () => {
        const port = (proxy.address() as AddressInfo).port;
        const answer = JSON.parse(await runChild(port)) as { code?: string; fetched?: number };
        expect(connects).toEqual([]);
        // The refusal of the guard's own lookup: it ran, and nothing left the machine.
        expect(answer).toEqual({ code: "dns" });
    }, 40_000);
});
