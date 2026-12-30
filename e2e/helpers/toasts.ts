// What the page said in its toasts, kept from its first script on: a toast leaves the screen by
// itself, so a spec that looks at it afterwards finds nothing.

import type { Page } from "@playwright/test";

import { expect } from "./test.js";

type RecordingWindow = Window & { __e2eToasts?: string[] };

/**
 * Records every toast the page shows. To be called before the page is opened.
 *
 * @param page - The page to record.
 * @returns A reader of the messages shown so far, each once per toast, in order.
 */
export async function recordToasts(page: Page): Promise<() => Promise<string[]>> {
    await page.addInitScript(() => {
        const said: string[] = [];
        (window as RecordingWindow).__e2eToasts = said;
        new MutationObserver((records) => {
            for (const record of records)
                for (const node of record.addedNodes)
                    if (node instanceof HTMLElement && node.matches(".gl-toast"))
                        said.push(node.querySelector(".gl-toast__message")?.textContent ?? "");
        }).observe(document, { childList: true, subtree: true });
    });
    return () => page.evaluate(() => (window as RecordingWindow).__e2eToasts ?? []);
}

/**
 * Waits for the notifications to leave, the mouse out of their way: the one under it stays as long
 * as it does. A toast that never leaves fails HERE.
 */
export async function toastsGone(page: Page): Promise<void> {
    await page.mouse.move(0, 0);
    await expect(page.locator(".gl-toast"), "a notification stays in the page").toHaveCount(0, {
        timeout: 20_000,
    });
}
