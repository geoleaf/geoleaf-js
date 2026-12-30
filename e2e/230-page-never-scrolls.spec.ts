/**
 * 230 — THE PAGE NEVER SCROLLS: WHAT IS TOO TALL SCROLLS IN ITS OWN PANE
 *
 * The cache pane holds dozens of texts for screen readers alone, laid out of the flow. Nothing in
 * the pane held them: they stretched the page by twice its height. Scrolling to the button at the
 * foot of the pane then slid the whole application off the screen, and left it grey.
 */
import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { bootMapUntilLoaded } from "./helpers/boot.js";
import { pressFunction } from "./helpers/shell.js";

test.use({ baseURL: baseURL("full"), serviceWorkers: "block" });

const PANES = [
    "offline-ui.cache",
    "core.layers",
    "legend.panel",
    "filter.panel",
    "map-access.list",
];

for (const viewport of [
    { width: 1440, height: 900 },
    { width: 390, height: 844 },
]) {
    test(`no pane stretches the page at ${viewport.width} px`, async ({ page }) => {
        await page.setViewportSize(viewport);
        await bootMapUntilLoaded(page);
        const excess = (): Promise<number[]> =>
            page.evaluate(() => {
                const { scrollHeight, clientHeight, scrollWidth, clientWidth } =
                    document.documentElement;
                return [scrollHeight - clientHeight, scrollWidth - clientWidth];
            });
        for (const id of PANES) {
            await pressFunction(page, id);
            await expect(page.locator(".gl-shell__pane-title:visible")).not.toHaveText("");
            expect(await excess(), `${id}: the page is larger than the screen`).toEqual([0, 0]);
        }
        await pressFunction(page, "offline-ui.cache");
        // The list of layers fills after its pane, and the hidden texts are in it.
        const layers = page.locator('[id^="geoleaf-cache-layer-"]');
        await expect.poll(() => layers.count()).toBeGreaterThan(5);
        await layers.last().scrollIntoViewIfNeeded();
        await page.locator("#gl-cache-download").scrollIntoViewIfNeeded();
        expect(await excess(), "the page is larger than the screen").toEqual([0, 0]);
        await expect(page.locator(".gl-shell__header")).toBeInViewport();
    });
}
