/*!
 * @geoleaf-plugins/studio — keeping the draft across a reload
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The draft is saved shortly after each change and offered back when the studio opens again.
 * Where it is saved is an adapter's business: this module only knows the {@link DraftStore}
 * contract, which the tests fulfil in memory.
 */

import type { ProfileDraft } from "../domain/draft.js";
import { type DraftSnapshot, fromSnapshot, toSnapshot } from "../domain/snapshot.js";

/** Where a draft is kept between two visits. One draft at a time. */
export interface DraftStore {
    /** The stored snapshot, or `undefined` when there is none. Rejects when storage fails. */
    read(): Promise<unknown>;
    /** Replaces the stored snapshot. */
    write(snapshot: DraftSnapshot): Promise<void>;
    /** Forgets the stored snapshot. */
    clear(): Promise<void>;
}

/**
 * Where the bytes of the data files are kept, by the key the draft records — the SHA-256 of the
 * content. Written once at import, never rewritten: the same key always names the same bytes.
 */
export interface AssetStore {
    /** The bytes under a key, or `undefined` when there are none. Rejects when storage fails. */
    get(key: string): Promise<Blob | undefined>;
    /** Keeps bytes under their key. */
    put(key: string, bytes: Blob): Promise<void>;
    /** Forgets every key not in `keep` — called when no history can refer to them any more. */
    prune(keep: ReadonlySet<string>): Promise<void>;
}

/**
 * Creates a byte store that lives as long as the page — where IndexedDB is unavailable.
 *
 * @returns The store.
 */
export function createMemoryAssetStore(): AssetStore {
    const bytes = new Map<string, Blob>();
    return {
        get: (key) => Promise.resolve(bytes.get(key)),
        put: (key, blob) => {
            bytes.set(key, blob);
            return Promise.resolve();
        },
        prune: (keep) => {
            for (const key of [...bytes.keys()]) if (!keep.has(key)) bytes.delete(key);
            return Promise.resolve();
        },
    };
}

/** Saves the draft some time after the last change, so that a burst of changes writes once. */
export interface Autosave {
    /** Records the draft to save; restarts the delay. */
    schedule(draft: ProfileDraft): void;
    /** Writes the pending draft now, if any. Resolves once written, or once a failure is reported. */
    flush(): Promise<void>;
    /** Drops any pending draft and erases the stored one. */
    forget(): Promise<void>;
    /**
     * Keeps the stored draft as it is until {@link Autosave.release}: changes are still recorded,
     * but neither the delay nor a flush writes them. Holds while a stored draft is offered back,
     * so that work done before the answer cannot overwrite it.
     */
    hold(): void;
    /**
     * Ends a hold. The pending draft is then written after the usual delay, or dropped when
     * `keepPending` is `false`.
     */
    release(keepPending: boolean): void;
}

/** Default delay between the last change and the write. */
const AUTOSAVE_DELAY_MS = 600;

/**
 * Creates the autosave of a store.
 *
 * @param store - Where the draft goes.
 * @param onError - Told when a write fails; the draft stays pending and the next change retries.
 * @param delayMs - Delay between the last change and the write.
 * @returns The autosave.
 */
export function createAutosave(
    store: DraftStore,
    onError: (error: unknown) => void,
    delayMs = AUTOSAVE_DELAY_MS
): Autosave {
    let pending: ProfileDraft | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let held = false;

    const cancelTimer = (): void => {
        if (timer !== null) clearTimeout(timer);
        timer = null;
    };
    const flush = async (): Promise<void> => {
        cancelTimer();
        const draft = pending;
        if (!draft || held) return;
        try {
            await store.write(toSnapshot(draft));
            if (pending === draft) pending = null;
        } catch (error) {
            onError(error);
        }
    };
    return {
        schedule(draft) {
            pending = draft;
            cancelTimer();
            if (!held) timer = setTimeout(() => void flush(), delayMs);
        },
        flush,
        async forget() {
            cancelTimer();
            pending = null;
            await store.clear();
        },
        hold() {
            held = true;
            cancelTimer();
        },
        release(keepPending) {
            held = false;
            if (!keepPending) pending = null;
            else if (pending) timer = setTimeout(() => void flush(), delayMs);
        },
    };
}

/**
 * Reads back the stored draft.
 *
 * @param store - Where the draft was kept.
 * @returns The draft, or `null` when there is none, when it does not pass the snapshot checks,
 *   or when storage is unavailable — a draft that cannot be restored is never half-restored.
 */
export async function restoreDraft(store: DraftStore): Promise<ProfileDraft | null> {
    try {
        const stored = await store.read();
        return stored === undefined ? null : fromSnapshot(stored);
    } catch {
        return null;
    }
}
