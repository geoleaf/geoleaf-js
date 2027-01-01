/**
 * What the screen says, and does, when something the map asked for does not come.
 *
 * 1. A vector basemap whose style document is refused ONCE. The engine reports the refusal and
 *    asks no more: the map booted without a basemap and stayed so, its layers drawn on nothing.
 *    A bounded retry brings the basemap back.
 * 2. The same style refused every time: the map says so, once, naming the basemap.
 * 3. A raster basemap none of whose tiles come: said once — in other words when its server only
 *    answers « not found », which the engine reports as no error. ONE missing tile says nothing.
 * 4. Layers whose data does not come, at boot and on a theme change: one message naming them,
 *    no second one for a layer already named, and no « theme applied » beside it. The theme
 *    applied again says how many layers it does show.
 * 5. Layers drawn from tiles, raster and vector, whose tiles do not come: one message for both.
 *    Nothing when the device is off the network.
 */
import type { Page, Route } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { serveBasemapTilesLocally } from "./helpers/basemap.js";
import { bootPage, installSignals } from "./helpers/mount.js";
import type { CoreMapApi, Win } from "./helpers/page-api.js";
import {
    REFERENCE_PROFILE,
    bundleLayer,
    layerDataPath,
    layerWith,
    layers,
    readsLocalGeoJson,
    rewriteBundle,
    themeShowing,
    themes,
    visibleLayerIds,
} from "./helpers/reference-profile.js";
import type { ProfileTheme } from "./helpers/reference-profile.js";
import { recordToasts } from "./helpers/toasts.js";

test.use({ baseURL: baseURL("core"), serviceWorkers: "block" });

type Api = CoreMapApi & { ThemeSelector: { setTheme(id: string): Promise<unknown> } };

/** The layers read from a file of the profile: what a route can refuse without a third party. */
const LOCAL = new Set(
    layers()
        .filter((layer) => readsLocalGeoJson(layer))
        .map((layer) => layer.id)
);
const STYLE_URL = "https://e2e.invalid/style.json";
const TILE_HOST = "https://e2e-tiles.invalid";
const LABEL = "Fond de preuve";
const STYLE = {
    version: 8,
    name: "e2e-basemap",
    sources: {},
    layers: [{ id: "e2e-bg", type: "background", paint: { "background-color": "#cfe8cf" } }],
};

/** A 1×1 PNG: a valid answer for any tile. */
const PIXEL = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
    "base64"
);

/** Boots on a basemap of the spec's own, in place of the profile's default one. */
async function bootOn(page: Page, own: { style: string } | { url: string }): Promise<void> {
    const witness = await rewriteBundle(page, (bundle) => {
        for (const basemap of Object.values(bundle.basemaps.basemaps))
            basemap.defaultBasemap = false;
        bundle.basemaps.basemaps["e2e"] = {
            id: "e2e",
            label: LABEL,
            defaultBasemap: true,
            ...("style" in own ? { type: "maplibre" } : {}),
            ...own,
        };
    });
    await installSignals(page);
    await bootPage(page);
    expect(witness.served, "the bundle was rewritten").toBeGreaterThan(0);
}

const styleName = (page: Page): Promise<string | undefined> =>
    page.evaluate(() => (window as Win<Api>).GeoLeaf.Core.getMap().getNativeMap().getStyle()?.name);

test.describe("a basemap that does not come", () => {
    test("style refused once: the basemap comes back by itself, and nothing is said", async ({
        page,
    }) => {
        let asked = 0;
        await page.route(STYLE_URL, (route) => {
            asked += 1;
            return asked === 1
                ? route.fulfill({ status: 504, body: "" })
                : route.fulfill({ json: STYLE });
        });
        const toasts = await recordToasts(page);
        await bootOn(page, { style: STYLE_URL });
        await expect
            .poll(() => styleName(page), { message: "the basemap never came", timeout: 14_000 })
            .toBe(STYLE.name);
        expect(asked).toBe(2);
        expect((await toasts()).filter((m) => m.includes(LABEL))).toEqual([]);
    });

    test("style refused every time: said once, by name, after a bounded number of tries", async ({
        page,
    }) => {
        let asked = 0;
        await page.route(STYLE_URL, (route) => {
            asked += 1;
            return route.fulfill({ status: 504, body: "" });
        });
        const toasts = await recordToasts(page);
        await bootOn(page, { style: STYLE_URL });
        const said = async () => (await toasts()).filter((m) => m.includes(LABEL));
        await expect.poll(async () => (await said()).length, { timeout: 14_000 }).toBe(1);
        await page.waitForTimeout(6_000);
        expect(asked, "the tries are bounded").toBe(3);
        expect(await said()).toHaveLength(1);
    });

    for (const [name, status, broken, count] of [
        ["no tile comes: said once, by name", 503, () => true, 1],
        ["every tile is « not found »: said once, by name", 404, () => true, 1],
        ["one tile is missing: nothing is said", 503, (n: number) => n === 1, 0],
        ["one tile is « not found »: nothing is said", 404, (n: number) => n === 1, 0],
    ] as const) {
        test(name, async ({ page }) => {
            let asked = 0;
            await page.route(`${TILE_HOST}/**`, (route) => {
                asked += 1;
                if (broken(asked)) return route.fulfill({ status, body: "" });
                return route.fulfill({ contentType: "image/png", body: PIXEL });
            });
            const toasts = await recordToasts(page);
            await bootOn(page, { url: `${TILE_HOST}/{z}/{x}/{y}.png` });
            await expect.poll(() => asked, { timeout: 14_000 }).toBeGreaterThan(2);
            const said = async () => (await toasts()).filter((m) => m.includes(LABEL));
            if (count > 0)
                await expect
                    .poll(async () => (await said()).length, { timeout: 14_000 })
                    .toBe(count);
            // More tiles are asked for: a message repeated at each move would show here.
            await page.evaluate(() => {
                (window as Win<Api>).GeoLeaf.Core.getMap().getNativeMap().jumpTo({ zoom: 6 });
            });
            await page.waitForTimeout(6_000);
            expect(await said()).toHaveLength(count);
        });
    }
});

test.describe("layers that do not come", () => {
    /** Two layers a theme shows, read from local files. */
    const BOOT = themes().find(
        (theme) => visibleLayerIds(theme).filter((id) => LOCAL.has(id)).length >= 2
    );
    /** A theme that shows a local layer the boot theme does not, and one of the boot's. */
    const NEXT = themes().find((theme) => {
        const ids = visibleLayerIds(theme).filter((id) => LOCAL.has(id));
        const boot = BOOT ? visibleLayerIds(BOOT) : [];
        return ids.some((id) => boot.includes(id)) && ids.some((id) => !boot.includes(id));
    });

    test("at boot and on a theme change: one message, naming them, never twice", async ({
        page,
        context,
    }) => {
        if (!BOOT || !NEXT) throw new Error("175: the reference profile lacks the two themes");
        await serveBasemapTilesLocally(context, REFERENCE_PROFILE);
        const label = (id: string) => layers().find((l) => l.id === id)?.label ?? id;
        const first = visibleLayerIds(BOOT).filter((id) => LOCAL.has(id));
        const second = visibleLayerIds(NEXT).filter((id) => LOCAL.has(id) && !first.includes(id));
        for (const id of [...first, ...second]) {
            const layer = layers().find((l) => l.id === id);
            if (layer) await page.route(`**${layerDataPath(layer)}*`, (route) => route.abort());
        }
        const toasts = await recordToasts(page);
        await rewriteBundle(page, (bundle) => {
            bundle.themes.defaultTheme = BOOT.id;
        });
        await installSignals(page);
        await bootPage(page);
        const naming = async (id: string) =>
            (await toasts()).filter((m) => m.includes(String(label(id))));
        const boot = first[0] as string;
        await expect.poll(async () => (await naming(boot)).length, { timeout: 20_000 }).toBe(1);
        const [said] = await naming(boot);
        for (const id of first) expect(said, "every layer in the one message").toContain(label(id));

        await page.evaluate(
            (id) => (window as Win<Api>).GeoLeaf.ThemeSelector.setTheme(id),
            NEXT.id
        );
        const next = second[0] as string;
        await expect.poll(async () => (await naming(next)).length, { timeout: 20_000 }).toBe(1);
        await page.waitForTimeout(1_500);
        expect(await naming(boot), "a layer already named is not named again").toHaveLength(1);

        const applied = async (theme: ProfileTheme) =>
            (await toasts()).filter((m) => m.includes(theme.label) && m.includes("appliqué"));
        for (const theme of [BOOT, NEXT])
            expect(await applied(theme), "no « theme applied » beside failures").toEqual([]);
        await page.evaluate(
            (id) => (window as Win<Api>).GeoLeaf.ThemeSelector.setTheme(id),
            NEXT.id
        );
        await expect.poll(async () => (await applied(NEXT)).length, { timeout: 20_000 }).toBe(1);
        // Neither the ones that failed, nor those that declare nothing to read and are born empty:
        // the layer the routes are drawn on carries a credit, and no source.
        const CREDIT = new Set(["licence", "attribution"]);
        const shown = visibleLayerIds(NEXT).filter(
            (id) =>
                !LOCAL.has(id) &&
                Object.keys(layers().find((l) => l.id === id)?.data ?? {}).some(
                    (key) => !CREDIT.has(key)
                )
        ).length;
        expect((await applied(NEXT))[0], "the layers it does show").toContain(
            shown > 0 ? `(${shown} ` : "(aucune couche visible)"
        );
    });
});

test.describe("layers drawn from tiles that do not come", () => {
    const RASTER = layerWith(
        { where: (layer) => layer.plugin === undefined && layer.data?.raster !== undefined },
        "une couche raster (`data.raster`)"
    );
    const VECTOR = layerWith({ vectorTiles: true }, "une couche de tuiles vectorielles");
    const THEME = themeShowing(VECTOR.id);
    const LABELS = [String(RASTER.label), String(VECTOR.label)];

    /** Boots on a theme that shows both layers, their tiles answered by `answer`. */
    async function bootOnTiles(
        page: Page,
        answer: (route: Route, asked: number) => Promise<void>
    ): Promise<{ toasts: () => Promise<string[]>; asked: () => number }> {
        let asked = 0;
        await page.route(`${TILE_HOST}/**`, (route) => answer(route, (asked += 1)));
        await serveBasemapTilesLocally(page.context(), REFERENCE_PROFILE);
        const toasts = await recordToasts(page);
        const witness = await rewriteBundle(page, (bundle) => {
            const raster = bundleLayer(bundle, RASTER).data?.raster;
            const vector = bundleLayer(bundle, VECTOR).data?.vectorTiles;
            if (!raster || !vector) throw new Error("175: the layers are not the ones expected");
            raster["url"] = `${TILE_HOST}/raster/{z}/{x}/{y}.png`;
            vector.tilesUrl = `${TILE_HOST}/vector/{z}/{x}/{y}.pbf`;
            bundle.themes.defaultTheme = THEME.id;
            const theme = bundle.themes.themes.find((t) => t.id === THEME.id);
            theme?.layers.push({ id: RASTER.id, visible: true });
        });
        await installSignals(page);
        await bootPage(page);
        expect(witness.served, "the bundle was rewritten").toBeGreaterThan(0);
        return { toasts, asked: () => asked };
    }

    for (const status of [503, 404]) {
        test(`answered ${status}: one message for both, never twice`, async ({ page }) => {
            const { toasts } = await bootOnTiles(page, (route) =>
                route.fulfill({ status, body: "" })
            );
            const said = async () =>
                (await toasts()).filter((m) => LABELS.some((label) => m.includes(label)));
            await expect.poll(async () => (await said()).length, { timeout: 20_000 }).toBe(1);
            await page.evaluate(() => {
                (window as Win<Api>).GeoLeaf.Core.getMap().getNativeMap().jumpTo({ zoom: 5 });
            });
            await page.waitForTimeout(6_000);
            const all = await said();
            expect(all).toHaveLength(1);
            for (const label of LABELS) expect(all[0]).toContain(label);
        });
    }

    test("off the network, tiles that are not kept say nothing", async ({ page, context }) => {
        const { toasts, asked } = await bootOnTiles(page, (route, n) =>
            n <= 2 && route.request().url().includes("/raster/")
                ? route.fulfill({ contentType: "image/png", body: PIXEL })
                : route.abort()
        );
        await context.setOffline(true);
        const before = asked();
        await page.evaluate(() => {
            (window as Win<Api>).GeoLeaf.Core.getMap().getNativeMap().jumpTo({ zoom: 6 });
        });
        await expect.poll(asked, { timeout: 14_000 }).toBeGreaterThan(before);
        await page.waitForTimeout(6_000);
        expect((await toasts()).filter((m) => LABELS.some((label) => m.includes(label)))).toEqual(
            []
        );
    });
});
