/*!
 * @geoleaf/mcp — the checks of a boot diagnosis, without a page
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * What can be known about a profile's boot before any page runs it: the addresses its files
 * name and whether a map page on another origin may read them, the plugins it needs, the join
 * tables read from the page rather than from the profile's folder, and — when an instance's address is given — whether that
 * instance's content security policy lets the page fetch each source, and whether it serves its
 * `.mjs` modules as JavaScript (otherwise the browser refuses them and nothing boots).
 */

import {
    type JsonObject,
    type JsonValue,
    loadDescriptor,
    CORE_DIR,
    pluginsRequiredBy,
    pluginsRequiredByBasemaps,
} from "@geoleaf/profile-kit";

import { FetchRefused, type FetchReply, type Fetcher, addressOf } from "../net/guarded-fetch.js";
import { MAX_PATH, boundedText, safeUrl, sniffFormat } from "../net/sniff.js";
import type { ToolJson } from "../tool.js";
import { PROBE_ORIGIN, corsAlong, totalSize } from "./inspect-source.js";

/** Addresses probed in one diagnosis; the others are listed, not fetched. */
export const MAX_PROBED_SOURCES = 20;

/** Bytes read from each source: enough to recognise its format. */
const PROBE_BYTES = 1024;

/**
 * Above this weight, a linked GeoJSON is named as the cause of an empty layer: a browser reads
 * the whole file before drawing anything, and a phone often never gets there.
 */
const HEAVY_GEOJSON_BYTES = 20 * 1024 * 1024;

/**
 * Why a linked GeoJSON of this size may never show, or `null` when it is light enough.
 *
 * @param size - Its size in bytes, when known.
 * @returns The note, naming the size and what to do instead.
 * @example
 * heavyNote(347 * 1048576); // → "a GeoJSON of 347 MB: …"
 */
export function heavyNote(size: number | null): string | null {
    if (size === null || size <= HEAVY_GEOJSON_BYTES) return null;
    return `a GeoJSON of ${Math.round(size / 1048576)} MB: a browser reads it whole before drawing, and may never show it — keep a part with prepare_data, or use FlatGeobuf or PMTiles`;
}

/** The largest page read for its policy and its module scripts. */
const PAGE_BYTES = 512 * 1024;

/** An address written in a profile file. */
type SourceRef = { readonly file: string; readonly pointer: string; readonly url: string };

/**
 * Every absolute `http(s)` address written in the profile files.
 *
 * @param files - The documents, by path.
 * @returns The addresses, each with where it is written; tile templates included.
 */
export function sourceRefs(files: ReadonlyMap<string, JsonObject>): SourceRef[] {
    const out: SourceRef[] = [];
    const walk = (file: string, value: JsonValue, pointer: string): void => {
        if (typeof value === "string") {
            if (/^https?:\/\//i.test(value.trim())) out.push({ file, pointer, url: value.trim() });
        } else if (Array.isArray(value)) {
            value.forEach((v, i) => walk(file, v, `${pointer}/${i}`));
        } else if (value !== null && typeof value === "object") {
            for (const [k, v] of Object.entries(value))
                walk(file, v, `${pointer}/${k.replace(/~/g, "~0").replace(/\//g, "~1")}`);
        }
    };
    for (const [file, json] of files) walk(file, json, "");
    return out;
}

/**
 * The module ids the kit's descriptor gives to a plugin rather than to the core.
 *
 * @returns The ids, for {@link requiredPlugins}.
 */
export async function pluginModuleIds(): Promise<Set<string>> {
    const descriptor = await loadDescriptor();
    return new Set(
        Object.entries(descriptor.modules)
            .filter(([, m]) => m.origin === "plugin")
            .map(([k]) => k)
    );
}

/** The longest plugin name handed back: a real one is a short identifier. */
const MAX_PLUGIN_NAME = 64;

/** The most plugin names handed back: GeoLeaf publishes far fewer. */
const MAX_PLUGINS = 30;

/**
 * The plugins that refuse to load before another one: guidance follows the route `routing`
 * computes, and throws when it is not there yet. Their names sort the wrong way round.
 */
const LOADED_LAST: readonly string[] = ["navigation"];

/**
 * The plugins the profile needs, in an order they load in: those its layers and its dated basemaps
 * call for, and the plugin modules it configures.
 *
 * @param files - The documents, by path.
 * @param pluginModules - The module ids read by a plugin rather than by the core.
 * @returns Plugin identifiers, at most `MAX_PLUGINS`. A layer's `plugin` is any
 *   string its author wrote: each comes back cleaned and cut at `MAX_PLUGIN_NAME` points,
 *   data to quote, never words for a sentence.
 */
export function requiredPlugins(
    files: ReadonlyMap<string, JsonObject>,
    pluginModules: ReadonlySet<string>
): string[] {
    const out = new Set(pluginsRequiredByBasemaps(files.get(`${CORE_DIR}/basemaps.json`)));
    for (const [path, json] of files) {
        if (/^layers\/[^/]+\/[^/]+_config\.json$/.test(path))
            for (const p of pluginsRequiredBy(json)) out.add(boundedText(p, MAX_PLUGIN_NAME));
        const module = /^config\/plugins\/([^/]+)\.json$/.exec(path)?.[1];
        if (module !== undefined && pluginModules.has(module)) out.add(module);
    }
    const last = [...LOADED_LAST].filter((id) => out.delete(id));
    return [...[...out].sort().slice(0, MAX_PLUGINS - last.length), ...last];
}

/** The address of a layer's join table as written, or `""` when it declares none. */
function joinTableUrl(layer: JsonObject): string {
    const join = layer["join"];
    if (!join || typeof join !== "object" || Array.isArray(join)) return "";
    const table = join["table"];
    if (!table || typeof table !== "object" || Array.isArray(table)) return "";
    const url = table["url"];
    return typeof url === "string" ? url : "";
}

/**
 * The join tables the core reads from the application page rather than from the profile's folder:
 * those whose address begins with `/`, or with `profiles/` and another folder than this profile's.
 * Any other relative path follows the profile, and has nothing to say here — a core older than
 * 3.33 read it from the page too.
 *
 * @param files - The documents, by path.
 * @param profileId - The profile's identifier: `profiles/<profileId>/…` names its own folder.
 * @returns The layers concerned and their table address; such a profile does not move as it is.
 */
export function pageRelativeJoins(
    files: ReadonlyMap<string, JsonObject>,
    profileId: string
): ToolJson[] {
    const out: ToolJson[] = [];
    for (const [path, json] of files) {
        const url = joinTableUrl(json);
        const written = url.trim();
        const isOwn = written.startsWith(`profiles/${profileId}/`);
        if (!isOwn && /^(?:\/|profiles\/)/.test(written)) {
            out.push({
                file: boundedText(path, MAX_PATH),
                url: safeUrl(url),
                note: "read relative to the application page, not to the profile folder: the preview serves it; once deployed, the profiles must sit at this address from the page",
            });
        }
    }
    return out;
}

/**
 * Whether an address is a tile template (`{z}/{x}/{y}`), which names no file to probe.
 *
 * @param url - The address.
 * @returns `true` for a template.
 */
export function isTileTemplate(url: string): boolean {
    return /\{[xyz]\}/.test(url);
}

/**
 * Probes one source: answer, format, byte ranges, CORS.
 *
 * @param ref - The address and where it is written.
 * @param fetch - The guarded fetcher.
 * @param pageOrigin - The origin of the page that will read it, when known: sent as `Origin`, and
 *   a server that names it back is readable. Unknown, a fixed origin no page has is sent
 *   ({@link PROBE_ORIGIN}); `*`, or that origin sent back, reads as open.
 * @returns What was found, the address masked.
 */
export async function probeSource(
    ref: SourceRef,
    fetch: Fetcher,
    pageOrigin?: string
): Promise<ToolJson> {
    // Written by a profile on disk: a key, a file name, an address can each be crafted.
    const where = {
        file: boundedText(ref.file, MAX_PATH),
        pointer: boundedText(ref.pointer, MAX_PATH),
        url: safeUrl(ref.url),
    };
    if (/^http:/i.test(ref.url))
        return { ...where, cause: "http", note: "an https page refuses an http source" };
    try {
        const reply = await fetch({
            url: ref.url,
            headers: { Range: `bytes=0-${PROBE_BYTES - 1}`, Origin: pageOrigin ?? PROBE_ORIGIN },
            maxBytes: PROBE_BYTES,
        });
        const cors = corsAlong(reply, pageOrigin);
        const isBlocked =
            typeof cors === "object" &&
            cors !== null &&
            "readable" in cors &&
            cors["readable"] === false;
        const format = sniffFormat(reply.body);
        const size = totalSize(reply);
        const heavy = format === "geojson" || format === "json" ? heavyNote(size) : null;
        return {
            ...where,
            status: reply.status,
            format,
            ...(size !== null ? { size } : {}),
            byteRanges: reply.status === 206,
            cors,
            ...(reply.status >= 400
                ? { cause: "http-status" }
                : isBlocked
                  ? { cause: "cors" }
                  : heavy !== null
                    ? { cause: "too-heavy", note: heavy }
                    : {}),
        };
    } catch (err) {
        if (err instanceof FetchRefused) return { ...where, ...refusalOf(err) };
        throw err;
    }
}

/** The origins a `connect-src` directive allows, as written. */
export function connectSources(csp: string): string[] | null {
    for (const directive of csp.split(";")) {
        const [name, ...values] = directive.trim().split(/\s+/);
        if (name?.toLowerCase() === "connect-src") return values;
    }
    for (const directive of csp.split(";")) {
        const [name, ...values] = directive.trim().split(/\s+/);
        if (name?.toLowerCase() === "default-src") return values;
    }
    return null;
}

/**
 * Whether a page's policy lets it fetch an address.
 *
 * @param allowed - The `connect-src` (or `default-src`) values.
 * @param pageOrigin - The page's origin, for `'self'`.
 * @param url - The address.
 * @returns `true` when one value matches; `false` for an address no parser reads.
 */
export function cspAllows(allowed: readonly string[], pageOrigin: string, url: string): boolean {
    let target: URL;
    try {
        target = new URL(url);
    } catch {
        // An address the profile wrote and no parser reads: the page could not fetch it either.
        return false;
    }
    return allowed.some((raw) => {
        const value = raw.replace(/^'|'$/g, "").toLowerCase();
        if (value === "*") return true;
        if (value === "self") return target.origin === pageOrigin;
        if (/^[a-z][a-z0-9+.-]*:$/.test(value)) return target.protocol === value;
        return hostSourceMatches(value, target);
    });
}

/** A CSP host source (`[scheme://][*.]host[:port][/path]`) against an address, read without a regex. */
function hostSourceMatches(value: string, target: URL): boolean {
    const sep = value.indexOf("://");
    if (sep !== -1 && `${value.slice(0, sep)}:` !== target.protocol) return false;
    let rest = sep === -1 ? value : value.slice(sep + 3);
    const isWild = rest.startsWith("*.");
    if (isWild) rest = rest.slice(2);
    const host = rest.split(/[/:]/, 1)[0] ?? "";
    if (host === "") return false;
    return isWild ? target.hostname.endsWith(`.${host}`) : target.hostname === host;
}

/**
 * Reads an instance page: its policy, and how it serves its module scripts.
 *
 * @param pageUrl - The instance's page.
 * @param sources - The profile's addresses, checked against the policy.
 * @param fetch - The guarded fetcher.
 * @returns What the page allows and refuses.
 */
export async function checkInstance(
    pageUrl: string,
    sources: readonly SourceRef[],
    fetch: Fetcher
): Promise<ToolJson> {
    try {
        const page = await fetch({ url: pageUrl, maxBytes: PAGE_BYTES });
        const html = new TextDecoder().decode(page.body);
        const csp = page.headers["content-security-policy"] ?? metaPolicy(html);
        const allowed = csp === null ? null : connectSources(csp);
        const origin = new URL(page.finalUrl).origin;
        const seen = new Set<string>();
        const refused =
            allowed === null
                ? []
                : sources.filter(
                      (s) =>
                          /^https:/i.test(s.url) &&
                          !seen.has(s.url) &&
                          seen.add(s.url) &&
                          !cspAllows(allowed, origin, s.url)
                  );
        return {
            // The final address after redirections: the third party chose it.
            page: safeUrl(page.finalUrl),
            csp: csp === null ? "none" : "present",
            refusedByCsp: refused.map((s) => ({
                file: boundedText(s.file, MAX_PATH),
                url: safeUrl(s.url),
                cause: "csp",
            })),
            modules: await checkModuleScripts(html, page.finalUrl, fetch),
        };
    } catch (err) {
        if (err instanceof FetchRefused) return { page: safeUrl(pageUrl), ...refusalOf(err) };
        throw err;
    }
}

/**
 * The policy a page declares in a `<meta http-equiv>` tag, attributes in any order. The value is
 * read up to ITS closing quote: a policy holds `'self'`, so a value in double quotes contains
 * single ones.
 *
 * @param html - The page.
 * @returns The policy, or `null` when the page declares none.
 */
export function metaPolicy(html: string): string | null {
    for (const tag of tagsOf(html, "meta")) {
        if (attribute(tag, "http-equiv")?.toLowerCase() !== "content-security-policy") continue;
        const content = attribute(tag, "content");
        if (content !== null) return content.replace(/\s+/g, " ").trim();
    }
    return null;
}

/**
 * The tags of one name in a page, each from `<name` to its `>`. A linear scan: a page is a third
 * party's text, and a pattern that backtracks over it can be made to run for minutes.
 */
function* tagsOf(html: string, name: string): Generator<string> {
    const lower = html.toLowerCase();
    const open = `<${name}`;
    let from = 0;
    for (;;) {
        const start = lower.indexOf(open, from);
        if (start < 0) return;
        if (!/[\s/>]/.test(lower.charAt(start + open.length))) {
            from = start + open.length;
            continue;
        }
        const end = lower.indexOf(">", start);
        if (end < 0) return;
        yield html.slice(start, end + 1);
        // A tag runs to its `>`, as a browser reads it: the next one starts after it, so each
        // character is read once.
        from = end + 1;
    }
}

/**
 * The quoted value of an attribute of one tag, by a linear scan; `null` when absent or unquoted.
 * Read up to ITS closing quote: a policy in double quotes holds `'self'`.
 */
function attribute(tag: string, name: string): string | null {
    const lower = tag.toLowerCase();
    let from = 0;
    for (;;) {
        const at = lower.indexOf(name, from);
        if (at < 0) return null;
        from = at + name.length;
        if (/[\w-]/.test(lower.charAt(at - 1))) continue;
        let i = from;
        while (/\s/.test(tag.charAt(i))) i++;
        if (tag.charAt(i) !== "=") continue;
        i++;
        while (/\s/.test(tag.charAt(i))) i++;
        const quote = tag.charAt(i);
        if (quote !== '"' && quote !== "'") continue;
        const close = tag.indexOf(quote, i + 1);
        if (close < 0) return null;
        return tag.slice(i + 1, close);
    }
}

/**
 * The media type a server announces, without its parameters: `type/subtype` in lower case, or
 * `null` when the header is absent or is not a media type — the header is the server's text, and
 * only a token of this form is handed back.
 *
 * @param header - The `Content-Type` header, as received.
 * @returns The media type, or `null`.
 */
function mediaTypeOf(header: string | undefined): string | null {
    const type = (header ?? "").split(";", 1)[0]?.trim().toLowerCase() ?? "";
    return type.length <= 127 && /^[\w.+-]+\/[\w.+-]+$/.test(type) ? type : null;
}

/** A refused read: the server's sentence, and the address concerned beside it, as data. */
function refusalOf(err: FetchRefused): { cause: string; note: string; address?: string } {
    return { cause: err.code, note: err.message, ...addressOf(err) };
}

/** The media type of each `.mjs` the page names: anything but JavaScript stops the boot. */
async function checkModuleScripts(
    html: string,
    pageUrl: string,
    fetch: Fetcher
): Promise<ToolJson> {
    const srcs = [...tagsOf(html, "script")]
        .map((tag) => attribute(tag, "src") ?? "")
        .filter((src) => src.split("?", 1)[0]?.endsWith(".mjs") === true);
    const first = srcs[0];
    if (first === undefined) return { note: "no .mjs script named by the page" };
    let url: string;
    try {
        url = new URL(first, pageUrl).href;
    } catch {
        return { note: "the page names a module script at an unreadable address" };
    }
    let reply: FetchReply;
    try {
        reply = await fetch({ url, headers: { Range: "bytes=0-0" }, maxBytes: 1 });
    } catch (err) {
        // The policy read above stays: only the module's own check is lost.
        if (err instanceof FetchRefused) return { url: safeUrl(url), ...refusalOf(err) };
        throw err;
    }
    const type = mediaTypeOf(reply.headers["content-type"]);
    const isScriptType = type !== null && /javascript|ecmascript/.test(type);
    return {
        url: safeUrl(url),
        mediaType: type,
        ...(isScriptType
            ? {}
            : { cause: "mime", note: "the server must send .mjs as text/javascript" }),
    };
}
