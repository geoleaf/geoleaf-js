/*!
 * @geoleaf/mcp — fetching an address a model wrote
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The only way the server reads the network. An address comes from a model, which read it from
 * another server or a web page: it may point at the user's own machine, at the local network, or
 * at a file of any size. So every request:
 *
 * - is `https:` only, without credentials in the address (the kit's `checkUrl`), on port 443 or
 *   {@link ALT_PORT} only — a redirection included — so that a model cannot knock on the other
 *   services of a public host;
 * - connects only to a public address: a literal IP is judged before anything (see
 *   `ip-ranges.ts`), and a name is resolved and refused AT CONNECTION when any of its addresses is
 *   internal — the check is the resolver the socket uses, so a name that resolves twice cannot swap
 *   a public address for an internal one between the check and the request;
 * - goes through its own agent, never through the proxy the environment names
 *   (`NODE_USE_ENV_PROXY`, `HTTPS_PROXY`): a proxy resolves the name itself, and the check above
 *   would never run;
 * - follows at most {@link MAX_REDIRECTS} redirections, each target checked again;
 * - stops reading at its byte ceiling, and gives up when the whole exchange, redirections
 *   included, outlasts its time limit — a server that sends one byte at a time does not hold it;
 * - goes out at most {@link HOST_BUDGET} times per {@link HOST_WINDOW_MS} to one host name (a final
 *   dot does not make another) and to one address, whether resolved or written as an IP literal
 *   (an IPv6 address counted by its /64), and {@link SITE_BUDGET} times to one site (its last two
 *   labels: a host's subdomains share it), so that a model cannot turn the server into a stream of
 *   requests against a third party; and at most {@link MAX_IN_FLIGHT} exchanges are on the wire at
 *   once, whatever the hosts;
 * - opens a connection of its own for every exchange and closes it after: a connection kept alive
 *   for the next request would skip the resolver, hence the per-address budget, and a server could
 *   keep any number of them open;
 * - names the server in its `User-Agent`, and sends no other header than the ones the tools set.
 *
 * A failure says as little as it needs to: a name that does not resolve to a public address, or
 * "could not be read" — a refused connection, a reset, a silence and a rejected certificate all
 * read alike, so the answers cannot be used to tell open ports from closed ones. A name that does
 * not exist and a name that resolves inside read alike too, so the answers cannot map the names of
 * the local network. Only an internal IP written in the address itself is named as such: the
 * model wrote it, the answer teaches it nothing.
 *
 * An address handed back in a refusal is masked (its key parameters) and carries no credentials,
 * even when a redirection chose it.
 *
 * Nothing is written to disk here and no header of the user's is sent.
 */

import { lookup as dnsLookup, type LookupAddress } from "node:dns";
import type { IncomingMessage } from "node:http";
import { Agent, request as httpsRequest } from "node:https";
import { isIP, type LookupFunction } from "node:net";

import { checkUrl } from "@geoleaf/profile-kit";

import { safeUrl } from "./sniff.js";

import { isInternalAddress } from "./ip-ranges.js";

export { isInternalAddress } from "./ip-ranges.js";

/** Redirections followed before giving up. */
export const MAX_REDIRECTS = 5;

/** Default time limit of one fetch, redirections included, in milliseconds. */
const DEFAULT_TIMEOUT_MS = 15_000;

/** Requests to one host name or one address allowed within {@link HOST_WINDOW_MS}. */
const HOST_BUDGET = 30;

/**
 * Requests to one site allowed within {@link HOST_WINDOW_MS}: wider than {@link HOST_BUDGET},
 * since a site guessed by its last two labels gathers unrelated services under a shared suffix
 * (every `*.gouv.fr`), yet bounded, so that a host's subdomains cannot multiply its budget.
 */
const SITE_BUDGET = 120;

/** Exchanges on the wire at once, all hosts together; the others wait their turn. */
const MAX_IN_FLIGHT = 4;

/** The one port allowed besides 443. */
const ALT_PORT = "8443";

/** The window of {@link HOST_BUDGET}, in milliseconds. */
const HOST_WINDOW_MS = 60_000;

/** The `User-Agent` when the caller names none. */
const DEFAULT_USER_AGENT = "geoleaf-mcp";

/** Resolver error codes that mean "this name does not exist": safe to say as such. */
const DNS_CODES = new Set(["ENOTFOUND", "EAI_AGAIN", "ENODATA", "EAI_NONAME", "EAI_FAIL"]);

/** The user and password of an address that does not parse, up to the last `@` of its authority. */
const CREDENTIALS = /^([a-z][a-z\d+.-]*:[/\\]{2})[^/?#\\]*@/i;

/**
 * An address as a refusal hands it back: masked, bounded, its credentials removed — as the URL
 * parser reads them, `https:user:pw@host` included, or up to the `@` of an address it refuses.
 *
 * @param url - The address, as the client or a profile gave it.
 * @returns The address to hand back, under a data key.
 */
export function shownAddress(url: string): string {
    try {
        const parsed = new URL(url);
        if (parsed.username === "" && parsed.password === "") return safeUrl(url);
        parsed.username = "";
        parsed.password = "";
        return safeUrl(parsed.href);
    } catch {
        return safeUrl(url.replace(CREDENTIALS, "$1"));
    }
}

/** A request the guard refuses or that failed, with its cause. */
export class FetchRefused extends Error {
    override readonly name = "FetchRefused";

    /**
     * @param code - `address`, `port`, `private-address` (an internal IP written in the address),
     *   `redirect`, `rate`, `dns` (a name that does not resolve, or resolves inside), `network`.
     * @param message - One sentence of the server's own: it names no address, since a
     *   redirection — a third party — can choose the address a refusal concerns.
     * @param address - The address or host name concerned, masked, bounded and without
     *   credentials: data, to be quoted.
     */
    constructor(
        readonly code: string,
        message: string,
        readonly address?: string
    ) {
        super(message);
    }
}

/** What one request asks for. */
export interface FetchRequest {
    readonly url: string;
    /** Extra request headers: `Range`, `Origin`. */
    readonly headers?: Readonly<Record<string, string>>;
    /** The most bytes of body read; the rest is dropped and `truncated` set. */
    readonly maxBytes: number;
}

/** What came back. */
export interface FetchReply {
    readonly status: number;
    /** Response headers, names in lower case. */
    readonly headers: Readonly<Record<string, string>>;
    readonly body: Uint8Array;
    /** True when the body went beyond `maxBytes` and was cut. */
    readonly truncated: boolean;
    /** The address that answered, after redirections. */
    readonly finalUrl: string;
}

/** Reads the network for the tools; injected so that tests serve fixtures. */
export type Fetcher = (request: FetchRequest) => Promise<FetchReply>;

/**
 * The address a refusal concerns, as a field to spread into a tool's answer beside the server's
 * sentence.
 *
 * @param err - The refusal.
 * @returns `{ address }`, or `undefined` when the refusal names no address.
 */
export function addressOf(err: FetchRefused): { address: string } | undefined {
    return err.address === undefined ? undefined : { address: err.address };
}

/**
 * The refusal of a name that does not resolve to a public address: the same whether it does not
 * exist or resolves inside, so that the answers cannot map the names of the local network.
 */
function unresolved(hostname: string): FetchRefused {
    return new FetchRefused(
        "dns",
        "the host name does not resolve to a public address",
        shownAddress(hostname)
    );
}

/**
 * A resolver that refuses internal addresses: the socket connects only to what it returns.
 *
 * @param resolve - The system resolver, replaceable in tests.
 * @param spend - Called with each address returned, before the socket connects: the per-address
 *   budget, which refuses by throwing.
 * @returns A `lookup` for `https.request`. A name with an internal address among its own is
 *   refused with the `dns` refusal of a name that does not resolve.
 */
export function publicOnlyLookup(
    resolve: typeof dnsLookup = dnsLookup,
    spend: (address: string) => void = () => undefined
): LookupFunction {
    return (hostname, options, callback) => {
        resolve(hostname, { ...options, all: true }, (err, addresses: LookupAddress[]) => {
            if (err) return callback(err, "", 0);
            const usable = addresses.filter((a) => !isInternalAddress(a.address));
            if (usable.length === 0 || usable.length !== addresses.length) {
                return callback(unresolved(hostname), "", 0);
            }
            try {
                for (const a of usable) spend(a.address);
            } catch (refusal) {
                return callback(refusal as Error, "", 0);
            }
            if (options.all) return callback(null, usable);
            const first = usable[0];
            return first ? callback(null, first.address, first.family) : callback(err, "", 0);
        });
    };
}

/**
 * Refuses an address before any connection: a scheme other than `https:`, credentials, a literal
 * internal IP. The tools that write an address into a profile check it here too.
 *
 * @param url - The address.
 * @returns It, parsed.
 * @throws {FetchRefused} `address` or `private-address`.
 */
export function checkPublicAddress(url: string): URL {
    const verdict = checkUrl(url, "https");
    if (!verdict.ok) throw new FetchRefused("address", "refused address", shownAddress(url));
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^\[|\]$/g, "");
    if (isIP(host) !== 0 && isInternalAddress(host)) {
        throw new FetchRefused("private-address", "the address is internal", shownAddress(url));
    }
    return parsed;
}

/**
 * One HTTPS exchange, without redirection: the network itself, replaceable in tests. `agent` is
 * the fetcher's own: the exchange must go through it, never through the global one.
 */
export type Exchange = (
    url: URL,
    req: FetchRequest,
    lookup: LookupFunction,
    signal: AbortSignal,
    agent: Agent
) => Promise<Omit<FetchReply, "finalUrl">>;

/** What a fetcher may be tuned with. */
interface FetcherOptions {
    /** The `User-Agent` sent: the server's name and version. */
    readonly userAgent?: string;
    /** The time limit of one fetch, redirections included, in milliseconds. */
    readonly timeoutMs?: number;
    /** The clock of the per-host budget, for the tests. */
    readonly now?: () => number;
}

/**
 * The site of a host name, as near as a list-free guess goes: its last two labels, so that
 * `a.example.org` and `b.example.org` share `example.org`. An IP literal is its own site.
 */
function siteOf(hostname: string): string {
    if (isIP(hostname.replace(/^\[|\]$/g, "")) !== 0) return hostname;
    return hostname.replace(/\.$/, "").split(".").slice(-2).join(".");
}

/** What a host name is counted as: without the final dot, which names the same host. */
function hostKey(hostname: string): string {
    return `host:${hostname.replace(/\.$/, "")}`;
}

/**
 * The keys one hop spends before it goes out: its host name and its site; and its address when
 * the URL writes an IP literal, since no resolver runs for it.
 */
function hopKeys(hostname: string): string[] {
    const keys = [hostKey(hostname), `site:${siteOf(hostname)}`];
    const literal = hostname.replace(/^\[|\]$/g, "");
    if (isIP(literal) !== 0) keys.push(addressKey(literal));
    return keys;
}

/** What an address is counted as: itself in IPv4, its /64 in IPv6, where one host holds many. */
function addressKey(address: string): string {
    if (isIP(address) !== 6) return `ip:${address}`;
    return `ip6:${new URL(`https://[${address}]/`).hostname.slice(1, -1).split(":").slice(0, 4).join(":")}`;
}

/**
 * Counts requests by key and refuses one past its limit — {@link SITE_BUDGET} for a site,
 * {@link HOST_BUDGET} for the rest: every key is checked before any is counted, so that a
 * refused request spends nothing.
 */
function budget(now: () => number): (keys: readonly string[], label: string) => void {
    const recent = new Map<string, number[]>();
    return (keys, label) => {
        const t = now();
        const kept = keys.map((key) =>
            (recent.get(key) ?? []).filter((at) => t - at < HOST_WINDOW_MS)
        );
        const over = kept.some(
            (times, i) =>
                times.length >= (keys[i]?.startsWith("site:") === true ? SITE_BUDGET : HOST_BUDGET)
        );
        if (over) {
            throw new FetchRefused(
                "rate",
                `more than ${HOST_BUDGET} requests to one host within a minute; wait before reading it again`,
                shownAddress(label)
            );
        }
        keys.forEach((key, i) => recent.set(key, [...(kept[i] ?? []), t]));
    };
}

/** At most `size` holders at once; the others wait in order, or give up when their signal fires. */
function slots(size: number): <T>(signal: AbortSignal, run: () => Promise<T>) => Promise<T> {
    let busy = 0;
    const waiting: (() => void)[] = [];
    const release = (): void => {
        const next = waiting.shift();
        if (next) next();
        else busy--;
    };
    const acquire = (signal: AbortSignal): Promise<void> => {
        if (busy < size) {
            busy++;
            return Promise.resolve();
        }
        return new Promise((resolve, reject) => {
            const turn = (): void => {
                signal.removeEventListener("abort", quit);
                resolve();
            };
            const quit = (): void => {
                const at = waiting.indexOf(turn);
                if (at !== -1) waiting.splice(at, 1);
                reject(signal.reason as Error);
            };
            waiting.push(turn);
            signal.addEventListener("abort", quit, { once: true });
        });
    };
    return async (signal, run) => {
        await acquire(signal);
        try {
            return await run();
        } finally {
            release();
        }
    };
}

/** Refuses a port other than 443 and {@link ALT_PORT}; an `https:` URL writes 443 as no port. */
function checkPort(url: URL): void {
    if (url.port !== "" && url.port !== ALT_PORT) {
        throw new FetchRefused(
            "port",
            `only ports 443 and ${ALT_PORT} are read`,
            shownAddress(url.href)
        );
    }
}

/** The target of a redirection, refused when it does not parse. */
function redirectTarget(location: string, from: string): string {
    try {
        return new URL(location, from).href;
    } catch {
        throw new FetchRefused(
            "redirect",
            "the address redirects to an unreadable address",
            shownAddress(from)
        );
    }
}

/**
 * The fetcher the server uses: `https:` to public addresses only, on port 443 or 8443, through
 * its own agent and a connection of its own per exchange, at most 30 requests a minute to one host
 * name or one address (resolved or written as an IP literal) and 120 to one site, and at most 4
 * exchanges at once.
 *
 * @param resolve - The resolver, replaceable in tests.
 * @param exchange - One request on the wire, replaceable in tests.
 * @param options - The `User-Agent`, the time limit, the clock.
 * @returns A {@link Fetcher}.
 */
export function guardedFetcher(
    resolve: typeof dnsLookup = dnsLookup,
    exchange: Exchange = once,
    options: FetcherOptions = {}
): Fetcher {
    const spend = budget(options.now ?? Date.now);
    const lookup = publicOnlyLookup(resolve, (address) =>
        spend([addressKey(address)], "one address")
    );
    // An agent of its own: the global one follows `NODE_USE_ENV_PROXY`, and a proxy resolves the
    // name where `lookup` never sees it. No connection is kept alive: a reused one skips `lookup`,
    // hence the per-address budget, and idle ones would pile up, one per host.
    const agent = new Agent({ keepAlive: false });
    const inTurn = slots(MAX_IN_FLIGHT);
    const userAgent = options.userAgent ?? DEFAULT_USER_AGENT;
    const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    return async (req) => {
        const signal = AbortSignal.timeout(timeoutMs);
        const sent = { ...req, headers: { ...req.headers, "user-agent": userAgent } };
        let url = req.url;
        for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
            const target = checkPublicAddress(url);
            checkPort(target);
            spend(hopKeys(target.hostname), target.hostname);
            const reply = await inTurn(signal, () =>
                exchange(target, sent, lookup, signal, agent)
            ).catch((err: unknown) => {
                throw refusalOf(err, target);
            });
            const location = reply.headers["location"];
            if (reply.status < 300 || reply.status >= 400 || location === undefined) {
                return { ...reply, finalUrl: url };
            }
            url = redirectTarget(location, url);
        }
        throw new FetchRefused("redirect", `more than ${MAX_REDIRECTS} redirections`);
    };
}

/**
 * The refusal a failed exchange becomes. Only a name that does not resolve is told apart — in the
 * very words of a name that resolves inside: every other failure reads the same, so that the
 * answers do not map the ports of a host.
 *
 * @param err - What the socket or the resolver raised.
 * @param url - The address, masked in the message.
 * @returns The refusal.
 */
export function refusalOf(err: unknown, url: URL): FetchRefused {
    if (err instanceof FetchRefused) return err;
    const code = (err as { code?: unknown } | null)?.code;
    if (typeof code === "string" && DNS_CODES.has(code)) return unresolved(url.hostname);
    return new FetchRefused(
        "network",
        "the address could not be read over HTTPS (refused, unreachable, too slow, or its certificate was not accepted)",
        shownAddress(url.href)
    );
}

/** The response headers, names in lower case, several values joined. */
function headersOf(res: IncomingMessage): Record<string, string> {
    // Built by `fromEntries`: a header named `__proto__` stays an own key.
    return Object.fromEntries(
        Object.entries(res.headers).flatMap(([name, value]) =>
            value === undefined ? [] : [[name, Array.isArray(value) ? value.join(", ") : value]]
        )
    );
}

/** One HTTPS exchange, body read up to its ceiling, cut when the signal fires. */
const once: Exchange = (url, req, lookup, signal, agent) => {
    return new Promise((resolve, reject) => {
        const fail = (err: unknown): void => reject(refusalOf(err, url));
        const options = { headers: { ...req.headers }, lookup, signal, agent };
        const out = httpsRequest(url, options, (res) => {
            const chunks: Buffer[] = [];
            let size = 0;
            let truncated = false;
            let done = false;
            const finish = (): void => {
                if (done) return;
                done = true;
                const body = new Uint8Array(Buffer.concat(chunks));
                resolve({ status: res.statusCode ?? 0, headers: headersOf(res), body, truncated });
            };
            res.on("data", (chunk: Buffer) => {
                if (truncated) return;
                const room = req.maxBytes - size;
                chunks.push(chunk.byteLength > room ? chunk.subarray(0, room) : chunk);
                size += Math.min(room, chunk.byteLength);
                if (chunk.byteLength > room) {
                    truncated = true;
                    res.destroy();
                    finish();
                }
            });
            res.on("end", finish);
            res.on("error", (err) => (done ? undefined : fail(err)));
        });
        out.on("error", fail);
        out.end();
    });
};
