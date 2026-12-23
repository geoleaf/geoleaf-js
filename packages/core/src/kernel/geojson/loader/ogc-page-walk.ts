/*!
 * @geoleaf/core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * The rules a paginated walk holds itself to, whoever started it.
 *
 * The first address of a walk is the caller's own statement. Every address after it is the
 * SERVER's word — a `next` link, a declared cursor — and a server can say anything: another
 * origin, an address already asked, or a new one for ever. Followed blindly, the first sends
 * the headers a layer declares (a key, possibly) to a host nobody named; the other two never
 * end.
 */

/** Most pages one walk asks for. A source cut by it is reported partial, never complete. */
const MAX_PAGES = 1000;

/** Most pages in a row that may carry no feature and still announce a next one. */
const MAX_EMPTY_PAGES_IN_A_ROW = 3;

/**
 * Why a cursor is not followed:
 * - `other-origin` — it names an origin that is not the walk's, or cannot be read as an address;
 * - `already-asked` — the walk already requested that address;
 * - `page-limit` — the walk asked its most pages (1000);
 * - `empty-pages` — three pages in a row carried nothing.
 */
export type CursorRefusal = "other-origin" | "already-asked" | "page-limit" | "empty-pages";

/** The judge of one walk. It keeps what the walk has asked so far. */
export interface PageWalk {
    /**
     * Judges the cursor a page rendered. Call it once per page received, after the page.
     *
     * @param cursor - The address of the page that would follow.
     * @param pageFeatures - How many features the page just received carried.
     * @returns Why the cursor must not be followed, or `null` when it may be.
     */
    refusal(cursor: string, pageFeatures: number): CursorRefusal | null;
}

/** The parsed form of an address, or `null` when it is not an absolute one. */
function _parse(url: string): URL | null {
    try {
        return new URL(url);
    } catch {
        return null;
    }
}

/**
 * Opens the judge of a walk that starts at `startUrl`.
 *
 * @param startUrl - The first address requested: its origin is the only one the walk may ask.
 * @returns The judge.
 * @example
 * const walk = createPageWalk("https://api.example/items?limit=100");
 * walk.refusal("https://api.example/items?offset=100", 100); // → null
 * walk.refusal("https://elsewhere.example/items", 100);      // → "other-origin"
 */
export function createPageWalk(startUrl: string): PageWalk {
    const start = _parse(startUrl);
    const asked = new Set<string>(start ? [start.href] : []);
    let pages = 0;
    let emptyRun = 0;

    return {
        refusal(cursor, pageFeatures) {
            pages += 1;
            emptyRun = pageFeatures > 0 ? 0 : emptyRun + 1;

            const next = _parse(cursor);
            // An opaque origin ("null") equals itself as a string: it is never a match.
            if (!start || !next || next.origin === "null" || next.origin !== start.origin) {
                return "other-origin";
            }
            if (asked.has(next.href)) return "already-asked";
            if (pages >= MAX_PAGES) return "page-limit";
            if (emptyRun >= MAX_EMPTY_PAGES_IN_A_ROW) return "empty-pages";
            asked.add(next.href);
            return null;
        },
    };
}
