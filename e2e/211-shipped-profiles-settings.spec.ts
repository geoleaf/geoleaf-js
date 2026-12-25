// Witness — what a shipped profile declares must not undo what the product does by itself.
//
//   ① a title or a button the profile writes in one language hides the core's translation: asked
//      for German, the filter panel says « Filter », « Anwenden », « Zurücksetzen », and the
//      layers panel « Ebenen », on every profile.
//   ② a live layer read from a moving window (`updateMode: "replace"`) shows the window: what the
//      feed no longer carries leaves the map, the boot snapshot included.
//   ③ circles sized by a value stay above the classed polygons of the same theme.
//
// Nothing of a profile is written here: profiles, layers and themes are chosen by predicate on the
// files of `profiles/`.

import type { BrowserContext, Page } from "@playwright/test";

import { baseURL } from "./helpers/base-url.js";
import { serveBasemapTilesLocally } from "./helpers/basemap.js";
import { armAppReadyWitness, waitAppReadyWitness } from "./helpers/boot.js";
import type { CoreMapApi, LayersApi, ThemeSelectorApi, Win } from "./helpers/page-api.js";
import { deliverableProfiles } from "./helpers/profiles.js";
import {
    profileDefaultStyle,
    profileLayerFeatures,
    profileLayers,
    profileThemes,
    visibleLayerIds,
} from "./helpers/reference-profile.js";
import type { LayerConfig } from "./helpers/reference-profile.js";
import { openPanel } from "./helpers/surfaces.js";
import { expect, test } from "./helpers/test.js";

test.use({ baseURL: baseURL("full"), serviceWorkers: "block" });

type Api = CoreMapApi & LayersApi & ThemeSelectorApi;

/** Boots a profile, its basemap served locally, in the language asked for. */
async function boot(
    context: BrowserContext,
    page: Page,
    profile: string,
    lang = "fr"
): Promise<void> {
    await serveBasemapTilesLocally(context, profile);
    await armAppReadyWitness(page);
    await page.addInitScript((id) => {
        sessionStorage.setItem("gl-selected-profile", id);
    }, profile);
    await page.goto(`/?lang=${lang}`, { waitUntil: "domcontentloaded" });
    await waitAppReadyWitness(page);
    await expect(page.locator("#gl-loader")).toBeHidden({ timeout: 15_000 });
}

/** The live layers whose feed is the whole content, with a theme that shows each. */
function movingWindows(profile: string): { layer: LayerConfig; theme: string }[] {
    const { themes } = profileThemes(profile);
    return profileLayers(profile)
        .filter((l) => l.data?.realtime?.updateMode === "replace")
        .map((layer) => {
            const theme = themes.find((t) => visibleLayerIds(t).includes(layer.id));
            if (!theme) throw new Error(`« ${layer.id} » : aucun thème ne montre la couche`);
            return { layer, theme: theme.id };
        });
}

/** The themes that put circles sized by a value and classed polygons in the same view. */
function circlesOverClasses(profile: string): { theme: string; above: string; below: string }[] {
    const layers = profileLayers(profile);
    const drawnBy = (id: string, key: string): boolean => {
        const layer = layers.find((l) => l.id === id);
        return layer?.styles !== undefined && key in profileDefaultStyle(profile, layer);
    };
    return profileThemes(profile).themes.flatMap((theme) => {
        const shown = visibleLayerIds(theme);
        const circles = shown.filter((id) => drawnBy(id, "proportional"));
        const classed = shown.filter((id) => drawnBy(id, "classes") && !circles.includes(id));
        return circles.flatMap((above) =>
            classed.map((below) => ({ theme: theme.id, above, below }))
        );
    });
}

const PROFILES = deliverableProfiles();

for (const profile of PROFILES) {
    test(`« ${profile} » en allemand : titres et boutons du produit`, async ({ context, page }) => {
        await boot(context, page, profile, "de");
        await openPanel(page, "filters");
        const panel = page.locator("#gl-filter-panel");
        await expect(panel).toBeVisible({ timeout: 10_000 });
        await expect(panel.locator(".gl-filter-panel__title")).toHaveText("Filter");
        await expect(panel.getByRole("button", { name: "Anwenden" })).toBeAttached();
        await expect(panel.getByRole("button", { name: "Zurücksetzen" })).toBeAttached();
        // The layers panel is named in the page whether or not it is the one shown.
        await expect(page.getByText("Couches", { exact: true })).toHaveCount(0);
    });

    for (const { layer, theme } of movingWindows(profile)) {
        test(`« ${profile} » / « ${layer.id} » : ce que le flux ne porte plus quitte la carte`, async ({
            context,
            page,
        }) => {
            const url = new URL(layer.data?.realtime?.url ?? "");
            const [kept] = profileLayerFeatures(profile, layer);
            expect(profileLayerFeatures(profile, layer).length).toBeGreaterThan(1);
            await context.route(
                (u) => u.origin === url.origin && u.pathname === url.pathname,
                (route) =>
                    route.fulfill({
                        headers: { "access-control-allow-origin": "*" },
                        json: { type: "FeatureCollection", features: [kept] },
                    })
            );
            await boot(context, page, profile);
            await page.evaluate(
                (id) => (window as Win<Api>).GeoLeaf.ThemeSelector.setTheme(id),
                theme
            );
            await expect
                .poll(
                    () =>
                        page.evaluate(
                            (id) => (window as Win<Api>).GeoLeaf.Layers.getFeatureCount(id),
                            layer.id
                        ),
                    { timeout: 30_000 }
                )
                .toBe(1);
        });
    }

    for (const { theme, above, below } of circlesOverClasses(profile)) {
        test(`« ${profile} » / « ${theme} » : les cercles de « ${above} » restent sur « ${below} »`, async ({
            context,
            page,
        }) => {
            await boot(context, page, profile);
            await page.evaluate(
                (id) => (window as Win<Api>).GeoLeaf.ThemeSelector.setTheme(id),
                theme
            );
            const ranks = () =>
                page.evaluate(
                    ([top, bottom]) => {
                        const map = (window as Win<Api>).GeoLeaf.Core.getMap().getNativeMap();
                        const drawn = map.getStyle().layers;
                        const at = (id: string, type: string) =>
                            drawn
                                .map(
                                    (l) =>
                                        l.type === type &&
                                        "source" in l &&
                                        typeof l.source === "string" &&
                                        l.source.startsWith(`gl-src-${id}`)
                                )
                                .lastIndexOf(true);
                        return { circles: at(top, "circle"), fill: at(bottom, "fill") };
                    },
                    [above, below] as const
                );
            await expect
                .poll(async () => Object.values(await ranks()).every((i) => i >= 0), {
                    timeout: 30_000,
                })
                .toBe(true);
            const { circles, fill } = await ranks();
            expect(circles, "les cercles sont dessinés après l'aplat").toBeGreaterThan(fill);
        });
    }
}

test("les profils livrés portent les cas éprouvés ici", () => {
    expect(PROFILES.flatMap(movingWindows).length).toBeGreaterThan(0);
    expect(PROFILES.flatMap(circlesOverClasses).length).toBeGreaterThan(0);
});
