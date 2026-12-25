/**
 * 150 — THE SUITE BOOTS ITS BENCH PROFILE, WHATEVER PROFILE THE DEMO OPENS ON
 *
 * The demo's default profile (`data.activeProfile` of `profiles/geoleaf.config.json`) is a product
 * decision, and it moves; half the suite reads the layers of its bench profile. The suite's `test`
 * pins the bench in the profile switcher's store before any page script (`helpers/test.js`).
 * What this spec holds, on the delivered bundle:
 *
 * - a default profile moved elsewhere does not move the suite: the bench boots;
 * - the pin writes into an EMPTY store only: a spec that sets another profile and reloads boots
 *   that profile — the pin, replayed at every load, does not put the bench back under it.
 *
 * "Another shipped profile" is derived from the profiles on disk: what is asserted is WHICH
 * profile boots, never what it draws.
 */

import type { Page } from "@playwright/test";
import { test, expect } from "./helpers/test.js";
import { REFERENCE_PROFILE, otherDeliverableProfile } from "./helpers/reference-profile.js";
import { baseURL } from "./helpers/base-url.js";
import { serveBasemapTilesLocally } from "./helpers/basemap.js";
import { armAppReadyWitness, waitAppReadyWitness } from "./helpers/boot.js";

/** The one member read here, optional: a page that has not booted has none. */
interface ConfigApi {
    Config?: { getActiveProfileId?: () => string | null };
}

// The worker blocked: the root configuration is rewritten by a route, which a request the worker
// served from its cache would not reach.
test.use({ baseURL: baseURL("full"), serviceWorkers: "block" });

const OTHER = otherDeliverableProfile();
const WAIT_MS = 30_000;

// The basemap is not this spec's subject: its third-party latency must not decide it.
test.beforeEach(async ({ context, page }) => {
    await serveBasemapTilesLocally(context, REFERENCE_PROFILE);
    await armAppReadyWitness(page);
});

/** The profile the page booted, read once the application is ready. */
async function bootedProfile(page: Page): Promise<string | null> {
    await waitAppReadyWitness(page, WAIT_MS);
    return page.evaluate(
        () =>
            (window as Window & { GeoLeaf?: ConfigApi }).GeoLeaf?.Config?.getActiveProfileId?.() ??
            null
    );
}

test("le banc démarre quand le profil par défaut de la démo en désigne un autre", async ({
    page,
    context,
}) => {
    expect(OTHER, "le profil de remplacement doit différer du banc").not.toBe(REFERENCE_PROFILE);
    let rewritten = 0;
    await context.route("**/profiles/geoleaf.config.json*", async (route) => {
        const response = await route.fetch();
        if (route.request().method() !== "GET" || response.status() !== 200) {
            await route.fulfill({ response });
            return;
        }
        const config = await response.json();
        config.data = { ...config.data, activeProfile: OTHER };
        rewritten += 1;
        await route.fulfill({ response, json: config });
    });

    await page.goto("/");

    expect(await bootedProfile(page)).toBe(REFERENCE_PROFILE);
    // Without the rewrite the bench would boot for the plain reason that it IS the default.
    expect(
        rewritten,
        "la configuration racine n'a pas été réécrite : le cas n'éprouve rien"
    ).toBeGreaterThan(0);
});

test("un profil posé par la spec puis rechargé démarre : l'épingle ne l'écrase pas", async ({
    page,
}) => {
    test.setTimeout(120_000);
    await page.goto("/");
    expect(await bootedProfile(page)).toBe(REFERENCE_PROFILE);

    await page.evaluate((id) => localStorage.setItem("gl-profile", id), OTHER);
    await page.reload();

    expect(await bootedProfile(page)).toBe(OTHER);
    expect(await page.evaluate(() => localStorage.getItem("gl-profile"))).toBe(OTHER);
});
