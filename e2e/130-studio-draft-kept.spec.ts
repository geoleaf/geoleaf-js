/**
 * 130 — A DRAFT SAVED IN THE BROWSER IS NEVER LOST WITHOUT THE AUTHOR SAYING SO
 *
 * The studio saves the draft in IndexedDB and offers it back at the next opening. Two ways lost
 * it without a word, and only a real engine with a real store shows them:
 * - a resumed draft has no undo history yet: « Nouveau » replaced it without asking;
 * - work done while the offer was still on screen overwrote the stored draft, so that the next
 *   « Reprendre » gave back the new work and not the draft offered.
 *
 * The page is reloaded in the same context: IndexedDB lives as long as the context, which is what
 * a reload keeps.
 *
 * ⚠️ WORKSTATION VARIANT ONLY — see `helpers/studio-workstation.js`.
 */

import type { Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import type { Win } from "./helpers/page-api.js";
import {
    NO_STUDIO,
    hasStudio,
    openStudio,
    serveWorkstation,
    waitForMap,
} from "./helpers/studio-workstation.js";

const ORIGIN = "https://studio-draft.geoleaf.test";
/** The layer of the draft, and the one added while the offer stands: ids of no profile. */
const DRAFT_LAYER = "croquis";
const LATER_LAYER = "neuve";

test.skip(!hasStudio, NO_STUDIO);
test.use({ serviceWorkers: "block", locale: "fr-FR" });

/** The one member of the studio this spec calls. */
interface StudioApi {
    Studio: { close(): unknown };
}

/** Adds a layer by the layers tab. */
async function addLayer(page: Page, id: string): Promise<void> {
    const bars = page.locator(".gl-studio-tabbar");
    await bars.nth(0).locator('[role="tab"]').filter({ hasText: "layers" }).first().click();
    await bars.nth(1).locator('[role="tab"][aria-label="Ajouter une couche"]').click();
    await page.fill("#gl-studio-new-layer", id);
    await page.locator("#gl-studio-new-layer").press("Enter");
    await expect(bars.nth(1).locator('[role="tab"]').filter({ hasText: id })).toHaveCount(1);
}

/** The layers of the draft on screen, read from the layers tab bar. */
async function layersShown(page: Page): Promise<string[]> {
    const bars = page.locator(".gl-studio-tabbar");
    await bars.nth(0).locator('[role="tab"]').filter({ hasText: "layers" }).first().click();
    const names = await bars.nth(1).locator('[role="tab"]').allInnerTexts();
    return names
        .map((n) => n.replace(/[•\s]+$/u, "").trim())
        .filter((n) => n && n !== "Couches" && !n.startsWith("+"));
}

/** Reloads, reopens the studio, and waits for the offer of the stored draft. */
async function reloadToOffer(page: Page): Promise<void> {
    // Closing writes the draft; reloading then finds it.
    await page.evaluate(() => (globalThis as Win<StudioApi>).GeoLeaf.Studio.close());
    await page.reload();
    await waitForMap(page);
    await openStudio(page);
    await expect(page.getByRole("button", { name: "Reprendre ce brouillon" })).toBeVisible();
}

test.beforeEach(async ({ page, context }) => {
    await serveWorkstation(context, ORIGIN, () => null);
    await page.goto(`${ORIGIN}/index.html`);
    await waitForMap(page);
    await openStudio(page);
    await addLayer(page, DRAFT_LAYER);
});

test("« Nouveau » after « Reprendre » asks before replacing the resumed draft", async ({
    page,
}) => {
    await reloadToOffer(page);
    await page.getByRole("button", { name: "Reprendre ce brouillon" }).click();
    expect(await layersShown(page)).toEqual([DRAFT_LAYER]);

    await page.getByRole("button", { name: "Nouveau", exact: true }).click();
    const confirm = page.getByRole("alertdialog");
    await expect(confirm).toBeVisible();
    await confirm.getByRole("button", { name: "Garder le brouillon" }).click();
    expect(await layersShown(page)).toEqual([DRAFT_LAYER]);
});

test("work done while the offer stands never overwrites the draft offered", async ({ page }) => {
    await reloadToOffer(page);
    // The offer is left unanswered; the author works on the new profile meanwhile.
    await addLayer(page, LATER_LAYER);
    await page.waitForTimeout(1_500);
    await reloadToOffer(page);
    await page.getByRole("button", { name: "Reprendre ce brouillon" }).click();
    expect(await layersShown(page)).toEqual([DRAFT_LAYER]);
});
