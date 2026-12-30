/**
 * 157 — WHAT EVERY SHIPPED PROFILE HAS IN COMMON: IT BOOTS, ITS THEMES SWITCH LAYERS, ITS LEGEND
 * FOLLOWS, ITS ENTITIES OPEN
 *
 * The suite judges the product on ONE profile, the reference one. That a behaviour is the
 * product's and not that profile's is proven here, on EACH deliverable profile, for the four
 * gestures every profile owes its reader whatever its data:
 *
 *  1. THE PROFILE ASKED FOR IS THE ONE THAT BOOTS — the precondition of the three others: on
 *     another profile they would judge another profile's files.
 *  2. A THEME SWITCH CHANGES WHAT THE MAP DRAWS — a layer only the second theme shows is loaded
 *     and drawn, a layer only the first one shows stops being drawn.
 *  3. THE LEGEND FOLLOWS THE THEME — an entry for each layer the theme shows, none for a layer it
 *     hides.
 *  4. AN ENTITY OPENS ON ITS TITLE — the popup of an entity carries the title its data file gives.
 *
 * Nothing of a profile is written here. The profiles come from the disk (`deliverableProfiles`);
 * for each one, the two themes, the witness layers and the entity are CHOSEN BY PREDICATE on its
 * own files, and every expected value — a label, a title — is read from those files. The page is
 * the output.
 *
 * Witnesses are "steady" layers only: a local GeoJSON file drawn by the core itself. A layer read
 * live, from tiles, from a third-party address or through a format plugin depends on a network
 * the test does not own; the third-party origins a profile's layers name are cut, so that a feed
 * neither delays a verdict nor decides it.
 *
 * Each assertion was seen red once, by mutating the spec: the profile witness, the layer the
 * second theme shows swapped for one it hides (and the reverse), the legend asked for the entry
 * of a hidden layer, the title of another entity.
 */

import type { BrowserContext, Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { serveBasemapTilesLocally } from "./helpers/basemap.js";
import { armAppReadyWitness, waitAppReadyWitness } from "./helpers/boot.js";
import { deliverableProfiles } from "./helpers/profiles.js";
import { openPane } from "./helpers/shell.js";
import type {
    CoreMapApi,
    EarlyWin,
    LayersApi,
    StoredFeature,
    ThemeSelectorApi,
    Win,
} from "./helpers/page-api.js";
import {
    profileLayerFeatures,
    profileLayers,
    profileThemes,
    readsLocalGeoJson,
    titleProperty,
    visibleLayerIds,
} from "./helpers/reference-profile.js";
import type { LayerConfig, ProfileFeature, ProfileTheme } from "./helpers/reference-profile.js";

test.use({ baseURL: baseURL("full"), serviceWorkers: "block" });

/** What this spec calls on the page. */
type Api = CoreMapApi &
    LayersApi &
    ThemeSelectorApi & {
        Layers: { hasLayer(id: string): boolean; isVisible(id: string): boolean };
        Config: { getActiveProfileId(): string | null };
        MapAccess: {
            openFeature(
                layerId: string,
                featureId: string | number,
                options?: { feature?: StoredFeature }
            ): boolean;
        };
    };

/** The one member read before the boot is known to have happened. */
interface EarlyApi {
    Config?: { getActiveProfileId?: () => string | null };
}

/** A layer, as the store and the engine hold it. */
interface LayerState {
    /** The store knows the layer. */
    inStore: boolean;
    /** Features the store holds for it. */
    features: number;
    /** What the visibility manager says. */
    visible: boolean;
    /** Engine sub-layers that are not hidden — what is drawn, not what the store claims. */
    shown: number;
}

/** What one profile gives the four tests, all chosen by predicate on its files. */
interface Plan {
    /** The theme the switch leaves, and whether the profile opens on it. */
    from: ProfileTheme;
    opensOnFrom: boolean;
    /** The theme the switch reaches. */
    to: ProfileTheme;
    /** A steady layer only `from` shows, and one only `to` shows. */
    leaving: LayerConfig;
    arriving: LayerConfig;
    /** The steady layers `to` shows that declare a style: each owes the legend an entry. */
    legendOwed: LayerConfig[];
    /** The layer whose entity is opened — one `to` shows — the entity, and its title. */
    titled: LayerConfig;
    entity: ProfileFeature;
    title: string;
    /** The title of another entity of the same layer: what the popup must NOT be judged on. */
    otherTitle: string;
    /** Third-party origins the profile's layers name. */
    thirdParties: string[];
}

/**
 * Whether a layer is a steady witness: a local GeoJSON file the core draws itself — not read
 * live, not from tiles, not through a format plugin.
 */
function isSteady(layer: LayerConfig): boolean {
    return (
        readsLocalGeoJson(layer) &&
        layer.data?.realtime?.enabled !== true &&
        layer.data?.vectorTiles?.enabled !== true &&
        layer.plugin === undefined
    );
}

/** Every `http(s)` origin found in a value, at any depth. */
function originsIn(value: unknown, found: Set<string>): void {
    if (typeof value === "string") {
        if (/^https?:\/\//i.test(value)) found.add(new URL(value).origin);
    } else if (Array.isArray(value)) {
        for (const item of value) originsIn(item, found);
    } else if (typeof value === "object" && value !== null) {
        for (const item of Object.values(value)) originsIn(item, found);
    }
}

/**
 * The entity a titled layer is opened on: the first of its file whose title is a text no other
 * entity of the layer carries — so that the popup of another entity cannot pass for it — with
 * the title of one such other entity.
 */
function uniquelyTitled(
    profile: string,
    layer: LayerConfig
): { entity: ProfileFeature; title: string; otherTitle: string } | null {
    if (typeof layer.attributes?.titleField !== "string") return null;
    const property = titleProperty(layer);
    const features = profileLayerFeatures(profile, layer);
    const titles = features.map((f) => f.properties[property]);
    const at = titles.findIndex(
        (t, i) => typeof t === "string" && t.trim() !== "" && titles.indexOf(t) === i
    );
    const entity = features[at];
    const title = titles[at];
    const otherTitle = titles.find((t) => typeof t === "string" && t.trim() !== "" && t !== title);
    if (!entity || typeof title !== "string" || titles.lastIndexOf(title) !== at) return null;
    if (typeof otherTitle !== "string") return null;
    return { entity, title, otherTitle };
}

/**
 * Chooses, in a profile's files, two themes whose steady layers differ BOTH ways — the profile's
 * own start theme as the first whenever it qualifies, else the first pair in declaration order —
 * and, among the layers the second theme shows, a titled one to open an entity of.
 *
 * @throws When the profile has no such pair of themes, or no such layer: a shipped profile that
 *   cannot show the common behaviour is to be looked at, not skipped.
 */
function planOf(profile: string): Plan {
    const { defaultTheme, themes } = profileThemes(profile);
    const layers = profileLayers(profile);
    const steady = layers.filter(isSteady);
    const steadyOnly = (shown: ProfileTheme, hidden: ProfileTheme): LayerConfig[] => {
        const a = visibleLayerIds(shown);
        const b = visibleLayerIds(hidden);
        return steady.filter((l) => a.includes(l.id) && !b.includes(l.id));
    };
    const start = themes.find((t) => t.id === defaultTheme);
    const firsts = start ? [start, ...themes.filter((t) => t !== start)] : themes;
    for (const from of firsts) {
        for (const to of themes) {
            if (to === from) continue;
            const [leaving] = steadyOnly(from, to);
            const [arriving] = steadyOnly(to, from);
            if (!leaving || !arriving) continue;
            const shown = visibleLayerIds(to);
            const shownSteady = steady.filter((l) => shown.includes(l.id));
            for (const titled of shownSteady) {
                const found = uniquelyTitled(profile, titled);
                if (!found) continue;
                const thirdParties = new Set<string>();
                for (const layer of layers) originsIn(layer.data, thirdParties);
                return {
                    from,
                    opensOnFrom: from === start,
                    to,
                    leaving,
                    arriving,
                    legendOwed: shownSteady.filter((l) => (l.styles?.available ?? []).length > 0),
                    titled,
                    ...found,
                    thirdParties: [...thirdParties],
                };
            }
        }
    }
    throw new Error(
        `157: le profil livré « ${profile} » n'a pas deux thèmes dont les couches à fichier local ` +
            `diffèrent dans les deux sens, le second montrant une couche à titre unique`
    );
}

/** Selects the profile before the page boots, as the demo's selector does, and cuts the feeds. */
async function prepare(
    context: BrowserContext,
    page: Page,
    profile: string,
    plan: Plan
): Promise<void> {
    // Laid first: the basemap route, laid after, is consulted first and keeps its own hosts.
    for (const origin of plan.thirdParties) {
        await context.route(`${origin}/**`, (route) => route.abort());
    }
    await serveBasemapTilesLocally(context, profile);
    await armAppReadyWitness(page);
    await page.addInitScript((id) => {
        sessionStorage.setItem("gl-selected-profile", id);
    }, profile);
}

/** Loads the page and waits for the application to be ready. */
async function boot(page: Page): Promise<void> {
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await waitAppReadyWitness(page);
    await expect(page.locator("#gl-loader")).toBeHidden({ timeout: 15_000 });
}

/** The profile the page booted. */
function activeProfile(page: Page): Promise<string | null> {
    return page.evaluate(
        () => (window as EarlyWin<EarlyApi>).GeoLeaf?.Config?.getActiveProfileId?.() ?? null
    );
}

/** Reads a layer from the store, and its sub-layers from the engine. */
function layerState(page: Page, id: string): Promise<LayerState> {
    return page.evaluate((layerId) => {
        const gl = (window as Win<Api>).GeoLeaf;
        const map = gl.Core.getMap().getNativeMap();
        const inStore = gl.Layers.hasLayer(layerId);
        const drawn = map.getStyle().layers.filter((l) => {
            return "source" in l && l.source === `gl-src-${layerId}`;
        });
        return {
            inStore,
            features: inStore ? gl.Layers.getFeatureCount(layerId) : 0,
            visible: inStore ? gl.Layers.isVisible(layerId) === true : false,
            shown: drawn.filter((l) => map.getLayoutProperty(l.id, "visibility") !== "none").length,
        };
    }, id);
}

/** Activates a theme through the public API, and waits until the selector names it. */
async function switchTo(page: Page, theme: ProfileTheme): Promise<void> {
    await page.evaluate((id) => (window as Win<Api>).GeoLeaf.ThemeSelector.setTheme(id), theme.id);
    await expect
        .poll(() =>
            page.evaluate(() => (window as Win<Api>).GeoLeaf.ThemeSelector.getCurrentTheme())
        )
        .toBe(theme.id);
}

/** Boots the profile and brings it onto the theme the switch leaves. */
async function bootOnFirstTheme(page: Page, plan: Plan): Promise<void> {
    await boot(page);
    if (!plan.opensOnFrom) await switchTo(page, plan.from);
}

/** Ids of the layers the legend lists, in the page. */
function legendEntries(page: Page): Promise<string[]> {
    return page
        .locator(".gl-map-legend .gl-legend__accordion")
        .evaluateAll((entries) => entries.map((e) => e.getAttribute("data-layer-id") ?? ""));
}

const DRAWN = { inStore: true, visible: true };
const WAIT_MS = 30_000;

for (const profile of deliverableProfiles()) {
    test.describe(`profil livré « ${profile} » — comportement commun`, () => {
        const plan = planOf(profile);

        test.beforeEach(async ({ context, page }) => {
            await prepare(context, page, profile, plan);
        });

        test("boot : le profil demandé est celui qui démarre", async ({ page }) => {
            await boot(page);
            expect(await activeProfile(page), "profil actif").toBe(profile);
            // The theme the profile declares as its start is the one the page is on.
            expect(
                await page.evaluate(() =>
                    (window as Win<Api>).GeoLeaf.ThemeSelector.getCurrentTheme()
                ),
                "thème de départ"
            ).toBe(profileThemes(profile).defaultTheme);
        });

        test("changement de thème : la couche du second thème arrive, celle du premier part", async ({
            page,
        }) => {
            await bootOnFirstTheme(page, plan);
            expect(await activeProfile(page), "profil actif").toBe(profile);

            // On the first theme: its own layer is drawn, the second theme's is not.
            await expect
                .poll(() => layerState(page, plan.leaving.id), { timeout: WAIT_MS })
                .toMatchObject(DRAWN);
            const before = await layerState(page, plan.leaving.id);
            expect(before.features, "entités de la couche du premier thème").toBeGreaterThan(0);
            expect(before.shown, "sous-couches dessinées au premier thème").toBeGreaterThan(0);
            expect(await layerState(page, plan.arriving.id)).toMatchObject({
                visible: false,
                shown: 0,
            });

            await switchTo(page, plan.to);

            await expect
                .poll(() => layerState(page, plan.arriving.id), { timeout: WAIT_MS })
                .toMatchObject(DRAWN);
            const arrived = await layerState(page, plan.arriving.id);
            expect(arrived.features, "entités de la couche du second thème").toBeGreaterThan(0);
            expect(arrived.shown, "sous-couches dessinées au second thème").toBeGreaterThan(0);
            await expect
                .poll(() => layerState(page, plan.leaving.id), { timeout: WAIT_MS })
                .toMatchObject({ visible: false, shown: 0 });
        });

        test("légende : une entrée par couche que le thème montre, aucune pour une couche qu'il cache", async ({
            page,
        }) => {
            await bootOnFirstTheme(page, plan);
            expect(await activeProfile(page), "profil actif").toBe(profile);
            await switchTo(page, plan.to);
            await expect
                .poll(() => layerState(page, plan.arriving.id), { timeout: WAIT_MS })
                .toMatchObject(DRAWN);
            await openPane(page, "legend.panel", "legend");
            await expect(page.locator(".gl-map-legend")).toBeVisible();

            // Every steady styled layer the theme shows has its entry, under the label its
            // configuration file gives, with at least one symbol.
            expect(plan.legendOwed.map((l) => l.id)).toContain(plan.arriving.id);
            for (const layer of plan.legendOwed) {
                const entry = page.locator(
                    `.gl-map-legend .gl-legend__accordion[data-layer-id="${layer.id}"]`
                );
                await expect(entry, `entrée de légende de ${layer.id}`).toHaveCount(1, {
                    timeout: WAIT_MS,
                });
                await expect(entry.locator(".gl-legend__accordion-title")).toHaveText(
                    layer.label ?? layer.id
                );
                expect(
                    await entry.locator(".gl-legend__item").count(),
                    `symboles de ${layer.id}`
                ).toBeGreaterThan(0);
            }

            // No entry for the layer the switch hid, nor for any layer the theme does not show.
            // Polled: the legend is rebuilt a moment after the layers change, and until then it
            // still lists the entries of the theme that was left.
            const shown = visibleLayerIds(plan.to);
            await expect
                .poll(() => legendEntries(page), { timeout: WAIT_MS })
                .not.toContain(plan.leaving.id);
            await expect
                .poll(async () => (await legendEntries(page)).filter((id) => !shown.includes(id)), {
                    message: "entrées de légende de couches que le thème cache",
                    timeout: WAIT_MS,
                })
                .toEqual([]);
            expect((await legendEntries(page)).length, "entrées de légende").toBeGreaterThan(0);
        });

        test("fiche : l'entité s'ouvre sur le titre que porte son fichier", async ({ page }) => {
            await bootOnFirstTheme(page, plan);
            expect(await activeProfile(page), "profil actif").toBe(profile);
            await switchTo(page, plan.to);
            await expect
                .poll(() => layerState(page, plan.titled.id), { timeout: WAIT_MS })
                .toMatchObject(DRAWN);

            // The entity is found in the store by the title its file gives it — unique in its
            // layer — and opened the way the table and the list open one: by its identifier when
            // it carries one, else as the entity itself.
            const opened = await page.evaluate(
                ({ id, property, title }) => {
                    const gl = (window as Win<Api>).GeoLeaf;
                    const feature = gl.Layers.getFeatures(id).find(
                        (f) => f.properties?.[property] === title
                    );
                    if (!feature) return false;
                    const own = feature.id ?? feature.properties?.["id"];
                    const featureId =
                        typeof own === "string" || typeof own === "number"
                            ? own
                            : "sans-identifiant";
                    return gl.MapAccess.openFeature(id, featureId, { feature });
                },
                { id: plan.titled.id, property: titleProperty(plan.titled), title: plan.title }
            );
            expect(opened, "l'entité à ouvrir n'a pas été trouvée dans le magasin").toBe(true);

            const heading = page.locator(".gl-poi-popup .gl-poi-popup__title");
            await expect(heading).toBeVisible({ timeout: 10_000 });
            await expect(heading).toHaveText(plan.title);
        });
    });
}
