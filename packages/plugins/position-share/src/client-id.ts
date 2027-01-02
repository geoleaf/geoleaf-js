/*!
 * @geoleaf-plugins/position-share — Stable client identifier
 *
 * Mints, persists and returns the identifier that labels every sample this browser emits.
 * Without it the backend cannot tell one field worker's trail from another's — which is also
 * what makes the value personal data: it is the join key between a person and a track. Hence
 * its two limits: it is replaced once it has lived its time (thirty days, unless the host's code
 * says otherwise), and forgetting it tells whoever was sending under it.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

import { DEFAULT_CLIENT_ID_LIFETIME_MS, getHostSettings } from "./host-settings.js";

const STORAGE_KEY = "geoleaf.position-share.clientId";
/** When the stored identifier was minted, epoch milliseconds — kept beside it. */
const MINTED_AT_KEY = "geoleaf.position-share.clientIdMintedAt";

// `loc:` is this repository's prefix for locally-minted identifiers — the same one the core's
// offline queue uses for records that have no server identity yet. Keeping it here means a
// backend reading both surfaces can tell at a glance that the value was minted by a browser
// and is not a server key.
const PREFIX = "loc:";

let _cached: string | null = null;
/** When `_cached` was minted — what its age is counted from. */
let _mintedAt = 0;
const _clearedListeners = new Set<() => void>();

/** A fresh identifier. Falls back when `crypto.randomUUID` is absent. */
function mint(): string {
    const uuid =
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
            ? crypto.randomUUID()
            : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    return PREFIX + uuid;
}

/** How long an identifier lives: what the host's code set, else thirty days. */
function _lifetime(): number {
    return getHostSettings().clientIdLifetimeMs ?? DEFAULT_CLIENT_ID_LIFETIME_MS;
}

/** Keeps the identifier and its date. Never fatal: a private-browsing mode throws on `setItem`. */
function _persist(id: string, mintedAt: number): void {
    try {
        localStorage.setItem(STORAGE_KEY, id);
        localStorage.setItem(MINTED_AT_KEY, String(mintedAt));
    } catch {
        // Non-fatal, deliberately: a session that emits under an identifier of its own is far
        // better than one that cannot emit at all.
    }
}

/** Reads the stored identifier into the cache, with a date that can be believed. */
function _load(now: number): void {
    let stored: string | null = null;
    let rawDate: string | null = null;
    try {
        stored = localStorage.getItem(STORAGE_KEY);
        rawDate = localStorage.getItem(MINTED_AT_KEY);
    } catch {
        // Storage unreadable — the caller mints a per-session identifier.
    }
    if (!stored) return;
    const date = rawDate === null ? Number.NaN : Number(rawDate);
    _cached = stored;
    if (Number.isFinite(date) && date > 0 && date <= now) {
        _mintedAt = date;
        return;
    }
    // No date (an identifier kept by a version that had none), or one that is not a past moment:
    // its time starts now. A date in the future would otherwise keep the identifier for ever.
    _mintedAt = now;
    _persist(stored, now);
}

/**
 * Returns the identifier that labels every sample this browser emits, minting and persisting
 * it on first call.
 *
 * It survives reloads BY DESIGN — without it the backend cannot tell one field worker's
 * trail from another's, and every sample would look like a new device. That persistence is
 * also what makes it personal data: it is the join key between a person and a track.
 *
 * It does not last for ever: once it is thirty days old — or the duration the host's code gave
 * to `GeoLeaf.PositionShare.configure({ clientIdLifetimeMs })` —, this call mints a new one and
 * forgets the old. An emitter that runs across that moment sends its next sample under the new
 * identifier. The age is read from the browser's clock and from a date kept beside the
 * identifier; an identifier stored without a date starts its time at the first read.
 *
 * Storage failures are not fatal. Private-browsing modes throw on `setItem`, and a session
 * that emits under a fresh identifier is far better than one that cannot emit at all.
 *
 * @returns The current identifier, prefixed `loc:`.
 *
 * @example
 * ```ts
 * const id = getClientId();
 * // → "loc:3f2504e0-4f89-11d3-9a0c-0305e82c3301"
 * ```
 */
export function getClientId(): string {
    const now = Date.now();
    if (!_cached) _load(now);
    if (_cached && now - _mintedAt < _lifetime()) return _cached;

    const minted = mint();
    _cached = minted;
    _mintedAt = now;
    _persist(minted, now);
    return minted;
}

/**
 * Forgets this browser's identifier: clears the in-memory cache and removes it, and its date,
 * from storage, so the next {@link getClientId} mints a fresh one.
 *
 * This is the primitive an integrator needs to honour a right-to-erasure request
 * (RGPD art. 17) or apply a retention limit (art. 5-1-e): the identifier is personal
 * data — the join key between a person and a track (see {@link getClientId}). Without
 * it, a stored identifier could not be cleared through the plugin's own surface.
 *
 * An emitter that was sending under the identifier STOPS (reason `identifier-cleared`): left
 * running, its next sample would mint a new identifier and carry on the track the person just
 * asked to forget. An emitter whose profile sends no identifier (`sendClientId: false`) is left
 * running.
 *
 * Storage failures are swallowed, like in {@link getClientId}: a private-browsing mode
 * that throws on `removeItem` must not turn a forget into an exception — the in-memory
 * cache is cleared regardless.
 */
export function clearClientId(): void {
    try {
        eraseClientId();
    } catch {
        // Storage unwritable — the in-memory cache is cleared regardless.
    }
}

/**
 * Forgets the identifier as {@link clearClientId} does, and says it when it stayed on the device —
 * what « forget this device » has to report.
 *
 * An erasure the browser refuses is thrown; the cache is cleared and the listeners are called
 *   all the same.
 */
export function eraseClientId(): void {
    _cached = null;
    _mintedAt = 0;
    try {
        localStorage.removeItem(STORAGE_KEY);
        localStorage.removeItem(MINTED_AT_KEY);
    } finally {
        for (const listener of [..._clearedListeners]) listener();
    }
}

/**
 * Calls `listener` each time the identifier is forgotten — how the emitter learns that what it
 * was sending under is gone.
 *
 * @param listener - Called after the identifier is cleared.
 * @returns A function that removes the listener.
 */
export function onClientIdCleared(listener: () => void): () => void {
    _clearedListeners.add(listener);
    return () => {
        _clearedListeners.delete(listener);
    };
}
