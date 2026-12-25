// `GeoLeaf.mount()` in a spec — shared by the two remount specs (`71-mount-remount`,
// `75-remount-plugins`).
//
// The page boots as it always does: `init.js` calls `GeoLeaf.boot()`, nothing served is
// rewritten. A spec then takes that application over with `mountAndWait()`, which exercises
// `boot() → unmount` on the way, and keeps the handle on `window.__glHandle`.

import type { Page } from "@playwright/test";
import type { Win } from "./page-api.js";
import { expect } from "./test.js";

/** The handle `GeoLeaf.mount()` returns, reduced to what these helpers drive. */
interface MountHandle {
    ready: Promise<unknown>;
    unmount(): Promise<void>;
}

/** `window` as these helpers leave it: the signals counted, the handle kept. */
type MountWin = Win<{ mount(id: string): MountHandle }> & {
    __glReady: number;
    __glAborted: string[];
    __glHandle: MountHandle;
};

/** The id of the map container of the deployed application. */
export const MAP_ID = "geoleaf-map";

/** How long a boot may take before a spec gives up on it. */
export const BOOT_TIMEOUT = 60_000;

/**
 * Counts `geoleaf:app:ready` (`window.__glReady`) and records every `geoleaf:boot:aborted`
 * reason (`window.__glAborted`). To install before the page loads.
 *
 * @param page
 */
export async function installSignals(page: Page): Promise<void> {
    await page.addInitScript(() => {
        Object.assign(window, { __glReady: 0, __glAborted: [] });
        document.addEventListener("geoleaf:app:ready", () => {
            (window as MountWin).__glReady++;
        });
        document.addEventListener("geoleaf:boot:aborted", (e) => {
            (window as MountWin).__glAborted.push(
                String((e as CustomEvent<{ reason?: unknown } | null>).detail?.reason)
            );
        });
    });
}

/**
 * Loads the page and waits for the application `init.js` booted.
 *
 * @param page
 */
export async function bootPage(page: Page): Promise<void> {
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => (window as MountWin).__glReady >= 1, null, {
        timeout: BOOT_TIMEOUT,
    });
}

/**
 * `GeoLeaf.mount()`, awaited to `ready`; the handle stays on `window.__glHandle`. A `ready` that
 * never settles is NAMED here rather than left to the test timeout: it is what a registry left
 * initialised by the previous unmount produces — the next boot starts no module.
 *
 * @param page
 */
export async function mountAndWait(page: Page): Promise<void> {
    const outcome = await page.evaluate(async (id) => {
        const handle = (window as MountWin).GeoLeaf.mount(id);
        Object.assign(window, { __glHandle: handle });
        const timeout = new Promise<string>((resolve) =>
            setTimeout(() => resolve("never settled"), 45_000)
        );
        return Promise.race([
            handle.ready.then(
                () => "ready",
                (e: { name?: string; reason?: string }) => `rejected: ${e.name} ${e.reason}`
            ),
            timeout,
        ]);
    }, MAP_ID);
    expect(outcome, "the mounted application's `ready`").toBe("ready");
}

/**
 * `unmount()` on the handle `mountAndWait()` kept, awaited.
 *
 * @param page
 */
export async function unmount(page: Page): Promise<void> {
    await page.evaluate(() => (window as MountWin).__glHandle.unmount());
}
