/*!
 * @geoleaf/mcp — the hosts a style document names
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * A basemap given as a MapLibre style names its tiles, its fonts and its sprite itself, often on
 * other hosts than the style's. The preview's policy names hosts one by one, so those must be
 * read before the page opens: each style document a profile declares is fetched once, through the
 * guarded fetcher, and the TileJSON documents it points at too. What they name is a third party's
 * choice: an address is kept only if a published map may name it (`hostSource`).
 *
 * A document that cannot be read adds nothing: the page then refuses its hosts, and
 * `diagnose_boot` names them (`host-not-declared`).
 */

import { FetchRefused, type Fetcher } from "../net/guarded-fetch.js";
import { declaredHosts } from "./page-policy.js";

/** The most style documents read for one profile, and TileJSON documents for one style. */
const MAX_STYLES = 4;
const MAX_TILE_JSON = 8;

/** The most bytes of a style or a TileJSON document read. */
const MAX_DOCUMENT_BYTES = 2 * 1024 * 1024;

function isObject(value: unknown): value is Record<string, unknown> {
    return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** The style addresses the basemaps of a bundle declare: `{ type: "maplibre", style: "https…" }`. */
function styleAddresses(value: unknown, depth = 0, out: string[] = []): string[] {
    if (depth > 16 || out.length >= MAX_STYLES) return out;
    if (Array.isArray(value)) for (const v of value) styleAddresses(v, depth + 1, out);
    else if (isObject(value)) {
        const style = value["style"];
        if (value["type"] === "maplibre" && typeof style === "string" && /^https:\/\//i.test(style))
            out.push(style);
        for (const v of Object.values(value)) styleAddresses(v, depth + 1, out);
    }
    return out.slice(0, MAX_STYLES);
}

/** A JSON document read through the guarded fetcher, or `null` when it cannot be. */
async function readJson(url: string, fetch: Fetcher): Promise<unknown> {
    try {
        const reply = await fetch({ url, maxBytes: MAX_DOCUMENT_BYTES });
        if (reply.status !== 200 || reply.truncated) return null;
        const parsed: unknown = JSON.parse(new TextDecoder().decode(reply.body));
        return parsed;
    } catch (err) {
        if (err instanceof FetchRefused || err instanceof SyntaxError) return null;
        throw err;
    }
}

/** The TileJSON addresses a style's sources point at: `sources.<name>.url`. */
function tileJsonAddresses(style: unknown): string[] {
    const sources = isObject(style) ? style["sources"] : null;
    if (!isObject(sources)) return [];
    return Object.values(sources)
        .map((source) => (isObject(source) ? source["url"] : null))
        .filter((url): url is string => typeof url === "string" && /^https:\/\//i.test(url))
        .slice(0, MAX_TILE_JSON);
}

/**
 * The policy sources the style documents of a profile name.
 *
 * @param bundle - The compiled bundle of the profile.
 * @param fetch - The guarded fetcher.
 * @returns The sources, without repeats; empty when the profile declares no style, or none could
 *   be read.
 */
export async function styleHosts(bundle: unknown, fetch: Fetcher): Promise<string[]> {
    const out = new Set<string>();
    for (const address of styleAddresses(bundle)) {
        const style = await readJson(address, fetch);
        if (style === null) continue;
        for (const host of declaredHosts(style)) out.add(host);
        for (const tileJson of tileJsonAddresses(style)) {
            const document = await readJson(tileJson, fetch);
            if (document !== null) for (const host of declaredHosts(document)) out.add(host);
        }
    }
    return [...out];
}
