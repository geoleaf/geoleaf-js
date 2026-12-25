/*!
 * @geoleaf/mcp — what a fetch asks, answers and refuses
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The contract between the tools and the fetcher: the request, the reply with the redirections
 * it went through, and the refusal, whose address is masked since a redirection — a third party —
 * may have chosen it. The fetcher itself is `guarded-fetch.ts`, which re-exports all of this.
 */

import { safeUrl } from "./sniff.js";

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
    /**
     * A whole dataset is read, not a probe: the fetch is given four times the usual time limit.
     * A statistical office that builds an export on demand, or tens of megabytes of features,
     * outlast the limit that suits a header or a first kilobyte.
     */
    readonly whole?: boolean;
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
    /** The redirections followed, in order; absent or empty when none. */
    readonly hops?: readonly Hop[];
}

/** One redirection: the address that redirected, masked; its status; its CORS header. */
export interface Hop {
    readonly address: string;
    readonly status: number;
    readonly allowOrigin: string | null;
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
