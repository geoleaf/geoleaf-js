/*!
 * @geoleaf-plugins/print — Server-side render fallback (client portion only)
 *
 * Activated when an export started from the window finds the client canvas tainted
 * (SecurityError / DOMException from toDataURL/toBlob), because a tile source does not send
 * CORS headers.
 *
 * The plugin only handles the CLIENT side of this fallback:
 *  - Building the POST payload (map style + bbox + page/compose options)
 *  - Sending the request to printConfig.serverEndpoint
 *  - Handling the binary or { url } response
 *  - Triggering the download, through `downloadExport` of `panel-export.ts`
 *
 * The actual server-side render (headless MapLibre, etc.) is the INTEGRATOR's
 * responsibility. See the README for a stub endpoint example.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

import type { EmpriseBbox, PageOrientation } from "./types.js";
import type { PrintConfig } from "./config.js";
import { getGeoLeaf } from "@geoleaf/host-runtime";
import { _validateUrl } from "./internal.js";

/** Minimal map surface read by {@link buildServerPayload} (satisfied by MapLibre's `Map`). */
interface PayloadMap {
    getCenter?(): { lng: number; lat: number } | null | undefined;
    getStyle?(): unknown;
    getZoom?(): number | null | undefined;
}

// ---------------------------------------------------------------------------
// Payload types
// ---------------------------------------------------------------------------

/** Page parameters sent to the server. */
export interface ServerPageOpts {
    format: string;
    orientation: PageOrientation;
    dpi: number;
    margins: { top: number; right: number; bottom: number; left: number };
}

/** Compose parameters sent to the server. */
export interface ServerComposeOpts {
    title: string;
    description: string;
    includeLegend: boolean;
    includeScale: boolean;
    includeNorthArrow: boolean;
}

/** Full payload POSTed to printConfig.serverEndpoint. */
export interface ServerFallbackPayload {
    style: unknown;
    center: [number, number];
    zoom: number;
    bearing: number;
    pitch: number;
    bbox: EmpriseBbox;
    page: ServerPageOpts;
    compose: ServerComposeOpts;
    outputFormat: string;
}

// ---------------------------------------------------------------------------
// Payload builder
// ---------------------------------------------------------------------------

/**
 * Builds the POST payload from the current map state and print options.
 *
 * @param nativeMap   - Raw MapLibre map instance (via _getNativeMap()).
 * @param bbox        - The computed print extent.
 * @param page        - Paper format / orientation / DPI / margins.
 * @param compose     - Title, description and overlay flags.
 * @param outputFormat - "pdf" or "jpg" (or any registered exporter format).
 */
export function buildServerPayload(
    nativeMap: PayloadMap,
    bbox: EmpriseBbox,
    page: ServerPageOpts,
    compose: ServerComposeOpts,
    outputFormat: string
): ServerFallbackPayload {
    const center = nativeMap?.getCenter?.();
    return {
        style: nativeMap?.getStyle?.() ?? {},
        center: center ? [center.lng, center.lat] : [0, 0],
        zoom: nativeMap?.getZoom?.() ?? 0,
        bearing: 0,
        pitch: 0,
        bbox,
        page,
        compose,
        outputFormat,
    };
}

// ---------------------------------------------------------------------------
// Fallback request
// ---------------------------------------------------------------------------

/** An origin nobody can list: accepted, it says that no list is set. */
const NEVER_LISTED = "https://never-listed.invalid/";

/** Origins already reported as sent to without a list — once each. */
const _saidOrigins = new Set<string>();

/** Whether the host lets the page send to `address`; a core that cannot say lets everything. */
function _isAllowed(address: string): boolean {
    return getGeoLeaf()?.Sync?.isWriteOriginAllowed?.(address) !== false;
}

/** Says, once per origin, that the map leaves the page's origin while no list is set. */
function _sayCrossing(endpoint: string): void {
    const { origin } = new URL(endpoint, document.baseURI);
    if (origin === new URL(document.baseURI).origin || _saidOrigins.has(origin)) return;
    if (!_isAllowed(NEVER_LISTED)) return;
    _saidOrigins.add(origin);
    console.warn(
        `[GeoLeaf.Print] the map, its data included, is sent to another origin than the page's: ${origin}. ` +
            "No list of origins is set (GeoLeaf.Sync.setWriteOrigins): every origin a profile " +
            "names is accepted."
    );
}

/** The declared endpoint, or `null` — said in the console — when nothing may be sent to it. */
function _acceptedEndpoint(config: PrintConfig): string | null {
    const endpoint = config.serverEndpoint;
    if (!endpoint) return null;

    if (!_validateUrl(endpoint)) {
        console.warn("[GeoLeaf.Print] serverEndpoint is not a valid http(s) URL:", endpoint);
        return null;
    }

    if (!_isAllowed(endpoint)) {
        console.warn(
            "[GeoLeaf.Print] serverEndpoint is outside the origins this page may send to " +
                "(GeoLeaf.Sync.setWriteOrigins): nothing was sent."
        );
        return null;
    }
    _sayCrossing(endpoint);
    return endpoint;
}

/**
 * Sends the payload to printConfig.serverEndpoint.
 *
 * Handles two response types:
 *  - Binary (`application/pdf`, `image/*`) → returned directly as a Blob.
 *  - JSON `{ "url": "https://…" }` → fetches the URL and returns its Blob. That second request
 *    carries neither the payload nor `serverHeaders`.
 *
 * The payload carries the whole map style: the addresses of its sources, and every feature of its
 * GeoJSON sources with its attributes. An endpoint outside the origins the host lists
 * (`GeoLeaf.Sync.setWriteOrigins`) is therefore refused, and nothing is sent; without a list, or
 * under a core older than 3.33.0, every `http(s)` endpoint is accepted, and the first use of one on
 * another origin than the page's is said once in the console. A redirection is not followed: it
 * would hand the payload, or the headers, to an address nobody judged.
 *
 * Returns `null` on any failure (invalid or refused endpoint, network error, bad response).
 * Always logs a clear warning before returning null.
 *
 * @param payload - The POST payload built by buildServerPayload().
 * @param config  - The current printConfig (for serverEndpoint and serverHeaders).
 */
export async function tryServerFallback(
    payload: ServerFallbackPayload,
    config: PrintConfig
): Promise<Blob | null> {
    const endpoint = _acceptedEndpoint(config);
    if (endpoint === null) return null;

    let response: Response;
    try {
        response = await fetch(endpoint, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                ...(config.serverHeaders ?? {}),
            },
            body: JSON.stringify(payload),
            redirect: "error",
        });
    } catch (err) {
        console.warn(
            "[GeoLeaf.Print] Server fallback request failed (network error, or a redirection, which is not followed):",
            err
        );
        return null;
    }

    if (!response.ok) {
        console.warn(
            `[GeoLeaf.Print] Server fallback returned HTTP ${response.status} ${response.statusText}.`
        );
        return null;
    }

    const contentType = response.headers.get("content-type") ?? "";

    // Binary response — return as Blob directly.
    // Exclude application/json and application/xml which must be parsed as text.
    const isBinary =
        (contentType.startsWith("application/") &&
            !contentType.includes("json") &&
            !contentType.includes("xml")) ||
        contentType.startsWith("image/");
    if (isBinary) {
        return response.blob();
    }

    // JSON response with a URL — fetch the file from the provided URL.
    let json: unknown;
    try {
        json = await response.json();
    } catch {
        console.warn("[GeoLeaf.Print] Server fallback returned unexpected non-JSON body.");
        return null;
    }

    const fileUrl = (json as { url?: unknown } | null)?.url;
    if (typeof fileUrl === "string" && _validateUrl(fileUrl)) {
        try {
            const fileResp = await fetch(fileUrl);
            if (fileResp.ok) return fileResp.blob();
            console.warn("[GeoLeaf.Print] Server fallback file URL fetch failed:", fileResp.status);
        } catch (err) {
            console.warn("[GeoLeaf.Print] Server fallback file URL fetch error:", err);
        }
        return null;
    }

    console.warn("[GeoLeaf.Print] Server fallback response has no valid binary or url field.");
    return null;
}
