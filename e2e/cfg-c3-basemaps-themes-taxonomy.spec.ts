// Config-contract Phase C / C3 — targeted E2E (real map/DOM state) for the B4
// config family (basemaps / themes / taxonomy), on deploy-core (the reference profile).
//
// The EXHAUSTIVE per-value coverage lives in Vitest (__tests__/config/s12-*):
// each basemap type (tile/raster/maplibre/image/hillshade/wmts/wms) → layer
// created, terrain/hillshade/wms defaults, themes _validateConfig, getIconsConfig
// + TaxonomyManager. Here we only confirm, in a real browser (SwiftShader
// software WebGL rendering), that the config → effect chain holds end to end for
// the deployed profile, through STABLE anchors (source/layer ids = code
// constants, themes = `data-gl-theme` in the list under the title) — no pixel assertion.
//
// Scope decision: assertions on map/DOM state, no screenshot/pixel comparison
// (fragile under headless SwiftShader).
//
// The `cfg-` prefix marks the config-contract spec family.

import type { BrowserContext, Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { awaitSettledCamera } from "./helpers/camera.js";
import { armAppReadyWitness, waitAppReadyWitness } from "./helpers/boot.js";
import type { CoreMapApi, EarlyCoreMapApi, EarlyWin, Win } from "./helpers/page-api.js";
import {
    type ProfileTheme,
    basemaps,
    defaultTheme,
    layersWith,
    moduleConfig,
    otherTheme,
    profilePath,
    rewriteBundle,
    themes,
    visibleLayerIds,
} from "./helpers/reference-profile.js";
import { pickTheme } from "./helpers/shell.js";

test.use({ baseURL: baseURL("core") }); // deploy-core (the reference profile)

/** What this spec calls on the page. */
type Api = CoreMapApi & {
    Baselayers: { getActiveLayer?: () => { terrain?: { default3D?: boolean } } | null };
    Legend?: { getAllLayers?: () => { size: number } | null };
    Config: { getActiveProfile(): { themes: { themes: ProfileTheme[] } } };
    GeoJSON: { getAllLayers(): { id: string }[] };
    Layers: { isVisible(id: string): boolean };
};

/** `window` with the witnesses the suite and this spec lay on it. */
type SpecWin = Win<Api> & {
    __glReliefOff: number;
    __glDefaultThemeDropped: number;
    __glThemeEvents: { applying: string[]; applied: string[] };
};

/** The theme the profile starts on. */
const START = defaultTheme();
/** Another main theme. */
const OTHER = otherTheme("primary");
/**
 * A main theme, other than the one the profile starts on, that shows a layer drawing its
 * taxonomy icons on the map (`showIconsOnMap`).
 */
const ICON_THEME = (() => {
    const iconLayers = layersWith({ where: (layer) => layer["showIconsOnMap"] === true }).map(
        (layer) => layer.id
    );
    const found = themes().find(
        (theme) =>
            theme.type === "primary" &&
            theme.id !== START.id &&
            visibleLayerIds(theme).some((id) => iconLayers.includes(id))
    );
    if (!found) throw new Error("aucun thème principal ne montre de couche à icônes sur la carte");
    return found;
})();
/** The prefix the taxonomy gives the images it registers (`taxonomy.icons.symbolPrefix`). */
const SYMBOL_PREFIX = (() => {
    const icons = moduleConfig("taxonomy")["icons"];
    const prefix =
        typeof icons === "object" && icons !== null && "symbolPrefix" in icons
            ? icons.symbolPrefix
            : undefined;
    if (typeof prefix !== "string" || prefix === "") {
        throw new Error("la taxonomie du profil ne déclare pas de préfixe de symbole");
    }
    return prefix;
})();
/** A basemap that asks for the relief at boot (`terrain.default3D`). */
const RELIEF_BASEMAP = (() => {
    const found = basemaps().find((b) => b.terrain?.["default3D"] === true);
    if (!found) throw new Error("aucun fond du profil ne demande le relief au démarrage");
    return found;
})();

/**
 * Makes the basemap that asks for the relief the DEFAULT one in the bundle the page receives:
 * the reference profile opens on a flat basemap, and the two relief tests are about a default
 * basemap that wants 3D. On the context — the service worker may be the one to fetch the bundle.
 *
 * @returns The witness of `rewriteBundle`: `served` rises at each rewritten bundle.
 */
function startOnReliefBasemap(context: BrowserContext): Promise<{ served: number }> {
    return rewriteBundle(context, (bundle) => {
        for (const basemap of Object.values(bundle.basemaps.basemaps)) {
            basemap.defaultBasemap = basemap.id === RELIEF_BASEMAP.id;
        }
    });
}

/** Boot the map and wait until GeoLeaf has resolved a native maplibregl.Map. */
// Contract: goto + shared-boot contract (visible + live style).
async function bootMapStyleReady(page: Page): Promise<void> {
    await page.goto("/");
    await expect(page.locator("#geoleaf-map")).toBeVisible({ timeout: 20000 });
    // ⚠️ The signature is `waitForFunction(fn, arg, options)`: the options MUST be
    // the 3rd argument. Passed 2nd, they are serialised as `arg` and the wait
    // silently falls back onto the default timeout (`actionTimeout` — value in
    // `playwright.config.js`, not to be copied here: it moved on 2026-08-01).
    await page.waitForFunction(
        () => {
            const m = (window as EarlyWin<EarlyCoreMapApi>).GeoLeaf;
            const native = m?.Core?.getMap?.()?.getNativeMap?.();
            return !!(native && typeof native.getStyle === "function" && native.getStyle());
        },
        undefined,
        { timeout: 20000 }
    );
}

/**
 * Removes the default theme from every `profile-bundle.json` the page receives —
 * `themes.defaultTheme` and the legacy `themes.config.defautTheme` — through an in-page
 * `window.fetch` patch (the vehicle of `cfg-c2-ui-controls.spec.ts`). The themes themselves are
 * kept: the loader then falls back to `themes[0]`, which is the profile an integrator reported.
 *
 * `window.__glDefaultThemeDropped` counts the bundles rewritten: the witness that it bit.
 */
async function dropDefaultTheme(page: Page): Promise<void> {
    await page.addInitScript(() => {
        const w = window as SpecWin;
        w.__glDefaultThemeDropped = 0;
        const origFetch = window.fetch.bind(window);
        window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
            const url =
                typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
            const res = await origFetch(input, init);
            if (!url.includes("profile-bundle.json") || !res.ok) return res;
            try {
                const bundle = (await res.clone().json()) as {
                    themes?: { defaultTheme?: string; config?: { defautTheme?: string } };
                };
                if (!bundle.themes) return res;
                delete bundle.themes.defaultTheme;
                if (bundle.themes.config) delete bundle.themes.config.defautTheme;
                w.__glDefaultThemeDropped += 1;
                return new Response(JSON.stringify(bundle), {
                    status: 200,
                    headers: { "Content-Type": "application/json" },
                });
            } catch {
                return res;
            }
        };
    });
}

/** Read the native map style sources/layers + terrain + registered images. */
async function readMapState(
    page: Page
): Promise<{ sourceIds: string[]; layerIds: string[]; images: string[]; hasTerrain: boolean }> {
    return page.evaluate(() => {
        const native = (window as Win<Api>).GeoLeaf.Core.getMap().getNativeMap();
        const style = native.getStyle();
        let images: string[];
        try {
            images = typeof native.listImages === "function" ? native.listImages() : [];
        } catch {
            images = [];
        }
        let terrain: unknown;
        try {
            terrain = typeof native.getTerrain === "function" ? native.getTerrain() : null;
        } catch {
            terrain = null;
        }
        return {
            sourceIds: Object.keys(style?.sources || {}),
            layerIds: (style?.layers || []).map((l) => l.id),
            images,
            hasTerrain: !!terrain,
        };
    });
}

test.describe("cfg-c3 — basemaps/themes/taxonomy (état map/DOM réel)", () => {
    // ── basemaps[].type tile → basemap layer actually created ──────────────────
    test("basemaps: la couche de fond est ajoutée à la carte native", async ({ page }) => {
        await bootMapStyleReady(page);
        // The raster basemap is injected below the data layers (registry.ts BASEMAP_*_ID).
        await page.waitForFunction(
            () => {
                const native = (window as Win<Api>).GeoLeaf.Core.getMap().getNativeMap();
                const style = native.getStyle();
                const hasSource = !!style?.sources?.["__geoleaf_basemap__"];
                const hasLayer = (style?.layers || []).some(
                    (l) => l.id === "__geoleaf_basemap_layer__"
                );
                return hasSource || hasLayer;
            },
            undefined,
            { timeout: 15000 }
        );
        const state = await readMapState(page);
        expect(
            state.sourceIds.includes("__geoleaf_basemap__") ||
                state.layerIds.includes("__geoleaf_basemap_layer__")
        ).toBeTruthy();
    });

    // ── 3D terrain: a default basemap that asks for it (`terrain.default3D`) ────
    // The suite turns the relief off at boot (`helpers/test.js`): THIS test is about it.
    test.describe("relief 3D", () => {
        test.use({ relief: true });

        test("terrain 3D: le relief est activé pour le basemap par défaut", async ({
            page,
            context,
        }) => {
            const witness = await startOnReliefBasemap(context);
            await bootMapStyleReady(page);
            expect(witness.served, "la retouche du profil n'a pas mordu").toBeGreaterThan(0);
            // Zoom 7: no terrain is put on below zoom 6, and the profile opens further out. After
            // the reveal, which re-frames the profile extent and would bring the zoom back down.
            await expect(page.locator("#gl-loader")).toBeHidden({ timeout: 15000 });
            await page.evaluate(() =>
                (window as Win<Api>).GeoLeaf.Core.getMap().getNativeMap().jumpTo({ zoom: 7 })
            );
            // The default basemap has default3D:true → setTerrain + raster-dem source "terrain-dem".
            await page.waitForFunction(
                () => {
                    const native = (window as Win<Api>).GeoLeaf.Core.getMap().getNativeMap();
                    const style = native.getStyle();
                    const hasDem = !!style?.sources?.["terrain-dem"];
                    let terrain: unknown;
                    try {
                        terrain = native.getTerrain ? native.getTerrain() : null;
                    } catch {
                        terrain = null;
                    }
                    return hasDem || !!terrain;
                },
                undefined,
                { timeout: 15000 }
            );
            const state = await readMapState(page);
            expect(state.hasTerrain || state.sourceIds.includes("terrain-dem")).toBeTruthy();
        });
    });

    // The witness of the suite's default: a fixture that stopped biting would bring the relief
    // back into every spec — and its cost with it — without anything failing.
    test("sans relief (le défaut de la suite) : aucun relief au boot, et la réécriture a mordu", async ({
        page,
        context,
    }) => {
        // The page starts on the basemap that asks for the relief: it is what the suite's
        // default has to turn off.
        const witness = await startOnReliefBasemap(context);
        await bootMapStyleReady(page);
        expect(witness.served, "la retouche du profil n'a pas mordu").toBeGreaterThan(0);
        // The default basemap is applied LATER than the style: read the map only once it is
        // active and the camera posed, or a relief still to come would read as absent.
        await awaitSettledCamera(page);
        const seen = await page.evaluate(() => {
            const w = window as SpecWin;
            const native = w.GeoLeaf.Core.getMap().getNativeMap();
            return {
                off: w.__glReliefOff,
                wants3D: !!w.GeoLeaf.Baselayers.getActiveLayer?.()?.terrain?.default3D,
                terrain: !!(native.getTerrain && native.getTerrain()),
                pitch: Math.round(native.getPitch()),
            };
        });
        expect(seen.off).toBeGreaterThan(0);
        expect({ wants3D: seen.wants3D, terrain: seen.terrain, pitch: seen.pitch }).toEqual({
            wants3D: false,
            terrain: false,
            pitch: 0,
        });
    });

    // ── taxonomy.icons: sprite resolved/injected + icons registered ─────────────
    test("taxonomy: le sprite profil est injecté et des icônes sont enregistrées", async ({
        page,
    }) => {
        // Capture BEFORE any page script: both theme-engine events fire DURING
        // boot, so subscribing after `goto()` misses them. Both are dispatched on
        // `document` with a `{ themeId }` detail — `geoleaf:theme:applying`
        // SYNCHRONOUSLY on entering `applyTheme`
        // (kernel/themes/theme-applier/core.ts), `geoleaf:theme:applied` at
        // the end of its last layer batch (core.ts). They are the only two
        // emitters of these names in the repo.
        await page.addInitScript(() => {
            const w = window as SpecWin;
            w.__glThemeEvents = { applying: [], applied: [] };
            document.addEventListener("geoleaf:theme:applying", (ev) => {
                const id = (ev as CustomEvent<{ themeId?: unknown } | null>).detail?.themeId;
                if (typeof id === "string") w.__glThemeEvents.applying.push(id);
            });
            document.addEventListener("geoleaf:theme:applied", (ev) => {
                const id = (ev as CustomEvent<{ themeId?: unknown } | null>).detail?.themeId;
                if (typeof id === "string") w.__glThemeEvents.applied.push(id);
            });
        });

        await bootMapStyleReady(page);

        // 🛑 THE PROXY MAPLIBRE 6 TIPPED OVER — "the themes are offered" descends
        // from `revealApp()` (app/init-reveal.ts), and `revealApp()` is armed by
        // an OR one branch of which is a
        //
        // ⚠️ A first draft of this comment ALSO attributed `#geoleaf-map` being
        // visible to `revealApp()`. That is wrong, and re-read in the code:
        // `#geoleaf-map` is static markup (`apps/geoleaf-app/index.html`), styled
        // `position:absolute; inset:0` (`css/geoleaf-ui-base.css`) — visible from
        // the first layout on. What depends on `revealApp()` is the clearing of
        // `#gl-loader`, a DISTINCT overlay (`position:fixed`, at the signal level `--gl-z-signal`), and
        // Playwright's `toBeVisible()` does not account for occlusion. Only the
        // SECOND proxy is concerned. The fix stays right; its explanation was
        // wrong, and a wrong mechanism makes someone redo the bad diagnosis six
        // months later.
        // TIMER: it listens to `geoleaf:theme:applied` (line 161) *and* arms
        // `setTimeout(revealApp, 5000)` as a safety net (line 177). The same
        // `revealApp()` dispatches `geoleaf:app:ready`, and it is that event —
        // and it alone, `{ once: true }` — that hands the
        // themes to the title (capabilities/theme-selector/lifecycle.ts).
        //
        // Consequence: as soon as boot exceeds 5 s, the themes can be picked
        // WHILE `ThemeEngineModule` is still applying the default theme. The
        // layers of that theme (config/core/themes.json) are then in flight,
        // and a click opens a SECOND `applyTheme` on the same `_ThemeApplier`
        // singleton, whose first gesture is `_hideAllLayers()` +
        // `resetAllUserOverrides()` (theme-applier/visibility.ts). The click
        // itself moreover lands on a saturated main thread — the measured cause
        // of the `locator.click: Timeout` already documented in
        // playwright.config.js.
        //
        // And MapLibre 6 pushes boot precisely toward that 5 s threshold: the
        // engine went from one file to a GRAPH of 3 modules loaded in cascade,
        // i.e. two more serialised requests before the first profile byte
        // departs.
        //
        // So we wait for the STATE actually used — the applier has committed the
        // default theme, it is at rest — instead of the reveal, which can be a
        // mere timer. The theme waited for is the one the profile starts on
        // (same anchor as the "themes" test below).
        await page.waitForFunction(
            (id) => (window as Partial<SpecWin>).__glThemeEvents?.applied?.includes(id) === true,
            START.id,
            { timeout: 20000 }
        );

        // profile-sprite-loader injects <svg data-geoleaf-sprite="profile">
        // (icons.spriteUrl). A SINGLE copy: the loader is called once PER LAYER
        // and every consumer (legend-symbols, maplibre-poi-icons,
        // isProfileSpriteReady) reads it via `document.querySelector` — several
        // roots and they resolve against an arbitrary copy. `toHaveCount(1)`
        // locks uniqueness on top of presence (the previous `toBeAttached` could
        // not even evaluate: 40 roots = strict mode violation).
        const sprite = page.locator('svg[data-geoleaf-sprite="profile"]');
        await expect(sprite).toHaveCount(1, { timeout: 15000 });
        const symbolCount = await sprite.locator("symbol").count();
        expect(symbolCount).toBeGreaterThan(0);

        // ⚠️ PRECONDITION to establish explicitly — it was missing, and that is
        // what reddened the rest of the test. It is NOT the sprite-injection
        // memoisation: that removes no `registerSpriteIcons` call (each caller
        // still chains its own `.then()`), and the switch below does register
        // the taxonomy's prefixed images WITH the memoisation in place.
        //
        // `map.addImage` is only called by `ensureLayerSpriteIcons`
        // (maplibre-poi-icons.ts), which returns immediately when the data
        // carries NO `symbolId` feature — and `symbolId` is only injected
        // (`loader/single-layer.ts`, `injectSymbolIds`) for a
        // `showIconsOnMap: true` layer. A profile's DEFAULT theme may show
        // none: the test would then expect an effect whose cause it had never
        // set.
        //
        // We switch to a theme that shows such a layer: exactly the scenario
        // `ensureLayerSpriteIcons` documents ("a POI layer loaded without a
        // basemap change (e.g. a data-theme switch) would render no icons").
        // The assertion itself is unchanged.
        await pickTheme(page, ICON_THEME.id);

        // Did the click REACH `ThemeSelector.setTheme`? `geoleaf:theme:applying`
        // is dispatched in the same turn as the handler (core.ts, before any
        // await), so its absence signs a swallowed click — not a broken icon
        // registrar. Without this anchor point, the failure landed 15 s later on
        // `listImages()`, naming the wrong cause: exactly the documented failure
        // mode.
        await page.waitForFunction(
            (id) => (window as Partial<SpecWin>).__glThemeEvents?.applying?.includes(id) === true,
            ICON_THEME.id,
            { timeout: 10000 }
        );

        // maplibre-poi-icons registers each <symbol id> via map.addImage →
        // under the taxonomy.icons.symbolPrefix prefix.
        await page.waitForFunction(
            (prefix) => {
                const native = (window as Win<Api>).GeoLeaf.Core.getMap().getNativeMap();
                let imgs: string[];
                try {
                    imgs = native.listImages ? native.listImages() : [];
                } catch {
                    imgs = [];
                }
                return imgs.some((id) => String(id).startsWith(prefix));
            },
            SYMBOL_PREFIX,
            { timeout: 15000 }
        );
        const state = await readMapState(page);
        expect(state.images.some((id) => String(id).startsWith(SYMBOL_PREFIX))).toBeTruthy();
    });

    // ── themes: a profile WITHOUT a default theme ─────────────────────────────
    // 🛑 Reported by an integrator on 3.10.3: without `defaultTheme`, the reveal ran inside
    // `UIModule.init()` and dispatched `geoleaf:app:ready` before the legend, scale and
    // coordinates capabilities had subscribed to it — none of them ever mounted, and nothing
    // was logged. Seen red on the 3.10.6 deployment before the fix.
    test("themes: sans thème par défaut, la légende, l'échelle et les coordonnées sont montées", async ({
        page,
    }) => {
        await dropDefaultTheme(page);
        await bootMapStyleReady(page);
        expect(
            await page.evaluate(() => (window as SpecWin).__glDefaultThemeDropped)
        ).toBeGreaterThan(0);

        await expect(page.locator(".gl-scale-main-wrapper").first()).toBeVisible({
            timeout: 15000,
        });
        await expect(page.locator(".gl-scale-coordinates").first()).toBeVisible({
            timeout: 15000,
        });
        await page.waitForFunction(
            () => {
                const g = (window as EarlyWin<Partial<Api>>).GeoLeaf;
                return (g?.Legend?.getAllLayers?.()?.size ?? 0) > 0;
            },
            undefined,
            { timeout: 15000 }
        );

        // 🛑 And the map is the one of the theme it starts on — `themes[0]`, which theme-engine
        // applies. The kernel answered « no default theme » for this profile and loaded every
        // layer in the background: measured, 19 to 21 layers for a 7-layer theme, never the same
        // count twice. Let the idle loading run (it used to land within seconds), then compare.
        await page.waitForTimeout(5000);
        const { loaded, theme } = await page.evaluate(() => {
            const g = (window as Win<Api>).GeoLeaf;
            const first = g.Config.getActiveProfile().themes.themes[0];
            return {
                loaded: g.GeoJSON.getAllLayers().map((l) => l.id),
                theme: (first?.layers ?? []).filter((l) => l.visible !== false).map((l) => l.id),
            };
        });
        expect(loaded.length).toBeGreaterThan(0);
        expect(loaded.filter((id) => !theme.includes(id))).toEqual([]);
    });

    // ── themes: a profile that declares none asks for no themes file ─────────────
    test("themes: un profil sans `themes` ne demande aucun `themes.json`", async ({
        page,
        context,
    }) => {
        // A modular profile carries its themes IN the bundle. Without them the theme selector,
        // mounted on app:ready, still asked the loader — which fell back to the legacy
        // `profiles/<id>/themes.json`: a 404, retried one second later, on every page load.
        const witness = await rewriteBundle(context, (bundle) => {
            Reflect.deleteProperty(bundle, "themes");
        });
        // ⚠️ The DECLARATION goes too. A profile that still names `Files.themesFile` while its
        // bundle carries no themes is not a profile without themes: it is one with a missing
        // resource, and the boot holds on its « missing resources » screen — measured.
        await context.route(`**${profilePath()}/profile.json**`, async (route) => {
            const profile = (await (await route.fetch()).json()) as {
                Files?: { themesFile?: string };
            };
            if (profile.Files) delete profile.Files.themesFile;
            await route.fulfill({ json: profile });
        });
        const asked: string[] = [];
        page.on("request", (request) => {
            if (/\/themes\.json(\?|$)/.test(request.url())) asked.push(request.url());
        });

        await armAppReadyWitness(page);
        await bootMapStyleReady(page);
        // The selector mounts on app:ready; the retry of a failed load came one second later.
        await waitAppReadyWitness(page);
        await page.waitForTimeout(1500);

        // The instrument: the page did boot on the profile without themes.
        expect(witness.served).toBeGreaterThan(0);
        expect(asked).toEqual([]);

        // 🛑 Every layer is drawn, in the background, and its switch says so. The panel used to keep
        // what it had read before the load: the layer on the map, its switch off, and a legend and
        // a table that found no layer to show.
        const drawn = () =>
            page.evaluate(() => {
                const { Layers } = (window as Win<Api>).GeoLeaf;
                const switches = [...document.querySelectorAll("[data-layer-id]")]
                    .map((row) => ({
                        id: (row as HTMLElement).dataset["layerId"] ?? "",
                        toggle: row.querySelector(".gl-layer-manager__item-toggle"),
                    }))
                    .filter(({ id, toggle }) => toggle && Layers.isVisible(id));
                return {
                    some: switches.length > 0,
                    off: switches
                        .filter(({ toggle }) => toggle?.getAttribute("aria-pressed") !== "true")
                        .map(({ id }) => id),
                };
            });
        await expect.poll(drawn, { timeout: 30_000 }).toEqual({ some: true, off: [] });
    });

    // ── themes: default theme applied + primary switch (DOM state) ──────────────
    test("themes: thème par défaut actif puis bascule primary (sélecteur)", async ({ page }) => {
        await bootMapStyleReady(page);
        const title = page.locator('button[data-gl-function="shell.title"]');
        await expect(title).toBeVisible({ timeout: 15000 });
        const active = page.locator('[data-gl-theme][aria-current="true"]');

        // The theme the profile starts on → named by the title, marked in its list.
        await expect(title).toContainText(START.label, { timeout: 10000 });
        await title.click();
        await expect(active).toHaveCount(1);
        await expect(active).toHaveAttribute("data-gl-theme", START.id);
        await title.click();

        // Switch to another primary theme → the active one follows the click.
        await pickTheme(page, OTHER.id);
        await expect(title).toContainText(OTHER.label, { timeout: 10000 });
        await title.click();
        await expect(active).toHaveCount(1);
        await expect(active).toHaveAttribute("data-gl-theme", OTHER.id);
    });
});
