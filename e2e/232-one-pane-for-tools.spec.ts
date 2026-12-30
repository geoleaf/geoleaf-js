/**
 * What a visitor does with the tools and the filters, on the delivered application: the tools share
 * the left pane, a route is entered in one go, a calculation that fails says so, and the filters are
 * those of the map on screen.
 *
 * No unit test sees these: each one crosses the core, a plugin that arrives on its first use and the
 * profile. The computation server is cut, never called: its answer is not what is judged here.
 */

import type { Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { armAppReadyWitness, waitAppReadyWitness } from "./helpers/boot.js";
import { serveBasemapTilesLocally } from "./helpers/basemap.js";
import type { Win } from "./helpers/page-api.js";
import { moduleConfig, REFERENCE_PROFILE, themeShowing } from "./helpers/reference-profile.js";
import { openPane, pickTheme, startTool } from "./helpers/shell.js";

test.use({ baseURL: baseURL("full"), serviceWorkers: "block" });

/** What this spec reads on the page. */
type Live = Win<{ UI: { getOpenPanel(): string | null; getOpenMapTool(): string | null } }>;

/** A map whose layers the profile filters by name, unlike the one it opens on. */
const FILTERED_THEME = (() => {
    const fields = moduleConfig("filter")["fields"] as { kind: string; layers?: string[] }[];
    return themeShowing(...(fields.find(({ kind }) => kind === "text")?.layers ?? []).slice(0, 1))
        .id;
})();

/** What the left pane shows: a panel, a tool, never both. */
const open = (page: Page): Promise<(string | null)[]> =>
    page.evaluate(() => {
        const ui = (window as Live).GeoLeaf.UI;
        return [ui.getOpenPanel(), ui.getOpenMapTool()];
    });

/** Presses the map, at a share of its width and height. */
async function pressMap(page: Page, x: number, y: number): Promise<void> {
    const box = await page.locator("canvas.maplibregl-canvas").boundingBox();
    if (!box) throw new Error("no map");
    await page.mouse.click(box.x + box.width * x, box.y + box.height * y);
}

test.beforeEach(async ({ context, page }) => {
    await serveBasemapTilesLocally(context, REFERENCE_PROFILE);
    await context.route(/valhalla/, (route) => route.abort());
    await armAppReadyWitness(page);
    await page.goto("/?lang=fr");
    await waitAppReadyWitness(page);
});

const UNREACHABLE = "Calcul impossible : pas de connexion au serveur";

test("a route is entered in one go, and an unreachable server is said on screen", async ({
    page,
}) => {
    await openPane(page, "routing.panel", "routing");
    const pick = page.locator(".gl-routing-add__pick");
    await pick.click();
    await expect(pick).toHaveText("Terminer la saisie");

    const pins = page.locator(".gl-routing-pin");
    for (const [i, x] of [0.4, 0.55, 0.7].entries()) {
        await pressMap(page, x, 0.45);
        await expect(pins).toHaveCount(i + 1);
    }
    // In travel order: the stylesheet writes the rank from it.
    await expect(pins.nth(0)).toHaveClass(/gl-routing-pin--origin/);
    await expect(pins.nth(1)).toHaveClass(/gl-routing-pin--via/);
    await expect(pins.nth(2)).toHaveClass(/gl-routing-pin--destination/);

    await pick.click();
    await expect(pick).toHaveText("Choisir sur la carte");
    await pressMap(page, 0.5, 0.7);
    await expect(pins).toHaveCount(3);

    await page.locator(".gl-routing-panel__compute").click();
    await expect(page.locator(".gl-toast", { hasText: UNREACHABLE })).toBeVisible();
});

test("the tools and the panels take each other's place, and a failed zone is said", async ({
    page,
}) => {
    const options = await startTool(page, "measure.tool");
    await expect(options).toBeVisible();
    await openPane(page, "routing.panel", "routing");
    expect(await open(page)).toEqual(["routing", null]);

    await startTool(page, "isochrone.tool");
    expect(await open(page)).toEqual([null, "isochrone.tool"]);
    await expect(page.locator(".gl-routing-panel")).toBeHidden();
    // From top to bottom beside the map, not in a row above it.
    const box = await options.boundingBox();
    expect(box && box.height > box.width).toBe(true);

    await pressMap(page, 0.6, 0.5);
    await expect(page.locator(".gl-toast", { hasText: UNREACHABLE })).toBeVisible();
});

test("the panel shows the filters of the map on screen, and applies them at once", async ({
    page,
}) => {
    await openPane(page, "filter.panel", "filters");
    const panel = page.locator(".gl-filter-panel");
    const trees = panel.locator(".gl-filter-tree--root");
    await expect(panel).toBeVisible();
    await expect(trees).toHaveCount(0);

    await pickTheme(page, FILTERED_THEME);
    await expect(trees).toHaveCount(1);
    await expect(panel.getByRole("button", { name: /Appliquer|Réinitialiser/ })).toHaveCount(0);

    await trees.locator('input[type="checkbox"]').first().check();
    await expect(panel.locator(".gl-filter-panel__status")).toHaveText(/entités sur/);
    await panel.getByRole("button", { name: "Tout effacer" }).click();
    await expect(trees.locator("input:checked")).toHaveCount(0);
});

test("the usual tabs follow the language of the interface", async ({ page }) => {
    await page.goto("/?lang=pt");
    await waitAppReadyWitness(page);
    await expect(page.locator('[data-gl-tab="observe"]')).toHaveText("Observar");
    await expect(page.locator('[data-gl-tab="share"]')).toHaveText("Partilhar");
});

test.describe("on a phone", () => {
    test.use({ viewport: { width: 390, height: 760 }, hasTouch: true });

    test("every function of a tab is on screen, whole", async ({ page }) => {
        const functions = page.locator('.gl-shell__ribbon [role="toolbar"] button:visible');
        const tabs = page.locator("[data-gl-tab]:visible");
        for (const tab of await tabs.all()) {
            await tab.click();
            await expect(functions.first()).toBeVisible();
            // Nothing is put away in a « More » list either.
            await expect(
                page.locator('.gl-shell__ribbon [data-gl-function="shell.more"]')
            ).toBeHidden();
            const cut = await functions.evaluateAll((all) =>
                all
                    .filter((el) => {
                        const box = el.getBoundingClientRect();
                        return box.left < 0 || box.right > window.innerWidth;
                    })
                    .map((el) => el.textContent)
            );
            expect(cut).toEqual([]);
        }
    });
});
