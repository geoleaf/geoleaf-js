// RGAA 12.8, WCAG 2.4.3: the Tab order follows the visual order. The header comes first — the
// title, where the map is chosen —, then the address search, in the ribbon or at the top of the map,
// then the map and its controls.
//
// WHY. The search was mounted LAST in the map's container, after the engine's canvas and its
// control corners: measured before this spec, the keyboard reached it after the map, the scale
// and the credits at the bottom — then went back up to the controls at the top.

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

for (const width of [1440, 1024, 390]) {
    test(`[a11y][tab-order] at ${width} px: the header, then the address search, then the map`, async ({
        page,
    }) => {
        test.setTimeout(120_000);
        await page.setViewportSize({ width, height: 900 });
        await boot(page, BENCH);
        await expect(page.locator('.gl-geocoding-field input[role="combobox"]')).toBeVisible({
            timeout: 15_000,
        });
        await page.evaluate(() => {
            (document.activeElement as HTMLElement | null)?.blur();
        });

        // Where each stop stands: the header, the search, the map, or elsewhere.
        const order: string[] = [];
        for (let i = 0; i < MAX_STOPS; i++) {
            await page.keyboard.press("Tab");
            const where = await page.evaluate(() => {
                const a = document.activeElement;
                if (!a || a === document.body) return null;
                if (a.closest(".gl-geocoding-field")) return "search";
                if (a.closest(".gl-shell__header")) return "header";
                if (a.closest("#geoleaf-map")) return "map";
                return "other";
            });
            if (where && order.at(-1) !== where) order.push(where);
            if (where === "map") break;
        }
        const said = `at ${width} px: ${order.join(" → ")}`;
        expect(order, `the search is never reached ${said}`).toContain("search");
        expect(order, `the map is never reached ${said}`).toContain("map");
        expect(order.indexOf("header"), `the header comes first ${said}`).toBeLessThan(
            order.indexOf("search")
        );
        expect(order.indexOf("search"), `the search before the map ${said}`).toBeLessThan(
            order.indexOf("map")
        );
        expect(
            order.filter((where) => where === "header"),
            `the focus goes back up ${said}`
        ).toHaveLength(1);
    });
}
