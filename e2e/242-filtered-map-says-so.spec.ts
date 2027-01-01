/**
 * 242 — A FILTERED MAP SAYS SO, AND « EXPORT » WRITES WHAT IS SHOWN
 *
 * Two readers were misled: one took the features a filter hid for lost ones, the panel being
 * closed; the other found « Export » dead until a row was ticked. Asserted where they look: the
 * button of the closed panel, its tab, and the file the browser saves.
 *
 * Also held on the real interface: a card left open follows its feature when the layer is written
 * again, and the panel of the legend closes with the legend.
 *
 * Target: deploy-full.
 */
import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { serveBasemapTilesLocally } from "./helpers/basemap.js";
import { bootPage, installSignals } from "./helpers/mount.js";
import type { Win } from "./helpers/page-api.js";
import {
    REFERENCE_PROFILE,
    filterField,
    layerById,
    layerFeatures,
    propertyName,
    themeShowing,
    titleProperty,
} from "./helpers/reference-profile.js";
import { openPane, pickTab, pickTheme, pressFunction } from "./helpers/shell.js";

test.use({ baseURL: baseURL("full"), serviceWorkers: "block" });

/** What this spec calls on the page. */
interface Api {
    Layers: {
        getFeatures(
            layerId: string
        ): { id?: string | number; properties: Record<string, unknown> }[];
        getVisibleSubset(layerId: string): unknown[] | null;
        patchFeature(
            layerId: string,
            id: string | number,
            patch: Record<string, unknown>,
            opts: { rerender: boolean }
        ): void;
    };
    Legend: { hideLegend(): void; isLegendVisible(): boolean };
    Table: { setLayer(layerId: string): void };
    UI: { getOpenPanel(): string | null; closePanel(id: string): void };
}

const FIELD = filterField("text");
const LAYER = layerById(FIELD.layers?.[0] ?? "");
const TITLE = titleProperty(LAYER);
const SEARCHED = String(layerFeatures(LAYER)[0]?.properties[TITLE]).split(" ")[0] ?? "";
const COUNT = ".gl-shell__count";

async function open(page: Page): Promise<void> {
    await serveBasemapTilesLocally(page.context(), REFERENCE_PROFILE);
    await installSignals(page);
    await bootPage(page);
    await pickTheme(page, themeShowing(LAYER.id).id);
    await expect
        .poll(() =>
            page.evaluate(
                (id) => (window as Win<Api>).GeoLeaf.Layers.getFeatures(id).length,
                LAYER.id
            )
        )
        .toBeGreaterThan(0);
}

async function filterBy(page: Page, text: string): Promise<void> {
    await openPane(page, "filter.panel", "filters");
    await page.locator(`[data-gl-filter-id="${FIELD.id}"] input[type="text"]`).fill(text);
}

test("🛑 a closed panel says how many filters are on, on its button or on its tab", async ({
    page,
}) => {
    await open(page);
    await filterBy(page, SEARCHED);
    const button = page.locator('.gl-shell__ribbon [data-gl-function="filter.panel"]');
    await expect(button.locator(COUNT)).toBeVisible();
    await page.evaluate(() => (window as Win<Api>).GeoLeaf.UI.closePanel("filters"));
    await expect(button).toHaveAccessibleName(/1 filtre actif/);

    const home = page.locator('[data-gl-tab][aria-selected="true"]');
    const homeId = (await home.getAttribute("data-gl-tab")) ?? "";
    await expect(home.locator(COUNT)).toHaveCount(0);
    const other = await page
        .locator('[data-gl-tab][aria-selected="false"]')
        .first()
        .getAttribute("data-gl-tab");
    await pickTab(page, other ?? "");
    await expect(page.locator(`[data-gl-tab="${homeId}"] ${COUNT}`)).toBeVisible();

    await filterBy(page, "");
    await expect(page.locator(COUNT)).toHaveCount(0);
});

test("🛑 « Export » without a ticked row writes the rows the filter keeps, under their titles", async ({
    page,
}) => {
    await open(page);
    await filterBy(page, SEARCHED);
    await expect(page.locator(COUNT).first()).toBeAttached();
    await pressFunction(page, "table.panel");
    await expect(page.locator(".gl-table-panel")).toBeVisible({ timeout: 20_000 });
    await page.evaluate((id) => (window as Win<Api>).GeoLeaf.Table.setLayer(id), LAYER.id);
    const kept = await page.evaluate(
        (id) => (window as Win<Api>).GeoLeaf.Layers.getVisibleSubset(id)?.length ?? 0,
        LAYER.id
    );
    expect(kept).toBeGreaterThan(0);
    expect(kept).toBeLessThan(layerFeatures(LAYER).length);

    await page.locator('[data-table-btn="export"]').click();
    const menu = page.locator(".gl-table-export-group.gl-is-open [role='menu']");
    await expect(menu).toHaveAccessibleName(/affichées?$/);
    const saved = page.waitForEvent("download");
    await menu.getByRole("menuitem", { name: "CSV" }).click();
    const rows = (await readFile(await (await saved).path(), "utf8")).split("\r\n");
    expect(rows).toHaveLength(kept + 1);
    for (const column of LAYER.table?.columns ?? []) {
        expect(rows[0], `the title of ${propertyName(column)}`).toContain(column.label);
    }
});

test("🛑 an open card follows its feature; the panel of the legend closes with it", async ({
    page,
}) => {
    await open(page);
    const layerId = LAYER.id;
    const id = layerFeatures(LAYER)[0]?.properties["id"];
    if (typeof id !== "string" && typeof id !== "number") throw new Error("242: no identifier");
    /** Writes the title of the first feature again, as a live layer or an edit does. */
    const rename = (value: string): Promise<void> =>
        page.evaluate(
            ({ layerId, id, patch }) =>
                (window as Win<Api>).GeoLeaf.Layers.patchFeature(layerId, id, patch, {
                    rerender: true,
                }),
            { layerId, id, patch: { [TITLE]: value } }
        );
    await rename("Avant");
    await page.evaluate(
        ({ layerId, id }) => {
            const features = (window as Win<Api>).GeoLeaf.Layers.getFeatures(layerId);
            const properties = features.find((f) => f.properties["id"] === id)?.properties;
            const detail = {
                layerId,
                featureId: id,
                properties,
                geometry: null,
                lngLat: { lat: 0, lng: 0 },
                point: { x: 0, y: 0 },
            };
            document.dispatchEvent(new CustomEvent("geoleaf:feature:click", { detail }));
        },
        { layerId, id }
    );
    const card = page.locator(".gl-poi-popup, .gl-poi-sidepanel.open").first();
    await expect(card).toContainText("Avant");
    await rename("Après");
    await expect(card).toContainText("Après");
    await expect(card).not.toContainText("Avant");

    await openPane(page, "legend.panel", "legend");
    await page.evaluate(() => (window as Win<Api>).GeoLeaf.Legend.hideLegend());
    await expect
        .poll(() => page.evaluate(() => (window as Win<Api>).GeoLeaf.UI.getOpenPanel()))
        .not.toBe("legend");
    await openPane(page, "legend.panel", "legend");
    expect(await page.evaluate(() => (window as Win<Api>).GeoLeaf.Legend.isLegendVisible())).toBe(
        true
    );
});
