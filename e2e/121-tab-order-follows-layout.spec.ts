// RGAA 12.8, WCAG 2.4.3: the Tab order follows the visual order. The address search, drawn top
// left over the map, is reached before the theme bars beside it and before the map's controls.
//
// WHY. The search was mounted LAST in the map's container, after the engine's canvas and its
// control corners: measured before this spec, the keyboard reached it after the themes, the map,
// the scale and the credits at the bottom — then went back up to the toolbar on the left.

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { HERE, boot } from "./helpers/surfaces.js";
import { surfaceBench } from "./helpers/reference-profile.js";

/** What the shared surfaces read of the bench profile: its layers, and a place inside it. */
const BENCH = surfaceBench();

test.use({
    baseURL: baseURL("full"),
    serviceWorkers: "block",
    permissions: ["geolocation"],
    geolocation: HERE,
});

/** Upper bound of the walk: the search, when it is in place, comes within a few stops. */
const MAX_STOPS = 120;

for (const width of [1440, 1024]) {
    test(`[a11y][tab-order] at ${width} px: the address search comes before the themes and the map`, async ({
        page,
    }) => {
        test.setTimeout(120_000);
        await page.setViewportSize({ width, height: 900 });
        await boot(page, BENCH);
        await expect(page.locator('.gl-geocoding-ctrl input[role="combobox"]')).toBeVisible({
            timeout: 15_000,
        });
        await page.evaluate(() => {
            (document.activeElement as HTMLElement | null)?.blur();
        });

        // Where each stop stands: the search, a theme bar, the map, or elsewhere.
        const order: string[] = [];
        for (let i = 0; i < MAX_STOPS; i++) {
            await page.keyboard.press("Tab");
            const where = await page.evaluate(() => {
                const a = document.activeElement;
                if (!a || a === document.body) return null;
                if (a.closest(".gl-geocoding-ctrl")) return "search";
                if (a.closest("#gl-theme-primary-container, #gl-theme-secondary-container")) {
                    return "themes";
                }
                if (a.closest("#geoleaf-map")) return "map";
                return "other";
            });
            if (where && order.at(-1) !== where) order.push(where);
            if (where === "search") break;
        }
        const search = order.indexOf("search");
        expect(search, `search never reached at ${width} px: ${order.join(" → ")}`).toBeGreaterThan(
            -1
        );
        const before = order.slice(0, search);
        expect(before, `reached before the search at ${width} px`).not.toContain("themes");
        expect(before, `reached before the search at ${width} px`).not.toContain("map");
    });
}
