/**
 * 146 — THE ELEVATION PROFILE OF A CIRCUIT, from its card to the point on the map.
 *
 * Everything here is the shipped application's: the demonstration circuit, the button its profile
 * declares, the card the core draws, the panel the plugin fetches. Only the elevation is the
 * spec's own — one hill, repeated — so that no third party decides the verdict.
 *
 * Target: deploy-coverage (port 8769).
 */
import type { Locator, Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { openPane } from "./helpers/shell.js";
import { serveBasemapTilesLocally } from "./helpers/basemap.js";
import { registerCoverageCollection } from "./helpers/coverage.js";
import { bootPage, installSignals } from "./helpers/mount.js";
import { recordRequests } from "./helpers/offline.js";
import {
    cardButton,
    clickCircuit,
    isElevationTile,
    serveElevationLocally,
    showCircuit,
} from "./helpers/circuit.js";
import type { CoreMapApi, Win } from "./helpers/page-api.js";
import {
    REFERENCE_PROFILE,
    layerById,
    layerFeatures,
    lineKm,
    referenceCircuit,
} from "./helpers/reference-profile.js";
import { toastsGone } from "./helpers/toasts.js";

test.use({ baseURL: baseURL("coverage"), serviceWorkers: "block" });

// These scenarios run on the instrumented variant: what they execute of the shipped bundle is
// counted with the boot's, like the table, feature-info and geocoding specs.
registerCoverageCollection(test, "elevation-profile");

const OPEN = "elevation-profile.open";

/**
 * The circuit of the reference profile: its layer of lines, the name of its first line, and a
 * theme that shows it with no surface under it.
 */
const CIRCUIT = referenceCircuit();
/** The first line of the circuit's layer, as the profile's file carries it. */
const [FIRST] = layerFeatures(layerById(CIRCUIT.layer));
if (!FIRST) throw new Error("the circuit layer carries no feature");

/**
 * The lengths the panel may print for the circuit: its length to the tenth of a kilometre, two
 * tenths under to one tenth over, as the panel writes them.
 */
const LENGTHS = [-2, -1, 0, 1].map((tenths) =>
    ((Math.round(lineKm(FIRST) * 10) + tenths) / 10).toFixed(1).replace(".", ",")
);
const SIDE = ".gl-poi-sidepanel";

/** The panel of the elevation profile, once shown. */
const panelOf = (page: Page): Locator =>
    page.locator(".gl-shell__pane--bottom .gl-elevation-profile:visible");

/** Expects the curve of the circuit, with its name and its figures. */
async function expectCurve(page: Page): Promise<void> {
    const panel = panelOf(page);
    await expect(panel.getByRole("slider")).toBeVisible({ timeout: 20_000 });
    await expect(panel).toContainText(CIRCUIT.title);
    await expect(panel).toContainText("Altitudes :");
    // The length of its path: the figures are the circuit's, not those of a line drawn by default.
    await expect(panel).toContainText(new RegExp(`(?:${LENGTHS.join("|")})\\skm`));
}

test.beforeEach(async ({ context, page }) => {
    await serveBasemapTilesLocally(context, REFERENCE_PROFILE);
    await serveElevationLocally(context);
    await installSignals(page);
});

test.describe("on a wide screen", () => {
    test.use({ viewport: { width: 1440, height: 900 } });

    test("from the popup: the curve, its credit, and only tile addresses leave", async ({
        page,
        context,
    }) => {
        await bootPage(page);
        await showCircuit(page, CIRCUIT);
        await clickCircuit(page, CIRCUIT);
        const own = new URL(page.url()).origin;
        const sent = recordRequests(context);
        await expect(cardButton(page, OPEN)).toHaveText("Profil");
        await cardButton(page, OPEN).click();
        await expectCurve(page);
        sent.stop();

        // The popup pointed at a place the map has left.
        await expect(page.locator(".gl-fi-popup-ml")).toHaveCount(0);
        const elevation = sent.urls.filter(isElevationTile);
        expect(elevation.length, "no elevation tile was read").toBeGreaterThan(0);
        // A tile address and nothing after it: neither the line nor its name is sent to the host.
        for (const url of elevation) expect(url).toMatch(/\/\d+\/\d+\/\d+\.(png|webp)$/);
        const elsewhere = sent.urls.filter(
            (url) => /^https?:/.test(url) && !url.startsWith(own) && !isElevationTile(url)
        );
        expect(elsewhere.filter((url) => !/\/\d+\/\d+\/\d+/.test(url))).toEqual([]);
    });

    test("the arrow keys move along the curve, and the point along the circuit", async ({
        page,
    }) => {
        await bootPage(page);
        await showCircuit(page, CIRCUIT);
        await clickCircuit(page, CIRCUIT);
        await cardButton(page, OPEN).click();
        await expectCurve(page);

        const slider = panelOf(page).getByRole("slider");
        const marker = page.locator(".gl-ep-marker");
        await slider.focus();
        await page.keyboard.press("Home");
        await expect(slider).toHaveAttribute("aria-valuenow", "0");
        await expect(marker).toBeAttached();
        // The map frames the circuit first: the point only moves by the key once it stands still.
        const place = () => marker.evaluate((el) => (el as HTMLElement).style.transform);
        await page.waitForFunction(
            () => !(window as Win<CoreMapApi>).GeoLeaf.Core.getMap().getNativeMap().isMoving()
        );
        const start = await place();
        for (let i = 0; i < 5; i++) await page.keyboard.press("PageUp");
        expect(Number(await slider.getAttribute("aria-valuenow"))).toBeGreaterThan(0);
        await expect(slider).toHaveAttribute("aria-valuetext", /depuis le départ, altitude .+\sm/);
        await expect.poll(place).not.toBe(start);

        // Escape closes it, and takes the point away with it.
        await page.keyboard.press("Escape");
        await expect(panelOf(page)).toHaveCount(0);
        await expect(marker).toHaveCount(0);
    });

    test("from the side panel, which stays; the table gives its place", async ({ page }) => {
        await bootPage(page);
        await showCircuit(page, CIRCUIT);
        // The table is fetched, then built, by the first press of its button.
        await openPane(page, "table.panel", "table");
        const table = page.locator(".gl-table-panel");
        await expect(table).toBeVisible({ timeout: 20_000 });
        // The open table lifts the notifications to the middle of the map, where the circuit is
        // clicked: this variant says at boot that it cannot read a layer.
        await toastsGone(page);

        await clickCircuit(page, CIRCUIT);
        await page.locator(".gl-fi-popup-ml .gl-poi-popup__link").click();
        await cardButton(page, OPEN, SIDE).click();
        await expectCurve(page);
        await expect(table).toBeHidden();
        await expect(page.locator(SIDE)).toBeVisible();
    });
});

test.describe("on a phone", () => {
    test.use({ viewport: { width: 390, height: 844 } });

    test("the card leaves for the curve, and comes back when it closes", async ({ page }) => {
        await bootPage(page);
        await showCircuit(page, CIRCUIT);
        await clickCircuit(page, CIRCUIT);
        await page.locator(".gl-fi-popup-ml .gl-poi-popup__link").click();
        await expect(cardButton(page, OPEN, SIDE)).toBeVisible({ timeout: 10_000 });
        await cardButton(page, OPEN, SIDE).click();
        await expectCurve(page);
        await expect(cardButton(page, OPEN, SIDE)).toBeHidden();

        await page.locator('.gl-shell__pane--bottom [data-gl-function="shell.close"]').click();
        await expect(panelOf(page)).toHaveCount(0);
        await expect(cardButton(page, OPEN, SIDE)).toBeVisible({ timeout: 10_000 });
        await expect(page.locator(SIDE)).toContainText(CIRCUIT.title);
    });
});
