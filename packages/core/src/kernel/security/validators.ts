/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * @description URL, coordinate and number validation. Pure functions (no DOM, no logging).
 */

import { errorMessage } from "../../utils/errors/error-message.js";

// ── URL Validation ──

/** What `validateUrl` may be asked beyond its default allowlist. */
export interface ValidateUrlOptions {
    /** When true, only https: and data: (images) allowed; http: rejected. Default false. */
    httpsOnly?: boolean;
}

/**
 * Resolve the base URL for relative URL parsing, defaulting to the DOCUMENT's address.
 *
 * ⚠️ Not the origin. Until 3.20.6 the default was `location.origin`: served at the root of a
 * site the two coincide, served in a folder they do not — a profile's relative
 * `icons/sprite.svg` resolved to `/profiles/…` at the site's root, a 404. The document's base
 * (`document.baseURI`, which honours a `<base>` element), then the page's address, then the
 * origin: the order a browser itself resolves a relative URL in.
 *
 * @param baseUrl - Optional explicit base URL.
 * @returns The resolved base URL string.
 */
export function resolveBaseUrl(baseUrl?: string): string {
    if (baseUrl) return baseUrl;
    const _g = typeof globalThis !== "undefined" ? (globalThis as Record<string, unknown>) : {};
    const doc = _g.document as { baseURI?: string } | undefined;
    if (typeof doc?.baseURI === "string" && /^https?:/.test(doc.baseURI)) return doc.baseURI;
    const loc: { href?: string; origin?: string } | null =
        _g.location ?? (typeof location !== "undefined" ? location : null);
    if (typeof loc?.href === "string" && /^https?:/.test(loc.href)) return loc.href;
    return loc?.origin ?? "https://localhost";
}

const _ALLOWED_DATA_TYPES = [
    "image/png",
    "image/jpeg",
    "image/jpg",
    "image/gif",
    "image/svg+xml",
    "image/webp",
];

/**
 * The MIME types accepted inside a `data:` URL, as an exact whitelist.
 *
 * @remarks
 * Canonical source for every `data:` check in the codebase. A prefix test such as
 * `startsWith("image/")` is NOT equivalent: it admits arbitrary subtypes
 * (`image/bmp`, `image/x-anything`) that no renderer here is expected to handle.
 */
export const ALLOWED_DATA_URL_TYPES: readonly string[] = Object.freeze([..._ALLOWED_DATA_TYPES]);

/**
 * Report whether a `data:` URL MIME type is on the whitelist.
 *
 * @param mimeType - The MIME type extracted from a `data:` URL, e.g. `image/png`.
 * @returns `true` when the type is explicitly allowed.
 *
 * @remarks
 * Exposed so callers that need a different failure mode (a result object rather
 * than a throw, as in `utils/validators/general-validators.ts`) can share this
 * whitelist instead of re-deriving one.
 */
export function isAllowedDataUrlType(mimeType: string): boolean {
    return _ALLOWED_DATA_TYPES.includes(mimeType);
}

/**
 * Extract the MIME type from a `data:` URL.
 *
 * @param url - A full `data:` URL, e.g. `data:image/png;base64,iVBOR…`.
 * @returns The MIME type (`image/png`), or `null` when the URL is malformed.
 *
 * @remarks
 * Stops at the first `;` or `,`, so encoding parameters stay out of the result. The scheme
 * must open the string (case ignored): the type is the one the browser will act on, never a
 * `data:` that appears further along.
 * Exported as the single parser for this format: a hand-rolled variant in
 * `utils/validators/general-validators.ts` used to return `image/png;base64`
 * — harmless against a `startsWith("image/")` test, but wrong against an exact
 * whitelist. Sharing the parser is what makes sharing the whitelist safe.
 */
export function extractDataUrlMimeType(url: string): string | null {
    const [dataPrefix = ""] = url.trim().split(",");

    // Anchored and case-blind: an unanchored match read `image/png` out of
    // `DATA:text/html;data:image/png,…`, a document the browser runs as HTML.
    return dataPrefix.match(/^data:([^;,]+)/i)?.[1] ?? null;
}

function _validateDataUrl(url: string): void {
    const mimeType = extractDataUrlMimeType(url);

    if (!mimeType) throw new Error("Invalid data URL format");

    if (!isAllowedDataUrlType(mimeType)) {
        throw new Error(
            `Data URL type "${mimeType}" not allowed. Allowed: ${_ALLOWED_DATA_TYPES.join(", ")}`
        );
    }
}

/**
 * Validate a URL strictly against a protocol whitelist (http, https, data:image).
 *
 * @security Rejects javascript:, vbscript:, data:text/html and other dangerous protocols.
 * @param url - The URL string to validate.
 * @param baseUrl - Optional base URL for relative URL resolution. Defaults to the document's
 *   `baseURI`, then the page's address, then its origin (`resolveBaseUrl`) — so a relative URL
 *   resolves under the page's sub-path, not at the site root.
 * @param options - Optional: set `httpsOnly: true` to reject http: (production hardening).
 * @returns The normalized absolute URL string.
 * @throws {Error} If the URL is invalid or the protocol is not allowed.
 */
export function validateUrl(url: string, baseUrl?: string, options?: ValidateUrlOptions): string {
    if (!url || typeof url !== "string") {
        throw new TypeError("URL must be a non-empty string");
    }

    url = url.trim();

    const base = resolveBaseUrl(baseUrl);

    try {
        const parsed = new URL(url, base);

        const allowedProtocols = options?.httpsOnly
            ? ["https:", "data:"]
            : ["http:", "https:", "data:"];

        if (!allowedProtocols.includes(parsed.protocol)) {
            throw new Error(
                options?.httpsOnly
                    ? "Only https: and data: (images) URLs are allowed when the httpsOnly option is set."
                    : `Protocol "${parsed.protocol}" not allowed. Allowed protocols: ${allowedProtocols.join(", ")}`
            );
        }

        if (parsed.protocol === "data:") {
            // The parsed form, not the input: the parser lower-cases the scheme and drops the
            // tabs and newlines a browser ignores, so the type checked is the type it runs.
            _validateDataUrl(parsed.href);
        }

        return parsed.href;
    } catch (e) {
        const message = errorMessage(e);

        if (message.includes("not allowed")) {
            throw e;
        }

        throw new Error(`Invalid URL "${url}": ${message}`, { cause: e });
    }
}

/**
 * Validate geographic coordinates (latitude and longitude).
 *
 * @security Rejects non-finite, NaN, Infinity, and out-of-range coordinate values.
 * @param lat - Latitude value, must be in range [-90, 90].
 * @param lng - Longitude value, must be in range [-180, 180].
 * @returns A tuple `[lat, lng]` if valid.
 * @throws {TypeError} If a value is not a number.
 * @throws {RangeError} If a value is `NaN`, infinite or out of the allowed range.
 */
export function validateCoordinates(lat: number, lng: number): [number, number] {
    if (typeof lat !== "number" || typeof lng !== "number") {
        throw new TypeError(
            `Coordinates must be numbers, got lat=${typeof lat}, lng=${typeof lng}`
        );
    }

    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
        throw new RangeError("Coordinates must be finite numbers (not NaN or Infinity)");
    }

    if (lat < -90 || lat > 90) {
        throw new RangeError(`Latitude must be between -90 and 90, got ${lat}`);
    }

    if (lng < -180 || lng > 180) {
        throw new RangeError(`Longitude must be between -180 and 180, got ${lng}`);
    }

    return [lat, lng];
}

/**
 * Validate that a value is a finite number within a given range.
 *
 * @security Rejects NaN, Infinity, and out-of-range values from untrusted input (URL params, config).
 * @param value - The value to validate; coerced to number via `Number()`.
 * @param min - Minimum allowed value (inclusive). Defaults to `-Infinity`.
 * @param max - Maximum allowed value (inclusive). Defaults to `Infinity`.
 * @returns The validated number, or null if invalid or out of range.
 */
export function validateNumber(
    value: unknown,
    min: number = -Infinity,
    max: number = Infinity
): number | null {
    const num = Number(value);

    if (!Number.isFinite(num)) return null;

    if (num < min || num > max) return null;

    return num;
}
