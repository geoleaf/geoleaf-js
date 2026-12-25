/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * @description In-core seam for the **origins a page may write to** — how the host's code tells
 * the write path where captures are allowed to go.
 *
 * A layer's write address is declared by the profile, and a profile is data: it may come from a
 * third party, or carry a typo. The party that knows which servers the page is meant to write to
 * is the host that embeds the map, so the list is set from its CODE
 * (`GeoLeaf.Sync.setWriteOrigins`) and is never read from a profile — a profile able to widen
 * the list would be judging itself.
 *
 * **One list, replaced as a whole.** `null` means "no list": every origin is written to, as
 * before the list existed. A list, even empty, closes the write path to every origin it does not
 * name — the page's own origin excepted, which the readers of this seam always accept. The
 * `-seam.js` suffix is the exemption the import rule names (R.8), so
 * `capabilities/offline/write/write-address.ts` reaches it directly.
 */

import { Log } from "../../utils/log/index.js";

let _origins: readonly string[] | null = null;

/** The origin an entry names, or `null` when it is not an absolute `http(s)` address. */
function _originOf(entry: unknown): string | null {
    if (typeof entry !== "string") return null;
    try {
        const url = new URL(entry);
        return url.protocol === "https:" || url.protocol === "http:" ? url.origin : null;
    } catch {
        return null;
    }
}

/** The document's address, against which a relative one is resolved, as `fetch` does. */
function _pageBase(): string | undefined {
    const scope = globalThis as { document?: { baseURI?: string }; location?: { href?: string } };
    return scope.document?.baseURI ?? scope.location?.href;
}

/** The slot holding the list of write origins. All state of the seam lives here. */
export const WriteOriginsContract = {
    /**
     * Sets (or replaces) the list; `null` removes it.
     *
     * Each entry is reduced to its origin, so `"https://api.example.org/v1"` and
     * `"https://api.example.org"` say the same thing. An entry that is not an absolute `http(s)`
     * address is dropped with a warning: it could name nothing.
     *
     * @param origins - The origins the page may write to, or `null` for no list. Any other
     *   value is ignored with a warning, and the list in force stays.
     */
    set(origins: readonly string[] | null): void {
        if (origins === null) {
            _origins = null;
            return;
        }
        // Anything but a list or `null` is a mistake, and a mistake must not OPEN the write
        // path: the list in force stays.
        if (!Array.isArray(origins)) {
            Log.warn("[GeoLeaf.Sync] setWriteOrigins: expected a list or null — call ignored.");
            return;
        }
        const kept: string[] = [];
        for (const entry of origins) {
            const origin = _originOf(entry);
            if (origin === null) {
                Log.warn(
                    "[GeoLeaf.Sync] setWriteOrigins: an entry is not an absolute http(s) address and was dropped."
                );
            } else if (!kept.includes(origin)) {
                kept.push(origin);
            }
        }
        _origins = kept;
    },

    /**
     * Tells whether the page may send something to `address`: an `http(s)` address, on the page's
     * own origin or on a listed one — any origin while there is no list.
     *
     * @param address - Absolute, or relative to the document.
     * @returns `false` for an origin outside the list, and for what is not an `http(s)` address.
     */
    allows(address: string): boolean {
        try {
            const base = _pageBase();
            const { origin, protocol } = new URL(address, base);
            if (protocol !== "https:" && protocol !== "http:") return false;
            if (_origins === null || _origins.includes(origin)) return true;
            return base !== undefined && origin === new URL(base).origin;
        } catch {
            return false;
        }
    },

    /** @returns the list, each entry an origin, or `null` when the host set none. */
    _get(): readonly string[] | null {
        return _origins;
    },

    /** Test seam: remove the list. */
    _reset(): void {
        _origins = null;
    },
};
