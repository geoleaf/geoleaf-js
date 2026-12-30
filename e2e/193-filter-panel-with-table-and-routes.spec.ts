/**
 * 193 — THE FILTER PANEL: ITS BUTTONS IN REACH, ITS EFFECT ON THE ROUTE MARKERS
 *
 * With the table open, the foot of the filter panel went under it: « Apply » could not be
 * clicked. And a filter that hid the trails left their start and end markers on the map.
 */
import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { serveBasemapTilesLocally } from "./helpers/basemap.js";
import { armAppReadyWitness, waitAppReadyWitness } from "./helpers/boot.js";
import type { CoreMapApi, Win } from "./helpers/page-api.js";
import {
    REFERENCE_PROFILE,
    filterField,
    layerById,
    moduleConfig,
    rewriteBundle,
    themeShowing,
} from "./helpers/reference-profile.js";
import { openPane, pressFunction } from "./helpers/shell.js";

test.use({
    baseURL: baseURL("full"),
    serviceWorkers: "block",
    viewport: { width: 1440, height: 700 },
});

const FIELD = filterField("text");

test.beforeEach(async ({ context }) => {
    await serveBasemapTilesLocally(context, REFERENCE_PROFILE);
});

test("tableau ouvert, le dernier filtre du panneau reçoit le clic", async ({ page }) => {
    await armAppReadyWitness(page);
    await page.goto("/");
    await waitAppReadyWitness(page);
    await openPane(page, "filter.panel", "filters");
    await pressFunction(page, "table.panel");
    await expect(page.locator(".gl-table-panel")).toBeVisible({
        timeout: 20_000,
    });
    // `click` refuses a target another element covers: the reach is what it asserts.
    const last = page.locator("#gl-filter-panel :is(button, summary, input):visible").last();
    await last.click({ timeout: 5_000 });
});

test("un filtre qui masque les tracés masque aussi leurs départs et arrivées", async ({
    page,
    context,
}) => {
    const decorated = moduleConfig("route")["layers"];
    const [id = ""] = Object.keys(decorated as Record<string, unknown>);
    const layer = layerById(id);
    const witness = await rewriteBundle(context, (bundle) => {
        bundle.themes.defaultTheme = themeShowing(layer.id).id;
        const fields = bundle.modules["filter"]?.["fields"] as { id: string }[];
        for (const field of fields)
            if (field.id === FIELD.id)
                Object.assign(field, {
                    layers: [layer.id],
                    searchFields: [layer.attributes?.titleField],
                });
    });
    await armAppReadyWitness(page);
    await page.goto("/");
    await waitAppReadyWitness(page);
    expect(witness.served).toBeGreaterThan(0);
    const markers = (): Promise<number> =>
        page.evaluate((layerId) => {
            const map = (window as Win<CoreMapApi>).GeoLeaf.Core.getMap().getNativeMap();
            const own = map.getStyle().layers.filter((l) => l.id.includes(`route-${layerId}-end`));
            const sources = new Set(own.flatMap((l) => ("source" in l ? [l.source] : [])));
            let count = 0;
            for (const source of sources) {
                const spec = map.getStyle().sources[String(source)];
                const data = spec && "data" in spec ? spec.data : null;
                if (data && typeof data === "object" && "features" in data)
                    count += data.features.length;
            }
            return count;
        }, layer.id);
    await expect.poll(markers, { timeout: 15_000 }).toBeGreaterThan(0);
    const all = await markers();

    await openPane(page, "filter.panel", "filters");
    const input = page.locator(`[data-gl-filter-id="${FIELD.id}"] input.gl-pill-search__input`);
    await input.fill("zqxw-aucune-entite-zqxw");
    await expect.poll(markers).toBe(0);
    await input.fill("");
    await expect.poll(markers).toBe(all);
});
