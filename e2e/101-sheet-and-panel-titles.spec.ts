/**
 * One title per sheet, and a long feature name readable in full — on a phone.
 *
 * ## The defects
 *
 * 1. **Title twice.** The mobile sheet has its own title, then moves the layer manager or the
 *    legend into its body with their own header: « Couches » then « COUCHES », « Légende » then
 *    « LÉGENDE ». The filter panel already hid its header there; the other two did not.
 * 2. **Legend folded in the sheet.** With `collapsedByDefault`, the legend arrived folded: a
 *    second tap to read anything.
 * 3. **Long name cut.** The side panel's title was held on one line with an ellipsis: on a phone
 *    a feature's full name was readable nowhere in the panel.
 *
 * ## What the spec demands
 *
 * At a phone's width: the Layers and Legend sheets carry their name once, as the sheet's heading;
 * the legend shows what it holds. A card opened on a long name shows it whole — no horizontal
 * overflow of the title.
 */
import type { Locator, Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { bootPage, installSignals } from "./helpers/mount.js";
import type { Win } from "./helpers/page-api.js";
import { positionInExtent } from "./helpers/reference-profile.js";
import { openPane } from "./helpers/shell.js";

/** The one member this spec calls on the page. */
interface Api {
    FeatureInfo: {
        openSidePanel(
            feature: {
                layerId: string;
                featureId: string;
                properties: Record<string, unknown>;
                geometry: { type: string };
                lngLat: { lat: number; lng: number };
                point: { x: number; y: number };
            },
            config: {
                layerId: string;
                fields: { field: string; type: string; variant?: string; label?: string }[];
            }
        ): unknown;
    };
}

/** Somewhere in the profile: the panel is opened by the façade, on no feature of the profile. */
const SOMEWHERE = positionInExtent(0.5, 0.5);

test.use({
    baseURL: baseURL("core"),
    serviceWorkers: "block",
    viewport: { width: 412, height: 915 },
});

test.beforeEach(async ({ page }) => {
    await installSignals(page);
    await bootPage(page);
    await expect(page.locator("#gl-loader")).toBeHidden({ timeout: 15_000 });
});

/** Opens the sheet of a function, and checks it says its name once: in its heading. */
async function openSheet(page: Page, fn: string, paneId: string): Promise<Locator> {
    await openPane(page, fn, paneId);
    const sheet = page.locator(".gl-shell__pane--left");
    const heading = sheet.locator(".gl-shell__pane-title");
    await expect(heading).toBeVisible();
    const name = ((await heading.textContent()) ?? "").trim();
    expect(name, "la feuille n'a pas de titre").not.toBe("");
    // Case aside: the second title was written in capitals.
    const said = sheet.getByText(name, { exact: false }).filter({ visible: true });
    const twins = (await said.allTextContents()).filter(
        (text) => text.trim().toLowerCase() === name.toLowerCase()
    );
    expect(twins, "le titre de la feuille est répété").toHaveLength(1);
    return sheet;
}

test("feuille Couches : un seul titre", async ({ page }) => {
    const sheet = await openSheet(page, "core.layers", "layers");
    await expect(sheet.locator(".gl-layer-manager")).toBeVisible();
});

test("feuille Légende : un seul titre, et la légende dépliée", async ({ page }) => {
    const sheet = await openSheet(page, "legend.panel", "legend");
    await expect(sheet.locator(".gl-map-legend")).toBeVisible();
    // One entry per layer, each folded on its own: the legend as a whole is not.
    const body = sheet.locator(".gl-map-legend__body");
    await expect(body).toBeVisible();
    await expect(body.getByRole("button").first()).toBeVisible();
});

test("panneau latéral : un nom long se lit en entier", async ({ page }) => {
    const name = 'Museo de Ángel Vicente Peñaloza "El Chacho" — maison natale et archives';
    await page.evaluate(
        ({ title, lngLat }) => {
            (window as Win<Api>).GeoLeaf.FeatureInfo.openSidePanel(
                {
                    layerId: "titles-e2e",
                    featureId: "titles-1",
                    properties: { title },
                    geometry: { type: "Point" },
                    lngLat,
                    point: { x: 0, y: 0 },
                },
                {
                    layerId: "titles-e2e",
                    fields: [{ field: "title", type: "text", variant: "title", label: "Titre" }],
                }
            );
        },
        { title: name, lngLat: SOMEWHERE }
    );
    const text = page.locator(".gl-poi-sidepanel__title-text");
    await expect(text).toBeVisible({ timeout: 10_000 });
    await expect(text).toHaveText(name);
    const overflow = await text.evaluate((el) => el.scrollWidth - el.clientWidth);
    expect(overflow, "le titre déborde : il est coupé").toBeLessThanOrEqual(1);
});
