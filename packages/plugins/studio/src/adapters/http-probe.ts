/*!
 * @geoleaf-plugins/studio — testing a source before the map does
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * A remote source that fails at boot fails silently for the visitor: the layer is just empty.
 * The connection test asks the service once, from the page that will host the map, and names
 * WHY it fails — the cause decides who can fix it:
 * - `csp`: the page's own policy blocks the address (its owner adds the host);
 * - `cors`: the browser refused the answer, or never got one — the service does not allow this
 *   page, or cannot be reached (the browser does not tell the two apart, and neither can we);
 * - `status`: the service answered with an error;
 * - `timeout`: no answer in time.
 * A warning, not a failure: the answer is not JSON where JSON is read, or announces more bytes
 * than a data file may hold.
 *
 * The test reads the head of the answer only — its body is cancelled unread — sends no
 * credential, and never logs the address: it may carry a key. A failed test does not forbid
 * the declaration; it is said, and the user decides.
 */

import { fetchWithTimeout, HttpFetchError } from "@geoleaf/host-runtime";

import { MAX_FILE_BYTES } from "../domain/assets.js";
import type { JsonObject } from "../domain/json.js";
import type { SourceDecl } from "../domain/source.js";
import type { Notice } from "../services/import.js";

/** What the test needs from the page. */
export interface ProbeEnv {
    readonly fetch: typeof fetch;
    /** Where the page reports `securitypolicyviolation` — `document`; `null` when there is none. */
    readonly events: EventTarget | null;
    readonly timeoutMs?: number;
}

/** The outcome of a test: what to say, and whether it is a failure. */
interface ProbeOutcome {
    readonly notice: Notice;
    readonly failed: boolean;
}

/** How long the test waits for an answer. */
const DEFAULT_TIMEOUT_MS = 10_000;

/** What a test asks for, and whether JSON is expected back. */
interface ProbeTarget {
    readonly url: string;
    readonly json: boolean;
}

/**
 * The request that tests a source: the address itself for a file or a service, the collection
 * list (or the collection) of an OGC API, the first tile of a tile template.
 */
function probeTarget(decl: SourceDecl): ProbeTarget | null {
    switch (decl.kind) {
        case "httpsFile":
        case "dataUrl":
            return { url: decl.url, json: true };
        case "flatgeobuf":
            return decl.url ? { url: decl.url, json: false } : null;
        case "ogcApi": {
            const tail = decl.collectionId
                ? `/collections/${encodeURIComponent(decl.collectionId)}`
                : "/collections";
            const url = new URL(decl.url);
            url.pathname = `${url.pathname.replace(/\/+$/, "")}${tail}`;
            url.searchParams.set("f", "json");
            return { url: url.href, json: true };
        }
        case "vectorTiles":
            return { url: decl.tilesUrl.replace(/\{[zxy]\}/g, "0"), json: false };
        case "raster":
            return rasterTarget(decl.raster);
        default:
            return null;
    }
}

/**
 * What testing a raster source fetches: the first tile of a template, or the image itself. A WMS
 * or WMTS service is tested by reading its capabilities, which the form does on its own.
 */
function rasterTarget(raster: JsonObject): ProbeTarget | null {
    const url = typeof raster["url"] === "string" ? raster["url"] : "";
    if (!url) return null;
    if (raster["kind"] === "image") return { url, json: false };
    if (raster["kind"] !== "xyz") return null;
    const sub = raster["subdomains"];
    const first = Array.isArray(sub) ? sub[0] : typeof sub === "string" ? sub[0] : "a";
    return {
        url: url.replace(/\{[zxy]\}/g, "0").replace("{s}", typeof first === "string" ? first : "a"),
        json: false,
    };
}

/**
 * Tests a source from this page.
 *
 * @param decl - The source as it would be declared.
 * @param env - The page's `fetch` and event target.
 * @returns What to say. Never rejects.
 */
export async function probeSource(decl: SourceDecl, env: ProbeEnv): Promise<ProbeOutcome> {
    const target = probeTarget(decl);
    if (!target) return { notice: { key: "studio.probe.untestable" }, failed: false };
    let blocked = false;
    const onViolation = (): void => {
        blocked = true;
    };
    env.events?.addEventListener("securitypolicyviolation", onViolation);
    try {
        const res = await fetchWithTimeout(
            env.fetch,
            target.url,
            { method: "GET", credentials: "omit", redirect: "follow" },
            env.timeoutMs ?? DEFAULT_TIMEOUT_MS
        );
        void res.body?.cancel().catch(() => undefined);
        return judge(res, target);
    } catch (err) {
        // The violation event is dispatched in its own task: let it arrive before judging.
        await new Promise((resolve) => setTimeout(resolve, 0));
        if (err instanceof HttpFetchError && err.kind === "timeout") {
            return { notice: { key: "studio.probe.timeout" }, failed: true };
        }
        return {
            notice: { key: blocked ? "studio.probe.csp" : "studio.probe.cors" },
            failed: true,
        };
    } finally {
        env.events?.removeEventListener("securitypolicyviolation", onViolation);
    }
}

function judge(res: Response, target: ProbeTarget): ProbeOutcome {
    if (!res.ok) {
        return {
            notice: { key: "studio.probe.status", params: { status: String(res.status) } },
            failed: true,
        };
    }
    const length = Number(res.headers.get("content-length") ?? "");
    if (Number.isFinite(length) && length > MAX_FILE_BYTES) {
        return { notice: { key: "studio.probe.tooLarge" }, failed: false };
    }
    const type = res.headers.get("content-type") ?? "";
    if (target.json && !/json/i.test(type)) {
        return { notice: { key: "studio.probe.notJson", params: { type } }, failed: false };
    }
    return { notice: { key: "studio.probe.ok" }, failed: false };
}

/** What reading a document gave: its text, or why it was not read. */
type TextRead =
    | { readonly ok: true; readonly text: string; readonly requested: string }
    | { readonly ok: false; readonly notice: Notice };

/**
 * Fetches a service's GetCapabilities document, reading at most `maxChars` bytes — the cap holds
 * even when the server announces no length, or lies about it.
 *
 * @param url - The service address, checked; `SERVICE` and `REQUEST` are added when missing.
 * @param service - The service type, for the request parameters.
 * @param maxChars - Bytes read at most.
 * @param env - The page's `fetch` and event target.
 * @returns The document's text, or the notice of the failure. Never rejects.
 */
export async function fetchCapabilities(
    url: string,
    service: "WMS" | "WMTS",
    maxChars: number,
    env: ProbeEnv
): Promise<TextRead> {
    const address = new URL(url);
    const has = (name: string): boolean =>
        [...address.searchParams.keys()].some((k) => k.toLowerCase() === name);
    if (!has("service")) address.searchParams.set("SERVICE", service);
    if (!has("request")) address.searchParams.set("REQUEST", "GetCapabilities");
    try {
        const res = await fetchWithTimeout(
            env.fetch,
            address.href,
            { method: "GET", credentials: "omit", redirect: "follow" },
            env.timeoutMs ?? DEFAULT_TIMEOUT_MS
        );
        if (!res.ok) {
            void res.body?.cancel().catch(() => undefined);
            return {
                ok: false,
                notice: { key: "studio.probe.status", params: { status: String(res.status) } },
            };
        }
        const text = await readCapped(res, maxChars);
        return text === null
            ? { ok: false, notice: { key: "studio.caps.tooLarge" } }
            : { ok: true, text, requested: address.href };
    } catch (err) {
        const timeout = err instanceof HttpFetchError && err.kind === "timeout";
        return {
            ok: false,
            notice: { key: timeout ? "studio.probe.timeout" : "studio.probe.cors" },
        };
    }
}

/** Reads a body as UTF-8 up to a byte cap; `null` once the cap is passed, the rest unread. */
async function readCapped(res: Response, max: number): Promise<string | null> {
    const declared = Number(res.headers.get("content-length") ?? "");
    if (Number.isFinite(declared) && declared > max) {
        void res.body?.cancel().catch(() => undefined);
        return null;
    }
    if (!res.body) return "";
    const reader = res.body.getReader();
    const parts: Uint8Array[] = [];
    let size = 0;
    for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > max) {
            void reader.cancel().catch(() => undefined);
            return null;
        }
        parts.push(value);
    }
    const all = new Uint8Array(size);
    let at = 0;
    for (const part of parts) {
        all.set(part, at);
        at += part.byteLength;
    }
    return new TextDecoder("utf-8").decode(all);
}
