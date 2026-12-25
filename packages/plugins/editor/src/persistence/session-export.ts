/*!
 * @geoleaf-plugins/editor — Session GeoJSON export
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Tracks entities **created during the current browsing session**; exporting them as GeoJSON
 * is `session-export-file.ts`, fetched when the export is asked for — the tracking boots with
 * the editor, the file's making does not. Absorbed from `addpoi/src/session-export.ts`.
 *
 * ⚠️ **"Session" means: until reload.** Tracking is an in-memory `Set`, so an
 * F5 empties the list. The source's behaviour, kept as-is — but it must be
 * said, because the word "export" invites believing otherwise. **This is NOT a
 * safety net**: that one is `offline-ui`'s outbox export, which reads IndexedDB
 * and survives reload as well as an origin purge.
 *
 * 🛑 **WHAT IS NOT ABSORBED, AND WHY.** The source carried a second gesture,
 * `submitSessionToServer()`, with its toolbar button. It is **unreachable in
 * two independent ways**:
 *
 *   1. its button declares `profileKey: "ui.showPoiSubmit"` with
 *      `defaultVisible: false`, and `ui.showPoiSubmit` is declared in **no
 *      schema** while `ui.schema.json` is `additionalProperties: false` —
 *      writing it would fail `validate:profiles`. The button is thus **hidden
 *      by default and cannot be shown**;
 *   2. it requires `modules.addpoi.submitEndpoint`, which **only the test
 *      profile** sets.
 *
 * Porting it would have transported a capability nobody can reach — the third
 * orphan of this absorption, after `retryPendingUploads` and
 * `createFileInput`.
 */

/** Identifiers of the entities created since the page loaded. */
const _sessionIds = new Set<string>();

/**
 * Records an entity as created during this session.
 *
 * @param id - The entity's identifier, as the host carries it.
 */
export function trackSessionFeature(id: string): void {
    if (id) _sessionIds.add(id);
}

/**
 * Replaces a local identifier with the one the server assigned.
 *
 * Without this, an entity created off-network then synchronised would **drop
 * out** of the export: it would be tracked under its local identifier, which
 * the host layer no longer carries.
 *
 * @param oldId - Local identifier, as tracked.
 * @param newId - Server identifier.
 */
export function renameSessionFeature(oldId: string, newId: string): void {
    if (!_sessionIds.has(oldId)) return;
    _sessionIds.delete(oldId);
    _sessionIds.add(newId);
}

/** @returns the number of entities created during this session. */
export function sessionFeatureCount(): number {
    return _sessionIds.size;
}

/** Clears the tracking — used at plugin teardown and by the tests. */
export function resetSessionTracking(): void {
    _sessionIds.clear();
}

/**
 * Whether an entity was created during this session.
 *
 * @param id - The entity's identifier, as the host carries it.
 * @returns `true` when it is tracked.
 * @example
 * if (isSessionFeature("srv-42")) exported.push(feature);
 */
export function isSessionFeature(id: string): boolean {
    return _sessionIds.has(id);
}
