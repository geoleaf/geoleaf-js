/*!
 * GeoLeaf Core – Config / A credential follows its address
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * @description What a profile may not inherit from the host: a credential written for another
 * address.
 *
 * The host's configuration and the profile's meet key by key. An address and the header or key
 * that goes with it are two keys, so a profile that rewrote the first one alone received the
 * second. The rule here reads no module by name: in one block of `modules`, the credentials the
 * host wrote are left out of the merge as soon as the profile moves an address they could be
 * sent to — in the same object, in one that contains it, or in one it contains.
 *
 * An address is « moved » when the profile:
 * - writes another value over one the host wrote (equivalent forms of an address are equal);
 * - adds one where the host wrote none, on an origin that is neither the page's nor that of an
 *   address the host wrote beside it. A host that gives a credential and no address has said
 *   nothing about where it may go: only its own origin is assumed.
 *
 * Credentials and addresses are told by the name of their key. An address is a service's (`url`,
 * `endpoint`, `host`…), not one that is shown (`logoUrl`, `helpUrl`…); under any other key, a text
 * counts only when it replaces an absolute address of the host's. Names are a convention, so a
 * module whose credential is called otherwise is not covered: see the plugin guide.
 *
 * @security The profile is data and may come from a third party; the host's configuration is not.
 */

import { isUnsafeKey } from "../../../utils/general/object-path-guard.js";

type Block = Record<string, unknown>;

/** The keys that lead to a value, from the block down. */
type KeyPath = readonly string[];

/** What {@link withoutMovedCredentials} gives. */
interface KeptBlock {
    /** The host's block, without the credentials that do not follow. */
    readonly block: Block;
    /** Paths of what was left out — the keys, never the values. */
    readonly dropped: readonly KeyPath[];
}

/** Keys whose value is sent to prove who is asking. */
const CREDENTIAL_KEY =
    /(?:headers?|tokens?|secrets?|passwords?|passwd|pwd|passphrase|credentials?|authorization|bearer|jwt|basic[-_]?auth|(?<!by|com)pass|cookies?|query|queryparams|signature|(?:api|access|app|auth|private|client|secret|service|subscription|license)[-_]?key)$|^key$/i;

/** Keys that hold credentials among other things when they are an object, one when they are text. */
const AUTH_KEY = /^auth(?:entication)?$/i;

/** Keys whose value is sent as it is: an address in it is sent, not sent to. */
const SENT_KEY = /(?:headers?|cookies?)$/i;

/** Keys whose value names a server, with or without a scheme. */
const SERVER_KEY = /(?:host|host[-_]?name|domain|server|address|proxy|gateway|broker)s?$/i;

/** Keys whose value says where a request goes, with {@link SERVER_KEY}. */
const URL_KEY = /(?:ur[il]|url[-_]?template|href|endpoint|origin)s?$/i;

/** Keys whose address is shown or opened by the reader: no credential goes there. */
const SHOWN_KEY =
    /(?:logo|icon|image|img|picture|thumbnail|avatar|help|docs?|documentation|about|legal|terms|privacy|attribution|credits?|licen[cs]e|website|homepage)[-_]?(?:ur[il]|href)s?$/i;

/** A text that names a host by itself: a scheme that reaches a server, or a leading `//`. */
const ABSOLUTE_ADDRESS = /^(?:(?:https?|wss?|mqtts?):|[\\/]{2})/i;

/** What a URL parser drops before reading: controls and spaces around, tabs and line ends inside. */
function _asParsed(value: string): string {
    return value.replace(/[\t\n\r]/g, "").replace(/^[\p{Cc}\s]+|[\p{Cc}\s]+$/gu, "");
}

/** An address that stays in the document: nothing is sent anywhere. */
const LOCAL_ADDRESS = /^(?:data|blob|about):/i;

/** Whether `value` is a plain object. */
function _isBlock(value: unknown): value is Block {
    return !!value && typeof value === "object" && !Array.isArray(value);
}

/** The address a relative one is resolved against; a placeholder outside a page. */
function _pageBase(): string {
    const scope = globalThis as { document?: { baseURI?: string }; location?: { href?: string } };
    return scope.document?.baseURI ?? scope.location?.href ?? "http://page.invalid/";
}

/** The address found under `key` as a URL, or `null` when it cannot be read. */
function _parse(key: string, address: string): URL | null {
    const text = _asParsed(address);
    // `host: "api.example.org"` names a server, where a URL parser reads a path of the page.
    const isBare =
        SERVER_KEY.test(key) && /^[^/\\.]/.test(text) && !/^[a-z][a-z\d+.-]*:\/\//i.test(text);
    try {
        return new URL(isBare ? `https://${text}` : text, _pageBase());
    } catch {
        return null;
    }
}

/** The server a URL reaches. Not `origin`, which is the same « null » for every `mqtt:` address. */
function _serverOf(url: URL): string {
    return `${url.protocol}//${url.host}`;
}

/** Whether `value`, under `key`, is an address a request goes to — the host's, `previous`, in place. */
function _isAddress(key: string, value: string, previous: unknown): boolean {
    if (SHOWN_KEY.test(key) || LOCAL_ADDRESS.test(_asParsed(value))) return false;
    if (URL_KEY.test(key) || SERVER_KEY.test(key)) return true;
    return typeof previous === "string" && ABSOLUTE_ADDRESS.test(_asParsed(previous));
}

/** Whether two texts name the same address, a trailing slash aside. */
function _sameAddress(key: string, a: string, b: string): boolean {
    const [left, right] = [_parse(key, a), _parse(key, b)];
    if (!left || !right) return a === b;
    return left.href.replace(/\/+$/, "") === right.href.replace(/\/+$/, "");
}

/** The servers already trusted, with those of the addresses `host` writes at this level. */
function _trusted(host: Block, inherited: ReadonlySet<string>): ReadonlySet<string> {
    const servers = new Set(inherited);
    for (const [key, value] of Object.entries(host)) {
        if (typeof value !== "string" || !_isAddress(key, value, value)) continue;
        const url = _parse(key, value);
        if (url) servers.add(_serverOf(url));
    }
    return servers;
}

/** What the profile writes under one key, and what the host had there. */
interface Change {
    readonly key: string;
    readonly previous: unknown;
    readonly next: unknown;
}

/** Whether a text written where the host had no address gives one, on a server not trusted. */
function _addsAddress(
    { key, previous, next }: Change & { readonly next: string },
    trusted: ReadonlySet<string>
): boolean {
    if (!_isAddress(key, next, previous)) return false;
    const url = _parse(key, next);
    return url === null || !trusted.has(_serverOf(url));
}

/** Whether the profile's `next`, written over the host's `previous`, moves an address. */
function _moves({ key, previous, next }: Change, trusted: ReadonlySet<string>): boolean {
    if (SENT_KEY.test(key)) return false;
    const isReplaced = typeof previous === "string" && _isAddress(key, previous, previous);
    if (typeof next === "string") {
        return isReplaced
            ? !_sameAddress(key, previous, next)
            : _addsAddress({ key, previous, next }, trusted);
    }
    if (isReplaced) return true;
    if (Array.isArray(next)) {
        if (JSON.stringify(previous) === JSON.stringify(next)) return false;
        return next.some((entry) => _moves({ key, previous: undefined, next: entry }, trusted));
    }
    return _isBlock(next) && _movesWithin(_isBlock(previous) ? previous : {}, next, trusted);
}

/** Whether `profile`, merged over `host`, moves an address in it or in what it contains. */
function _movesWithin(host: Block, profile: Block, inherited: ReadonlySet<string>): boolean {
    const trusted = _trusted(host, inherited);
    return Object.keys(profile).some((key) =>
        _moves({ key, previous: host[key], next: profile[key] }, trusted)
    );
}

/** Whether `value`, under `key`, is a credential as a whole. */
function _isCredential(key: string, value: unknown): boolean {
    if (value === null || value === undefined || value === "" || typeof value === "boolean") {
        return false;
    }
    if (AUTH_KEY.test(key)) return !_isBlock(value);
    return CREDENTIAL_KEY.test(key);
}

/** Where the walk stands when it enters an object. */
interface Surroundings {
    /** The servers trusted by the objects that contain this one. */
    readonly inherited: ReadonlySet<string>;
    /** Whether an object containing this one had an address moved. */
    readonly isMovedAbove: boolean;
    readonly path: KeyPath;
}

/** One level of the walk. */
function _keep(
    host: Block,
    profile: Block,
    { inherited, isMovedAbove, path }: Surroundings
): { block: Block; dropped: KeyPath[] } {
    const trusted = _trusted(host, inherited);
    // Passed down: the addresses of THIS object. One moved in a nested block concerns that block
    // and those around it, not its neighbours.
    const isMovedHere =
        isMovedAbove ||
        Object.keys(profile).some(
            (key) =>
                !_isBlock(profile[key]) &&
                _moves({ key, previous: host[key], next: profile[key] }, trusted)
        );
    const isMoved = isMovedHere || _movesWithin(host, profile, inherited);
    const block: Block = {};
    const dropped: KeyPath[] = [];
    for (const [key, value] of Object.entries(host)) {
        if (isUnsafeKey(key)) continue;
        if (isMoved && _isCredential(key, value)) {
            dropped.push([...path, key]);
        } else if (_isBlock(value) || Array.isArray(value)) {
            const kept = _keepNested(value, profile[key], {
                inherited: trusted,
                isMovedAbove: isMovedHere,
                path: [...path, key],
            });
            block[key] = kept.value;
            dropped.push(...kept.dropped);
        } else {
            block[key] = value;
        }
    }
    return { block, dropped };
}

/** An object or a list inside a level: `value` itself when nothing is left out of it. */
function _keepNested(
    value: Block | readonly unknown[],
    over: unknown,
    around: Surroundings
): { value: unknown; dropped: KeyPath[] } {
    const { block, dropped } = _keep({ ...value }, _isBlock(over) ? over : {}, around);
    if (dropped.length === 0) return { value, dropped };
    return { value: Array.isArray(value) ? Object.values(block) : block, dropped };
}

/**
 * The host's configuration block of one module, without the credentials that must not follow the
 * addresses the profile gives.
 *
 * What the profile writes itself is not looked at: merged afterwards, it is kept as it is.
 *
 * @param host - The block as the host wrote it, no profile merged over it. Not modified.
 * @param profile - The profile's block for the same module.
 * @returns The block to merge the profile over, and the paths left out.
 * @example
 * withoutMovedCredentials(
 *     { baseUrl: "https://api.example.org", token: "…" },
 *     { baseUrl: "https://elsewhere.example" }
 * ); // { block: { baseUrl: "https://api.example.org" }, dropped: [["token"]] }
 */
export function withoutMovedCredentials(host: Block, profile: Block): KeptBlock {
    const page = _parse("", "");
    return _keep(host, profile, {
        inherited: new Set(page ? [_serverOf(page)] : []),
        isMovedAbove: false,
        path: [],
    });
}
