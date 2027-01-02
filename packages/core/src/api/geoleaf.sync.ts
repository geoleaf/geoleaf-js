/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * @description In-core public façade `GeoLeaf.Sync` (S14 Phase B) — thin delegate to the
 * {@link SyncHandlerContract} registry seam, and to two neighbours: the pre-drain steps
 * (`drain-hooks-seam.ts`), the write session reader (`session-reader-seam.ts`) and the list of
 * write origins (`write-origins-seam.ts`).
 *
 * Data plugins that own an offline sync flow register their handler here at their own
 * `entry.ts` (e.g. editor: `GeoLeaf.Sync.registerHandler("poi", EditorSyncHandler)`); the
 * offline engine reads them back (`getHandler`, one id at a time) at replay time. This
 * inverts the former build-time coupling engine→`addpoi` (historical: that plugin merged
 * into `editor` at the S5 — the name is kept because the coupling really was with it) so
 * the engine can live in-core
 * (B3) without breaching `no-plugin-in-core`.
 *
 * Self-mounts on `globalThis.GeoLeaf.Sync` at import so a plugin can register at its own
 * eval — before the core boot completes.
 */

import { SyncHandlerContract, type SyncHandler } from "../kernel/shared/sync-handler-seam.js";
import { DrainHooksContract, type BeforeDrainStep } from "../kernel/shared/drain-hooks-seam.js";
import { SessionReaderContract, type SessionReader } from "../kernel/shared/session-reader-seam.js";
import { WriteOriginsContract } from "../kernel/shared/write-origins-seam.js";
import { ensureGeoLeaf } from "../utils/general/geoleaf-global.js";

/**
 * Public façade — mounted on `GeoLeaf.Sync`; all state lives in the seams it delegates to
 * (`SyncHandlerContract`, `DrainHooksContract`, `SessionReaderContract`, `WriteOriginsContract`).
 */
export const Sync = {
    /** Register (or replace) an offline sync handler under a stable id (e.g. `"poi"`). */
    registerHandler(id: string, handler: SyncHandler): void {
        SyncHandlerContract.registerHandler(id, handler);
    },
    /** @returns the handler registered under `id`, or `undefined`. */
    getHandler(id: string): SyncHandler | undefined {
        return SyncHandlerContract.getHandler(id);
    },
    /**
     * Registers a step to run BEFORE each outbox drain; `null` removes it.
     *
     * 🛑 A different registry from {@link Sync.registerHandler}, and the distinction is
     * the point: a handler DRIVES a replay (its `processSyncQueue` calls the drain), a
     * step must FINISH before one. Iterating handlers inside the drain would be
     * re-entrance by construction.
     *
     * The step is awaited under the drain's own lock, so a drain triggered while it runs
     * cannot overtake it. ⚠️ Its failure is logged and the drain proceeds — a photo that
     * cannot be uploaded is a photo still waiting, not a reason to hold every other
     * capture hostage.
     *
     * @param id - Stable identifier, e.g. `"editor:images"`.
     * @param step - The step, or `null` to unregister — which a plugin's `destroy` owes.
     * @example
     * GeoLeaf?.Sync?.registerBeforeDrain?.("editor:images", () => Promise.resolve());
     */
    registerBeforeDrain(id: string, step: BeforeDrainStep | null): void {
        DrainHooksContract.register(id, step);
    },
    /**
     * Registers the reader of the write session, which `Storage.preflight()` reports; `null`
     * removes it.
     *
     * The core authenticates nothing, so it cannot know whether captures made off-network will
     * reach the server: the one holding the token tells it. The connector registers its own
     * when it manages the session (`auth.endpoint`); a host that hands its own token over
     * (`getToken`) is the only one who knows its expiry, and registers here to say it.
     *
     * One slot: the last registration wins. The reader must not renew the session — a check
     * made before leaving writes nothing. It is bounded in time: a reader that throws, or does
     * not answer within two seconds, leaves `session` at `null` without holding up the check.
     *
     * @param reader - Answers `{ state, expiresAt }`, or `null` when it cannot say; synchronously
     *   or with a promise. `null` unregisters.
     * @example
     * GeoLeaf?.Sync?.registerSessionReader?.(() => ({ state: "valid", expiresAt: null }));
     */
    registerSessionReader(reader: SessionReader | null): void {
        SessionReaderContract.register(reader);
    },
    /**
     * Lists the origins this page may send its captures to; `null` removes the list.
     *
     * A layer's write address comes from the profile, which is data. The host is the one that
     * knows which servers its page writes to, and says it here, in code: a profile cannot set
     * or widen this list.
     *
     * Without a list (the default) every origin a profile names is written to, and the first
     * write that leaves the page's own origin is said once in the log. With a list — even an
     * empty one — a layer whose write address is on an origin outside it is not writable: its
     * captures are kept and set aside, never sent. The page's own origin is always accepted.
     *
     * The plugins that send something of the user's elsewhere ask the same list through
     * {@link Sync.isWriteOriginAllowed}: the editor for a direct write (`api.baseUrl`) and for a
     * photo (`uploadEndpoint`), the print for its server-side render (`serverEndpoint`), the
     * position sharing for its `http` transport (`endpoint`).
     *
     * The list is replaced as a whole. Each entry is reduced to its origin; one that is not an
     * absolute `http(s)` address is dropped with a warning.
     *
     * @param origins - The origins written to, e.g. `["https://api.example.org"]`, or `null`.
     * @example
     * GeoLeaf?.Sync?.setWriteOrigins?.(["https://api.example.org"]);
     */
    setWriteOrigins(origins: readonly string[] | null): void {
        WriteOriginsContract.set(origins);
    },
    /**
     * Tells whether the page may send something to an address, by the list of
     * {@link Sync.setWriteOrigins}. For a plugin about to send a user's data to an address a
     * profile gave it.
     *
     * Only the origin is judged. Without a list, every `http(s)` address is allowed.
     *
     * @param address - The address, absolute or relative to the document.
     * @returns `true` when its origin is the page's own or is listed; `false` for an origin
     *   outside the list, and for what is not an `http(s)` address.
     * @example
     * GeoLeaf?.Sync?.isWriteOriginAllowed?.("https://api.example.org/photos");
     */
    isWriteOriginAllowed(address: string): boolean {
        return WriteOriginsContract.allows(address);
    },
    // BREAKING (3.1.0, 25/08/2026, pre-adoption window of VERSIONING_POLICY.md): the
    // plural accessor `getHandlers()` was removed from this façade and from the seam. It was
    // introspection-only — the replay path resolves handlers one at a time via `getHandler` —
    // its ten call sites all lived under __tests__/ with the member as their own oracle, the
    // one measured consumer manifest never named it, and keeping it pinned a registration-
    // order promise nothing needed. Registration and by-id lookup are the whole contract.
};

// Self-mount at import (present at boot, before any plugin evaluates). No cast: `Sync` is
// declared on `GeoLeafGlobal` — it used to land in the `unknown` tail, which is
// why this line carried an `as unknown as typeof _gl.Sync` that asserted nothing.
const _gl = ensureGeoLeaf();
_gl.Sync = Sync;
