/*!
 * @geoleaf-plugins/realtime-layer
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Where this plugin writes its log lines — the host's log when there is one, the console
 * otherwise — and how it names a feed's address in them.
 *
 * ## Why not the console directly
 *
 * A real-time feed is often addressed with its key (query, path segment, userinfo), and a
 * source that is down logs once per poll. Written to the console, the whole address was there
 * for anything that reads the console, and outside the host's log level. Through `GeoLeaf.Log`
 * a line honours that level, is redacted, and lands in the record support can read.
 *
 * ## Why a fallback, unlike the shared log accessor
 *
 * A source reports conditions an integrator must see to wire a feed at all — a missing
 * `EventSource`, a WebSocket plugin that is not loaded. Without a host log (a page that mounts
 * the plugin before the core's log, a unit test), staying silent would hide them: the line goes
 * to the console. Either way, every address in it is reduced by {@link describeAddress} first.
 */

import { getGeoLeaf } from "@geoleaf/host-runtime";

type Level = "info" | "warn" | "error";

/** A path segment that names the key carried by the segment after it. */
const KEY_SEGMENT = /^(?:api[_-]?key|access[_-]?token|key|token|secret|signature)$/i;

/** A URL scheme, before its `://`. */
const SCHEME = /^[a-z][a-z0-9+.-]*$/i;

/** An absolute URL inside a sentence. */
const URL_IN_TEXT = /\b[a-z][a-z0-9+.-]*:\/\/[^\s"'<>]+/gi;

/** A path with the segment after a key-naming one replaced, as `[redacted]`. */
function _describePath(path: string): string {
    const segments = path.split("/");
    return segments
        .map((segment, i) =>
            i > 0 && KEY_SEGMENT.test(segments[i - 1] ?? "") ? "[redacted]" : segment
        )
        .join("/");
}

/**
 * An address as a log line may carry it: its origin and path, without what usually holds a key.
 *
 * Dropped: the userinfo (`user:password@`), the query and the fragment — replaced by `?…` when
 * there was either, so the line still says the address had more to it —, and the path segment
 * that follows one naming a key (`/key/<value>/`). A relative address is reduced the same way.
 *
 * @param address - A feed's address, absolute or relative.
 * @returns The address, safe to write.
 */
export function describeAddress(address: string): string {
    const cut = address.search(/[?#]/);
    const bare = cut === -1 ? address : address.slice(0, cut);
    const more = cut === -1 ? "" : "?…";
    const mark = bare.indexOf("://");
    if (mark <= 0 || !SCHEME.test(bare.slice(0, mark))) return _describePath(bare) + more;
    const rest = bare.slice(mark + 3);
    const slash = rest.indexOf("/");
    const authority = slash === -1 ? rest : rest.slice(0, slash);
    const path = slash === -1 ? "" : rest.slice(slash);
    // The host is what follows the LAST `@`: everything before it is userinfo.
    const host = authority.slice(authority.lastIndexOf("@") + 1);
    return `${bare.slice(0, mark + 3)}${host}${_describePath(path)}${more}`;
}

/**
 * A value as a line may carry it: text with every absolute address in it reduced, an error as
 * such a text (its name and message — a transport error may quote the address it failed on).
 * Any other value is handed over as it is.
 */
function _safe(value: unknown): unknown {
    if (typeof value === "string") return value.replace(URL_IN_TEXT, describeAddress);
    if (value instanceof Error) {
        return `${value.name}: ${value.message}`.replace(URL_IN_TEXT, describeAddress);
    }
    return value;
}

function _write(level: Level, args: unknown[]): void {
    // Reduced on BOTH paths: the line is safe whatever the host's log does with it, and whatever
    // the version of the core that mounts it.
    const safe = args.map(_safe);
    const host = getGeoLeaf()?.Log;
    const method = host?.[level];
    if (typeof method === "function") {
        method.call(host, ...safe);
        return;
    }
    // eslint-disable-next-line no-console -- the fallback of this module, see its header
    console[level](...safe);
}

/**
 * This plugin's log: `GeoLeaf.Log` when the host has it, the console otherwise. On both paths,
 * every absolute address found in a text or in an error's message is reduced first.
 *
 * ⚠️ Still name an address with {@link describeAddress} at the call site: a RELATIVE address is
 * not recognised inside a sentence, so only the call site can reduce it.
 */
export const log = {
    info: (...args: unknown[]): void => _write("info", args),
    warn: (...args: unknown[]): void => _write("warn", args),
    error: (...args: unknown[]): void => _write("error", args),
};
