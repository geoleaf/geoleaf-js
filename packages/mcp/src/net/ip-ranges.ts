/*!
 * @geoleaf/mcp — addresses a public data source cannot have
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Classifies an IP address as public or internal. An IPv6 address is read as its sixteen bytes,
 * never matched as text: the URL parser rewrites `[::ffff:127.0.0.1]` as `[::ffff:7f00:1]`, and
 * the forms that carry an IPv4 address inside an IPv6 one (mapped, compatible, translated, NAT64,
 * 6to4, Teredo) are judged by the IPv4 address they lead to.
 *
 * IPv6 is judged by what is allocated, not by what is known to be reserved: only the global
 * unicast block `2000::/3` holds public addresses, so anything outside it is internal — site-local
 * `fec0::/10`, the SRv6 block `5f00::/16`, and whatever the registries reserve next — save the
 * forms that carry an IPv4 address, judged by that address.
 */

import { isIP } from "node:net";

/** A range: its first bytes, and how many leading bits are fixed. */
type Range = readonly [prefix: readonly number[], bits: number];

/** IPv4 ranges a public data source cannot have (IANA special-purpose registry). */
const INTERNAL_V4: readonly Range[] = [
    [[0], 8], // "this network"
    [[10], 8], // private
    [[100, 64], 10], // carrier-grade NAT
    [[127], 8], // loopback
    [[169, 254], 16], // link-local, cloud metadata
    [[172, 16], 12], // private
    [[192, 0, 0], 24], // IETF protocol assignments
    [[192, 0, 2], 24], // documentation
    [[192, 88, 99], 24], // 6to4 relay anycast, deprecated
    [[192, 168], 16], // private
    [[198, 18], 15], // benchmarking
    [[198, 51, 100], 24], // documentation
    [[203, 0, 113], 24], // documentation
    [[224], 3], // multicast and reserved, up to 255.255.255.255
];

/** The only IPv6 block that holds public addresses: global unicast. */
const GLOBAL_V6: Range = [[0x20], 3];

/**
 * Ranges inside {@link GLOBAL_V6} that are internal or reserved; the forms that carry an IPv4
 * address are read apart.
 */
const INTERNAL_V6: readonly Range[] = [
    // IETF protocol assignments: Teredo, which hides its IPv4 address, benchmarking, ORCHID
    [[0x20, 0x01, 0x00, 0x00], 23],
    [[0x20, 0x01, 0x0d, 0xb8], 32], // documentation
    [[0x3f, 0xff, 0x00], 20], // documentation
];

/** Whether bytes fall in a range. */
function inRange(bytes: readonly number[], [prefix, bits]: Range): boolean {
    for (let i = 0; i * 8 < bits; i++) {
        const mask = bits - i * 8 >= 8 ? 0xff : (0xff << (8 - (bits - i * 8))) & 0xff;
        if (((bytes[i] ?? 0) & mask) !== ((prefix[i] ?? 0) & mask)) return false;
    }
    return true;
}

/** Whether a dotted IPv4 address is internal. */
function isInternalV4(address: string): boolean {
    const bytes = address.split(".").map(Number);
    return INTERNAL_V4.some((range) => inRange(bytes, range));
}

/** The sixteen bytes of an IPv6 address `isIP` accepted, a trailing dotted IPv4 included. */
function ipv6Bytes(address: string): number[] {
    const lower = address.toLowerCase().replace(/%.*$/, "");
    const words = (part: string): number[] => {
        if (part === "") return [];
        return part.split(":").flatMap((group) => {
            if (!group.includes(".")) return [Number.parseInt(group, 16)];
            const [a = 0, b = 0, c = 0, d = 0] = group.split(".").map(Number);
            return [(a << 8) | b, (c << 8) | d];
        });
    };
    const [head = "", tail] = lower.split("::");
    const left = words(head);
    const right = tail === undefined ? [] : words(tail);
    const middle = new Array<number>(8 - left.length - right.length).fill(0);
    return [...left, ...middle, ...right].flatMap((w) => [w >> 8, w & 0xff]);
}

/** Dotted decimal of four bytes. */
const dotted = (bytes: readonly number[]): string => bytes.join(".");

/** Whether the first `count` bytes are zero. */
const zeros = (bytes: readonly number[], count: number): boolean =>
    bytes.slice(0, count).every((x) => x === 0);

/** The IPv4 address an IPv6 address carries and leads to, or `null` when it carries none. */
function embeddedV4(b: readonly number[]): string | null {
    // ::ffff:a.b.c.d (mapped) and ::a.b.c.d (compatible)
    if (zeros(b, 10) && ((b[10] === 0xff && b[11] === 0xff) || (b[10] === 0 && b[11] === 0))) {
        return dotted(b.slice(12));
    }
    // ::ffff:0:a.b.c.d (translated)
    if (zeros(b, 8) && b[8] === 0xff && b[9] === 0xff && b[10] === 0 && b[11] === 0) {
        return dotted(b.slice(12));
    }
    // 64:ff9b::/96 (NAT64)
    if (b[0] === 0 && b[1] === 0x64 && b[2] === 0xff && b[3] === 0x9b && zeros(b.slice(4), 8)) {
        return dotted(b.slice(12));
    }
    // 2002::/16 (6to4): the IPv4 address follows the prefix
    if (b[0] === 0x20 && b[1] === 0x02) return dotted(b.slice(2, 6));
    return null;
}

/**
 * Whether an IP address is one a public data source cannot have.
 *
 * @param address - An IPv4 or IPv6 address, as the resolver or the URL parser writes it.
 * @returns `true` for an internal, reserved or unspecified address; for an IPv6 address outside
 *   global unicast `2000::/3`, or in one of its reserved ranges; for an IPv6 address that carries
 *   an internal IPv4 one, in any notation; and for anything that is not an address.
 */
export function isInternalAddress(address: string): boolean {
    const family = isIP(address);
    if (family === 4) return isInternalV4(address);
    if (family !== 6) return true;
    const bytes = ipv6Bytes(address);
    // The forms that carry an IPv4 address lead to it: judged by it, wherever they sit.
    const v4 = embeddedV4(bytes);
    if (v4 !== null) return isInternalV4(v4);
    if (!inRange(bytes, GLOBAL_V6)) return true;
    return INTERNAL_V6.some((range) => inRange(bytes, range));
}

/**
 * Host names that never reach the same machine from a visitor's browser: the names reserved for
 * the machine and the local network, the one reserved for tests (`.test`), and the suffixes home
 * and office routers hand out.
 */
const LOCAL_HOST =
    /(^|\.)(localhost|local|localdomain|internal|intranet|lan|home|corp|private|test|home\.arpa|fritz\.box)$/i;

/**
 * Domains whose every name leads where the name says — an address in dots, dashes or hexadecimal,
 * IPv6 included — or to the machine itself: a developer's shortcut, never a source's host.
 */
const SELF_NAMING_HOST = /(^|\.)(nip\.io|sslip\.io|localtest\.me)$/i;

/**
 * Whether a name spells an internal IPv4 address in its labels, with dots or dashes: a wildcard
 * DNS service other than those of {@link SELF_NAMING_HOST} resolves such a name to that address.
 */
function spellsInternalV4(host: string): boolean {
    for (const match of host.matchAll(
        /(?<![0-9])(\d{1,3})[.-](\d{1,3})[.-](\d{1,3})[.-](\d{1,3})(?![0-9])/g
    )) {
        const address = match.slice(1, 5).map(Number);
        if (address.every((n) => n <= 255) && isInternalV4(address.join("."))) return true;
    }
    return false;
}

/**
 * Whether a published map may name this address: `https:` or `wss:`, and a host every visitor
 * reaches — not `localhost` (whatever dots end it), a local name, a name without a domain, an
 * internal IP, a name that spells one in its labels, nor any name of the services that turn a name
 * into the address it spells (`nip.io`, `sslip.io`), which would each read the visitor's own
 * machine or network. A tile template may start its host with `{s}.`; any other placeholder in the host is refused, since the map fills
 * it with a number (`127.0.0.{z}`).
 *
 * @param address - An address a profile names.
 * @returns `true` for a public `https:` or `wss:` host; `false` otherwise, and for an address that
 *   does not parse.
 */
export function publishable(address: string): boolean {
    if (!/^(https|wss):/i.test(address)) return false;
    let parsed: string;
    try {
        parsed = new URL(address).hostname;
    } catch {
        return false;
    }
    // `localhost.` is `localhost` to a resolver, whatever dots end it. `{s}` as the first label is
    // the one placeholder filled from a list the profile declares; any other one in the host
    // becomes what the map puts there — `127.0.0.{z}` is `127.0.0.1` at zoom 1.
    const host = parsed
        .replace(/^\[|\]$/g, "")
        .replace(/\.+$/, "")
        .replace(/^\{s\}\./, "");
    if (/[{}]/.test(host) || LOCAL_HOST.test(host) || SELF_NAMING_HOST.test(host)) return false;
    if (isIP(host) !== 0) return !isInternalAddress(host);
    // A name without a domain is resolved on the visitor's own network.
    return host.includes(".") && !spellsInternalV4(host);
}
