/*!
 * @geoleaf-plugins/studio — erasing the draft
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * What the light entry needs to erase the draft without loading the studio: the name of its
 * database, its removal, and the word to the other tabs.
 *
 * One database, and each tab its own draft in memory: a studio left open in another tab writes as
 * it leaves, which would put back what was just erased. It is told here, and closes. A tab that
 * hears nothing — frozen, or in a browser without `BroadcastChannel` — writes nothing either: its
 * store does not make again a database it has seen (`indexeddb-store.ts`).
 */

/** The studio's database. Its name is the studio's, never one the core or a plugin uses. */
export const STUDIO_DB_NAME = "geoleaf-studio";

/** The channel on which a tab tells the others that the draft was erased. */
export const STUDIO_CHANNEL = "geoleaf-studio";

/**
 * Tells the other tabs of this origin that the draft is erased. Silent without `BroadcastChannel`.
 */
export function tellForgotten(): void {
    if (typeof BroadcastChannel === "undefined") return;
    const channel = new BroadcastChannel(STUDIO_CHANNEL);
    channel.postMessage({ type: "forgotten" });
    channel.close();
}

/**
 * Listens for the erasures the other tabs make.
 *
 * @param onForgotten - Called at each one.
 * @returns Stops listening.
 */
export function onForgottenElsewhere(onForgotten: () => void): () => void {
    if (typeof BroadcastChannel === "undefined") return () => undefined;
    const channel = new BroadcastChannel(STUDIO_CHANNEL);
    channel.onmessage = ({ data }: MessageEvent<unknown>) => {
        const isForgotten = typeof data === "object" && data !== null && "type" in data;
        if (isForgotten && data.type === "forgotten") onForgotten();
    };
    return () => channel.close();
}

/**
 * Removes the studio's database: the draft, and the bytes of its data files.
 *
 * @returns Resolves once it is gone — at once where there was none, or no IndexedDB. Rejects when
 *   the browser refuses.
 */
export function deleteStudioDb(): Promise<void> {
    if (typeof indexedDB === "undefined") return Promise.resolve();
    return new Promise((resolve, reject) => {
        const request = indexedDB.deleteDatabase(STUDIO_DB_NAME);
        request.onsuccess = () => resolve();
        request.onerror = () =>
            reject(request.error ?? new Error("the studio's database could not be deleted"));
    });
}
