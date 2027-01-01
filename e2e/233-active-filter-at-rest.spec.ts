// Witness — an active filter comes to rest.
//
// The ends of the routes were redrawn at each pass of the filter, by a layer taken off the map and
// added again; the filter took it for a new layer and passed again. Ten passes a second, every
// layer of the map rewritten at each: the map flickered for as long as the filter was active. It
// showed on the maps that hold a route, and on no other: every map of every shipped profile is
// played. Profiles and themes are read from `profiles/`, none is named here.

import { baseURL } from "./helpers/base-url.js";
import { serveBasemapTilesLocally } from "./helpers/basemap.js";
import { armAppReadyWitness, waitAppReadyWitness } from "./helpers/boot.js";
import { deliverableProfiles } from "./helpers/profiles.js";
import { profileThemes } from "./helpers/reference-profile.js";
import { openPane, pickTheme } from "./helpers/shell.js";
import { expect, test } from "./helpers/test.js";

test.use({ baseURL: baseURL("full"), serviceWorkers: "block" });

/** How long the map is watched, at rest. */
const WATCHED_MS = 1500;
/** A live layer that refreshes meanwhile is judged again: a few passes, never a stream. */
const MOST_PASSES = 3;

for (const profile of deliverableProfiles()) {
    test(`« ${profile} » : zone active, chaque carte reste en place`, async ({ context, page }) => {
        // Each map is watched twice WATCHED_MS: the time allowed follows their number.
        const { themes } = profileThemes(profile);
        test.setTimeout(60_000 + themes.length * 4 * WATCHED_MS);
        await serveBasemapTilesLocally(context, profile);
        await armAppReadyWitness(page);
        await page.addInitScript((id) => {
            sessionStorage.setItem("gl-selected-profile", id);
        }, profile);
        await page.goto("/", { waitUntil: "domcontentloaded" });
        await waitAppReadyWitness(page);
        await expect(page.locator("#gl-loader")).toBeHidden({ timeout: 15_000 });

        await openPane(page, "filter.panel", "filters");
        const area = page.locator(".gl-filter-panel__proximity-control");
        await area.getByRole("button").first().click();
        const box = await page.locator("canvas.maplibregl-canvas").boundingBox();
        if (!box) throw new Error("la carte n'a pas de place à l'écran");
        await page.mouse.click(box.x + box.width * 0.6, box.y + box.height * 0.5);
        const clear = page.locator("[data-gl-action='filter-clear']");
        await expect(clear, "la zone n'est pas active").toBeVisible();

        const streams: string[] = [];
        for (const { id } of themes) {
            await pickTheme(page, id);
            await page.waitForTimeout(WATCHED_MS);
            await expect(clear, `« ${id} » : la zone n'est plus active`).toBeVisible();
            const passes = await page.evaluate(
                (ms) =>
                    new Promise<number>((resolve) => {
                        let count = 0;
                        const onPass = (): void => void count++;
                        document.addEventListener("geoleaf:filters:applied", onPass);
                        setTimeout(() => {
                            document.removeEventListener("geoleaf:filters:applied", onPass);
                            resolve(count);
                        }, ms);
                    }),
                WATCHED_MS
            );
            if (passes > MOST_PASSES) streams.push(`${id} : ${passes} passages`);
        }
        expect(streams, "le filtre tourne sans fin").toEqual([]);
    });
}
