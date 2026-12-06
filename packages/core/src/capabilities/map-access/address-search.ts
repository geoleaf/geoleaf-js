/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Optional address search for the keyboard pointer's "coordinates or address" field.
 *
 * The geocoding plugin is read off `GeoLeaf.Geocoding` at CALL time, never imported: the core
 * imports no plugin, and a host without the plugin keeps a field that takes coordinates.
 * Reading it at module load would freeze the answer before the plugins are mounted.
 *
 * ⚠️ `addressSearchAvailable()` is a separate question from `searchAddress()`. "No search here"
 * (say: type coordinates) and "the search found nothing" (say: no match) call for different
 * words, and an empty array cannot tell them apart. A rejection of the plugin is not caught
 * here either, for the same reason: a failure is a third answer.
 */

/** One address match, reduced to what a designated point needs. */
export interface AddressMatch {
    /** What to show. */
    readonly label: string;
    /** Latitude. */
    readonly lat: number;
    /** Longitude. */
    readonly lng: number;
}

/** The slice of the geocoding plugin read here. */
interface GeocodingLike {
    search(query: string, limit?: number): Promise<readonly unknown[]>;
}

/** Enough choices to be useful, few enough to read without scrolling. */
const MAX_MATCHES = 5;

/** The geocoding plugin, when the host has it and it exposes a search. */
function _geocoding(): GeocodingLike | undefined {
    const g = (globalThis as { GeoLeaf?: { Geocoding?: Partial<GeocodingLike> } }).GeoLeaf
        ?.Geocoding;
    return typeof g?.search === "function" ? (g as GeocodingLike) : undefined;
}

/** `true` when the host carries an address search. */
export function addressSearchAvailable(): boolean {
    return _geocoding() !== undefined;
}

/** Keeps a raw hit only when it carries a finite position: `[0, 0]` is not a default. */
function _toMatch(raw: unknown): AddressMatch | null {
    const r = raw as { label?: unknown; lat?: unknown; lng?: unknown } | null;
    if (typeof r?.lat !== "number" || typeof r.lng !== "number") return null;
    if (!Number.isFinite(r.lat) || !Number.isFinite(r.lng)) return null;
    const label = typeof r.label === "string" && r.label !== "" ? r.label : `${r.lat}, ${r.lng}`;
    return { label, lat: r.lat, lng: r.lng };
}

/**
 * Searches for an address. Resolves `[]` when there is no search here or nothing matched;
 * a failure of the plugin rejects.
 */
export async function searchAddress(query: string): Promise<readonly AddressMatch[]> {
    const g = _geocoding();
    if (!g) return [];
    const raw = await g.search(query, MAX_MATCHES);
    if (!Array.isArray(raw)) return [];
    const out: AddressMatch[] = [];
    for (const r of raw) {
        const m = _toMatch(r);
        if (m) out.push(m);
    }
    return out;
}
