// @ts-check
// Walking a page with the keyboard alone, the way a keyboard user does: Tab until the element
// holds the focus. Shared by the keyboard-journey specs, which never call `element.focus()`
// nor click — a journey that reaches its target any other way proves nothing about the keyboard.

import { expect } from "@playwright/test";

/**
 * Presses Tab until `target` holds the focus, as a keyboard user walks the page.
 * @param {import('@playwright/test').Page} page
 * @param {import('@playwright/test').Locator} target
 * @param {number} [max] Tab presses allowed before the target counts as unreachable.
 * @returns {Promise<void>}
 */
export async function tabTo(page, target, max = 80) {
    // Present first: without it, `evaluate` below waits for the element until the test times
    // out, and the red says "timeout" instead of what is missing.
    await expect(target, "the element to reach is in the page").toBeAttached({ timeout: 10_000 });
    for (let i = 0; i < max; i++) {
        if (await target.evaluate((el) => el === document.activeElement)) return;
        await page.keyboard.press("Tab");
    }
    await expect(target, `not reached with ${max} Tab presses`).toBeFocused();
}

/**
 * Reaches a tab of a tab list the way the pattern asks: Tab to the list's one tab stop, then
 * the arrow key until `target` holds the focus. A roving tab list leaves its other tabs out of
 * the Tab order on purpose — `tabTo` alone would never reach them.
 * @param {import('@playwright/test').Page} page
 * @param {import('@playwright/test').Locator} target A `role="tab"` inside a `role="tablist"`.
 * @param {number} [max] Arrow presses allowed once inside the list.
 * @returns {Promise<void>}
 */
export async function tabToTab(page, target, max = 12) {
    await expect(target, "the tab to reach is in the page").toBeAttached({ timeout: 10_000 });
    const list = page.getByRole("tablist").filter({ has: target });
    for (let i = 0; i < 80; i++) {
        if (await list.evaluate((el) => el.contains(document.activeElement))) break;
        await page.keyboard.press("Tab");
    }
    for (let i = 0; i < max; i++) {
        if (await target.evaluate((el) => el === document.activeElement)) return;
        await page.keyboard.press("ArrowRight");
    }
    await expect(target, `not reached with ${max} arrow presses`).toBeFocused();
}
