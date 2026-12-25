/**
 * 190 — A REMEMBERED PROFILE THAT IS GONE DOES NOT LOCK THE APPLICATION
 *
 * The choice of the profile switcher outlives the deliverable: a profile withdrawn from it kept
 * being asked for, answered 404, and the boot stopped on its failure screen at every visit. The
 * application now opens its default profile, says so, and forgets the choice.
 *
 * 🛑 A profile that is there and cannot be REACHED is not a withdrawn one: under a 503, and off
 * the network, the choice is kept.
 */
import type { Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { armAppReadyWitness, waitAppReadyWitness } from "./helpers/boot.js";
import type { EarlyWin } from "./helpers/page-api.js";
import { otherDeliverableProfile } from "./helpers/reference-profile.js";
import { recordToasts } from "./helpers/toasts.js";

const STORE = "gl-profile";
const FAILURE = ".gl-boot-failure";
const OTHER = otherDeliverableProfile();

interface Api {
    Config?: { getActiveProfileId?: () => string | null };
}

const active = (page: Page): Promise<string | null> =>
    page.evaluate(() => (window as EarlyWin<Api>).GeoLeaf?.Config?.getActiveProfileId?.() ?? null);
const remembered = (page: Page): Promise<string | null> =>
    page.evaluate((key) => localStorage.getItem(key), STORE);

/** Remembers a profile as an earlier visit would have, once: what the page then does to it shows. */
async function remember(page: Page, id: string): Promise<void> {
    await page.addInitScript(
        ([key, value]) => {
            if (sessionStorage.getItem("e2e-armed")) return;
            sessionStorage.setItem("e2e-armed", "1");
            localStorage.setItem(key, value);
        },
        [STORE, id] as const
    );
}

test.use({ baseURL: baseURL("core"), benchProfile: false });

test.describe("profil mémorisé — sans service worker", () => {
    test.use({ serviceWorkers: "block" });

    test("retiré du livrable : le profil par défaut s'ouvre, le dit, et l'oubli est fait", async ({
        page,
    }) => {
        const said = await recordToasts(page);
        await remember(page, "e2e-withdrawn");
        await armAppReadyWitness(page);
        await page.goto("/");
        await waitAppReadyWitness(page);

        const config = (await (
            await page.request.get(`${baseURL("core")}/profiles/geoleaf.config.json`)
        ).json()) as { data?: { activeProfile?: string } };
        expect(await active(page)).toBe(config.data?.activeProfile);
        expect(await remembered(page)).toBeNull();
        await expect(page.locator(FAILURE)).toHaveCount(0);
        await expect
            .poll(said)
            .toEqual(
                expect.arrayContaining([expect.stringMatching(/n'existe plus|plus disponible/)])
            );
    });

    test("en 503 : l'écran d'échec reste, et le choix est gardé", async ({ page, context }) => {
        await context.route(`**/profiles/${OTHER}/**`, (route) =>
            route.fulfill({ status: 503, body: "" })
        );
        await remember(page, OTHER);
        await page.goto("/");
        await expect(page.locator(FAILURE)).toBeVisible({ timeout: 60_000 });
        expect(await remembered(page)).toBe(OTHER);
    });
});

test.describe("profil mémorisé — hors ligne", () => {
    test.use({ serviceWorkers: "allow" });

    test("lu au cache : le même profil s'ouvre, et le choix est gardé", async ({
        page,
        context,
    }) => {
        await remember(page, OTHER);
        await armAppReadyWitness(page);
        await page.goto("/");
        await waitAppReadyWitness(page);
        await page.waitForFunction(() => navigator.serviceWorker?.controller != null, null, {
            timeout: 45_000,
        });
        // Under the worker's control: this load is the one that fills its cache.
        await page.reload();
        await waitAppReadyWitness(page);
        expect(await active(page)).toBe(OTHER);

        await context.setOffline(true);
        await page.reload();
        await waitAppReadyWitness(page);
        expect(await active(page)).toBe(OTHER);
        expect(await remembered(page)).toBe(OTHER);
        await context.setOffline(false);
    });
});
