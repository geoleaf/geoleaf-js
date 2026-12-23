/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * @description In-core registry seam for **forget steps** — what a plugin erases of its own when
 * the device is asked to forget its user (`GeoLeaf.Storage.forgetDevice`).
 *
 * The core knows what the core wrote: its database, its caches, its preference keys. It cannot
 * know what a plugin keeps — an identifier, a drawing saved in `localStorage`, a database of its
 * own — and reading a plugin's storage would make it depend on that plugin, which the
 * core → plugins boundary forbids. So a plugin is ASKED, the way a data plugin tells the drain
 * what to finish first (`drain-hooks-seam.ts`).
 *
 * A registry, not a slot: several plugins hold something, and each erases its own.
 */

/**
 * Erases what one plugin keeps on the device. May answer synchronously or with a promise.
 *
 * ⚠️ **Its failure never stops the others**: the caller runs every step and reports the ones
 * that threw — a step is not trusted to behave.
 */
export type ForgetStep = () => Promise<unknown> | unknown;

/** Registered steps, keyed by a stable id (e.g. `"position-share"`). Insertion order kept. */
const _steps = new Map<string, ForgetStep>();

/** In-core registry of forget steps. Read by `forgetDevice`, one pass, in order. */
export const ForgetDeviceContract = {
    /**
     * Registers (or replaces) a step under `id`; `null` unregisters it — which a plugin that
     * can be destroyed owes, or its step outlives what it was written for.
     *
     * @param id - Stable identifier of the step.
     * @param step - The step, or `null` to remove it.
     */
    register(id: string, step: ForgetStep | null): void {
        if (!id) return;
        if (step) _steps.set(id, step);
        else _steps.delete(id);
    },

    /** @returns the registered steps with their ids, in registration order. */
    _entries(): Array<[string, ForgetStep]> {
        return [..._steps.entries()];
    },

    /** Test seam: clear all registered steps. */
    _reset(): void {
        _steps.clear();
    },
};
