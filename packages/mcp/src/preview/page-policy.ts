/*!
 * @geoleaf/mcp — the policy of the preview page
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The content security policy the preview answers with. It names hosts, never a scheme alone: the
 * page and its workers reach the preview itself, the hosts the profile shown declares, the hosts
 * its style documents name, and the hosts of the map's own basemaps — nothing else. The hosts of the
 * photos its cards show are reached for images only. A source that
 * redirects to another host, a profile that names the machine or the local network: the browser
 * refuses the request, in the page and in a worker alike.
 *
 * A worker loaded by address takes the policy of its own answer, not the page's: the policy is
 * therefore set on every answer of the server, scripts first.
 */

import { publishable } from "../net/ip-ranges.js";

/** The hosts of the basemaps the core shows while a profile declares none. */
const BUILT_IN_HOSTS: readonly string[] = [
    "https://tile.openstreetmap.org",
    "https://*.tile.openstreetmap.org",
    "https://*.tile.opentopomap.org",
    "https://server.arcgisonline.com",
];

/** The most hosts a policy names: a profile declares a handful. */
const MAX_HOSTS = 64;

/** A host name a policy may carry as written: letters, digits, dots and dashes. */
const HOST_NAME = /^[a-z0-9.-]{1,253}$/;
/** A host name starts and ends on a letter or a digit. */
const HOST_EDGE = /^[a-z0-9]/;
const namesHost = (host: string): boolean =>
    HOST_NAME.test(host) && HOST_EDGE.test(host) && HOST_EDGE.test(host.slice(-1));

/**
 * The policy source of an address: its scheme, host and port — `*.` for a tile template that
 * starts its host with `{s}.`.
 *
 * @param address - An address a profile or a style document names; `pmtiles://https://…` is read
 *   as the address it wraps.
 * @returns The source, or `null` for an address a published map may not name (see
 *   `publishable`), or whose host a policy cannot carry.
 * @example
 * hostSource("https://{s}.tile.example.org/{z}/{x}/{y}.png"); // "https://*.tile.example.org"
 */
function hostSource(address: string): string | null {
    const text = address.trim().replace(/^pmtiles:\/\//i, "");
    if (!publishable(text)) return null;
    let url: URL;
    try {
        url = new URL(text);
    } catch {
        return null;
    }
    // Credentials are refused where an address is written; they never name a host here.
    if (url.username !== "" || url.password !== "") return null;
    const isWild = /^(?:\{s\}|%7Bs%7D)\./i.test(url.hostname);
    const host = url.hostname.replace(/^(?:\{s\}|%7Bs%7D)\./i, "").toLowerCase();
    if (!namesHost(host)) return null;
    const port = url.port === "" ? "" : `:${url.port}`;
    return `${url.protocol}//${isWild ? "*." : ""}${host}${port}`;
}

/** Every string of a JSON value, keys aside, without recursion past a depth no profile has. */
function* strings(value: unknown, depth = 0): Generator<string> {
    if (typeof value === "string") yield value;
    else if (depth > 64) return;
    else if (Array.isArray(value)) for (const v of value) yield* strings(v, depth + 1);
    else if (value !== null && typeof value === "object")
        for (const v of Object.values(value)) yield* strings(v, depth + 1);
}

/**
 * The policy sources of every address written in some documents.
 *
 * @param documents - JSON documents: a profile, its bundle, a style.
 * @returns The sources, without repeats, at most {@link MAX_HOSTS}.
 */
export function declaredHosts(...documents: readonly unknown[]): string[] {
    const out = new Set<string>();
    for (const document of documents) {
        for (const text of strings(document)) {
            if (out.size >= MAX_HOSTS) return [...out];
            if (!/^(?:pmtiles:\/\/)?(?:https|wss):\/\//i.test(text.trim())) continue;
            const source = hostSource(text);
            if (source !== null) out.add(source);
        }
    }
    return [...out];
}

/** The directives a page's policy holds, whoever carries it: a header or the page itself. */
function directives(hosts: readonly string[], photoHosts: readonly string[]): string[] {
    const names = [...new Set([...BUILT_IN_HOSTS, ...hosts])].slice(0, MAX_HOSTS);
    const reached = names.join(" ");
    const shown = [...new Set([...names, ...photoHosts.slice(0, MAX_HOSTS)])].join(" ");
    return [
        "default-src 'self'",
        "script-src 'self'",
        "style-src 'self'",
        `img-src 'self' data: blob: ${shown}`,
        `connect-src 'self' ${reached}`,
        "font-src 'self' data:",
        "worker-src 'self' blob:",
        "child-src blob:",
        "object-src 'none'",
        "base-uri 'none'",
        "form-action 'none'",
    ];
}

/** What a policy written in the page cannot say: a browser reads it from a header only. */
const FRAME_POLICY = "frame-ancestors 'none'";

/**
 * The policy of the page, its scripts and its workers.
 *
 * @param hosts - The policy sources the profile shown may reach, as {@link declaredHosts} and
 *   {@link hostSource} write them.
 * @param photoHosts - The hosts of the photos its cards show: images are drawn from them, and
 *   nothing else is read there.
 * @returns The header's value: the preview's own origin, those hosts and the map's own basemaps.
 */
export function pagePolicy(hosts: readonly string[], photoHosts: readonly string[] = []): string {
    return [...directives(hosts, photoHosts), FRAME_POLICY].join("; ");
}

/**
 * The same policy, for a page that carries it in a `<meta>` element — an exported site, which no
 * server of ours answers for. {@link FRAME_POLICY} is left out: a browser ignores it there, and
 * the site's server contract asks the host for it.
 *
 * @param hosts - The policy sources the profile may reach.
 * @param photoHosts - The hosts of the photos its cards show, for images only.
 * @returns The element's `content`: the page's own origin, those hosts and the map's own basemaps.
 */
export function metaPolicy(hosts: readonly string[], photoHosts: readonly string[] = []): string {
    return directives(hosts, photoHosts).join("; ");
}

/** The policy of an answer that is no page, script nor style: it loads and runs nothing. */
export const ANSWER_POLICY = "default-src 'none'; frame-ancestors 'none'";
