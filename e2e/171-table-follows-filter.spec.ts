/**
 * 171 — THE TABLE SHOWS WHAT THE FILTER KEEPS
 *
 * 🛑 THE DEFECT, MEASURED ON 22/12/2026. With a filter applied, the map kept a few entities of a
 * layer and the open table still listed all of them: 145 rows before the filter, 145 under it,
 * 145 once lifted. The table did re-read its layer on `geoleaf:filters:applied` — and read the
 * whole layer again, filter or not. The rows contradicted the map.
 *
 * Asserted where the user reads it: the rows of the open table, after the user's own gesture
 * in the filter panel. A filter that keeps nothing leaves no row; lifted, the rows come back.
 * The kernel's reader (`GeoLeaf.Layers.getVisibleSubset`) is read beside the rows, so a table
 * emptied for another reason does not pass for a table that follows the filter.
 */

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { serveBasemapTilesLocally } from "./helpers/basemap.js";
import type { LayersApi, Win } from "./helpers/page-api.js";
import {
    REFERENCE_PROFILE,
    filterField,
    layerById,
    rewriteBundle,
    themeShowing,
} from "./helpers/reference-profile.js";

test.use({ baseURL: baseURL("full") });

/** What this spec calls on the page. */
type Api = LayersApi & {
    Filter: { isEnabled(): boolean };
    Layers: { getVisibleSubset(layerId: string): unknown[] | null };
    Table?: { show(): void; setLayer(layerId: string): void };
};

// The basemap is not this spec's subject: its third-party latency must not decide it.
test.beforeEach(async ({ context }) => {
    await serveBasemapTilesLocally(context, REFERENCE_PROFILE);
});

/** The text field of the profile's filter panel: the one the user types into. */
const FIELD = filterField("text");
const [SCOPED] = FIELD.layers ?? [];
if (!SCOPED) {
    throw new Error("171: le champ texte du profil de référence ne nomme plus de couche");
}
/** The layer the field judges; it must feed the table, or the spec has no rows to read. */
const LAYER = layerById(SCOPED);
if (LAYER.table?.enabled !== true) {
    throw new Error(`171: la couche « ${LAYER.id} » n'alimente plus le tableau`);
}
const THEME = themeShowing(LAYER.id);
/** A string no feature of the shipped profile carries. */
const NOTHING = "zqxw-aucune-entite-zqxw";
const WAIT_MS = 20_000;
const ROWS = ".gl-table-panel tr[data-feature-id]";

test("[table] les lignes suivent le filtre du panneau, et reviennent quand il est levé", async ({
    page,
    context,
}) => {
    const witness = await rewriteBundle(context, (bundle) => {
        bundle.themes.defaultTheme = THEME.id;
    });
    await page.goto("/");
    await expect(page.locator("#geoleaf-map")).toBeVisible({ timeout: WAIT_MS });
    await page.waitForFunction(
        (id) => {
            const w = window as Win<Api>;
            try {
                return (
                    !!document.querySelector("#gl-filter-panel") &&
                    w.GeoLeaf?.Filter?.isEnabled?.() &&
                    w.GeoLeaf.Layers.getFeatureCount(id) > 0
                );
            } catch {
                return false;
            }
        },
        LAYER.id,
        { timeout: WAIT_MS }
    );
    expect(witness.served, "le bundle du profil n'a pas été réécrit").toBeGreaterThan(0);

    // The filter panel first: opening it afterwards would close the table, and a closed table
    // does not re-read its rows.
    await page.getByRole("button", { name: "Filtres" }).first().click();
    const panel = page.locator(".gl-filter-panel.gl-is-open");
    await expect(panel).toBeVisible({ timeout: WAIT_MS });
    const input = panel.locator(`[data-gl-filter-id="${FIELD.id}"] input.gl-pill-search__input`);

    // The table is a lazy plugin: its toolbar action loads it, builds the panel and opens it.
    await page.evaluate(() => {
        document.querySelector<HTMLElement>('[data-gl-toolbar-action="table"]')?.click();
    });
    // The action builds the panel and opens it on its own time: wait for the panel, then open
    // through `show()` (`open()` is a toggle: it would close what the action opened) before choosing the layer.
    const table = page.locator(".gl-table-panel");
    await expect(table).toBeAttached({ timeout: WAIT_MS });
    await page.evaluate(() => (window as Win<Api>).GeoLeaf.Table?.show());
    await expect(table, "le tableau est ouvert").toHaveClass(/gl-is-visible/, {
        timeout: WAIT_MS,
    });
    await page.evaluate((id) => (window as Win<Api>).GeoLeaf.Table?.setLayer(id), LAYER.id);
    const rows = page.locator(ROWS);
    await expect(rows.first(), "le tableau liste la couche avant tout filtre").toBeAttached({
        timeout: WAIT_MS,
    });
    const subset = (): Promise<number | null> =>
        page.evaluate(
            (id) => (window as Win<Api>).GeoLeaf.Layers.getVisibleSubset(id)?.length ?? null,
            LAYER.id
        );
    expect(await subset(), "aucun filtre : le noyau ne tient aucun sous-ensemble").toBeNull();
    await expect(panel, "le panneau du filtre est resté ouvert").toBeVisible();

    await input.fill(NOTHING);
    await expect(rows, "🛑 le filtre ne garde rien : le tableau ne liste plus rien").toHaveCount(
        0,
        { timeout: WAIT_MS }
    );
    expect(await subset(), "le noyau tient un sous-ensemble vide").toBe(0);

    await input.fill("");
    await expect(table, "le tableau est resté ouvert sous le filtre").toHaveClass(/gl-is-visible/);
    await expect(rows.first(), "le filtre levé, les lignes reviennent").toBeAttached({
        timeout: WAIT_MS,
    });
    expect(await subset(), "le filtre levé, plus aucun sous-ensemble").toBeNull();
});
