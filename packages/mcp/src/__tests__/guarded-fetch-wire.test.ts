import type { LookupAddress, lookup as dnsLookup } from "node:dns";
import { createServer, type Server } from "node:http";
import { type Agent, request as httpsRequest } from "node:https";
import { type AddressInfo, type LookupFunction, type Socket, connect } from "node:net";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { type Exchange, type FetchRefused, guardedFetcher } from "../net/guarded-fetch.js";

/**
 * The fetcher's own agent on a real wire: its pooling decides whether a request opens a
 * connection, hence whether the guard's `lookup` — and the per-address budget it spends — runs.
 * The agent is kept, its pool and its keep-alive rules with it; only the connection it opens is
 * plain TCP to a local server, the resolved public address swapped for the loopback once the guard
 * has judged it. Nothing leaves the machine.
 */

/** A public address no test ever reaches: the connection goes to the loopback. */
const PUBLIC = "93.184.216.34";

let server: Server;
let port = 0;

beforeAll(async () => {
    server = createServer((_req, res) => res.end("ok"));
    // A server that never closes an idle connection itself: only the client can.
    server.keepAliveTimeout = 0;
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    port = (server.address() as AddressInfo).port;
});

afterAll(
    () =>
        new Promise<void>((resolve) => {
            server.closeAllConnections();
            server.close(() => resolve());
        })
);

/** A resolver answering from a table, as `dns.lookup` with `all: true` does. */
function resolver(table: Record<string, string>): typeof dnsLookup {
    const fake = (
        host: string,
        _opts: unknown,
        cb: (err: Error | null, addresses: LookupAddress[]) => void
    ): void => {
        const found = table[host];
        if (found === undefined) return cb(new Error(`ENOTFOUND ${host}`), []);
        cb(null, [{ address: found, family: 4 }]);
    };
    return fake as unknown as typeof dnsLookup;
}

/** The guard's lookup, its verdict kept, its address swapped for the loopback. */
function toLoopback(guard: LookupFunction): LookupFunction {
    return (hostname, options, callback) =>
        guard(hostname, options, (err, address) => {
            if (err) return callback(err, "", 0);
            if (Array.isArray(address))
                return callback(null, [{ address: "127.0.0.1", family: 4 }]);
            return callback(null, "127.0.0.1", 4);
        });
}

const wired = new WeakSet<Agent>();

/** Makes the agent open plain TCP connections to the local server, through the guard's lookup. */
function wire(agent: Agent): void {
    if (wired.has(agent)) return;
    wired.add(agent);
    const plain = agent as unknown as {
        createConnection: (options: { host?: string; lookup?: LookupFunction }) => Socket;
    };
    plain.createConnection = (options) => {
        const lookup = options.lookup;
        if (lookup === undefined) throw new Error("the exchange gave no lookup");
        return connect({ host: options.host ?? "", port, lookup: toLoopback(lookup) });
    };
}

/** One exchange as the server's own makes it: its agent, its lookup, its signal. */
const exchange: Exchange = (url, req, lookup, signal, agent) => {
    wire(agent);
    return new Promise((resolve, reject) => {
        const out = httpsRequest(
            url,
            { headers: { ...req.headers }, lookup, signal, agent },
            (res) => {
                res.resume();
                res.on("end", () =>
                    resolve({
                        status: res.statusCode ?? 0,
                        headers: {},
                        body: new Uint8Array(),
                        truncated: false,
                    })
                );
            }
        );
        out.on("error", reject);
        out.end();
    });
};

function openConnections(): Promise<number> {
    return new Promise((resolve, reject) =>
        server.getConnections((err, count) => (err ? reject(err) : resolve(count)))
    );
}

describe("guardedFetcher on the wire", () => {
    it("spends the address budget on every request, even to a name already connected", async () => {
        // Five names, one address: 24 requests each stay under every host's budget, so only the
        // address budget can stop them; a connection kept alive skipped it, and 120 went out.
        const names = Array.from({ length: 5 }, (_, i) => `a${i}.evil.test`);
        const fetch = guardedFetcher(
            resolver(Object.fromEntries(names.map((n) => [n, PUBLIC]))),
            exchange,
            { now: () => 0 }
        );
        const outcome = { read: 0, rate: 0, other: 0 };
        for (const name of names) {
            for (let k = 0; k < 24; k++) {
                await fetch({ url: `https://${name}/x${k}`, maxBytes: 10 }).then(
                    () => outcome.read++,
                    (err: unknown) =>
                        (err as FetchRefused).code === "rate" ? outcome.rate++ : outcome.other++
                );
            }
        }
        expect(outcome).toEqual({ read: 30, rate: 90, other: 0 });
    });

    it("leaves no connection open once its exchanges are over, whatever the server keeps", async () => {
        // A server that never times out its idle connections: kept alive, one stayed per host.
        const hosts = Array.from({ length: 20 }, (_, i) => `h.site${i}.test`);
        const fetch = guardedFetcher(
            resolver(Object.fromEntries(hosts.map((h, i) => [h, `93.184.217.${i + 1}`]))),
            exchange,
            { now: () => 0 }
        );
        for (const host of hosts) {
            await expect(fetch({ url: `https://${host}/`, maxBytes: 10 })).resolves.toMatchObject({
                status: 200,
            });
        }
        let open = await openConnections();
        for (let wait = 0; open > 0 && wait < 20; wait++) {
            await new Promise((r) => setTimeout(r, 50));
            open = await openConnections();
        }
        expect(open).toBe(0);
    });
});
