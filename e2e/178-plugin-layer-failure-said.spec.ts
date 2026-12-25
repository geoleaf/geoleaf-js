/**
 * A layer drawn by a plugin that reads its file by itself, when the file does not come: refused,
 * unreadable or out of reach. The map says it in the same message as for any other layer, once,
 * and without a word of the technical cause. Off the network, a file that is not kept on the
 * device says nothing: it is not the layer that failed.
 */
import type { BrowserContext, Page, Route } from "@playwright/test";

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
    rewriteBundle,
    themeShowing,
    themes,
} from "./helpers/reference-profile.js";
import { recordToasts } from "./helpers/toasts.js";

test.use({ baseURL: baseURL("full"), serviceWorkers: "block" });

type Api = CoreMapApi & {
    ThemeSelector: { setTheme(id: string): Promise<unknown> };
    plugins: { load(id: string): Promise<unknown> };
};

const FILE_URL = "https://e2e-image.invalid/private-token/altitudes.tif";
const IMAGE = layerWith(
    { where: (layer) => /\.tiff?$/.test(String(layer.data?.url ?? "")) },
    "une couche lue dans un fichier image par un greffon"
);
const LOCAL = layerWith({ localFile: true }, "une couche lue dans un fichier du profil");
const THEME = themeShowing(IMAGE.id);
const OTHER = themes().find((theme) => theme.id !== THEME.id) ?? THEME;
const LABEL = String(IMAGE.label);

/** Boots on a theme that shows these layers alone, the image's file answered by `answer`. */
async function bootShowing(
    page: Page,
    context: BrowserContext,
    shown: readonly string[],
    answer: (route: Route) => Promise<void>
): Promise<() => Promise<string[]>> {
    await page.route(`${FILE_URL}*`, answer);
    await serveBasemapTilesLocally(context, REFERENCE_PROFILE);
    const toasts = await recordToasts(page);
    const witness = await rewriteBundle(page, (bundle) => {
        const data = bundleLayer(bundle, IMAGE).data;
        const theme = bundle.themes.themes.find((t) => t.id === THEME.id);
        const other = bundle.themes.themes.find((t) => t.id === OTHER.id);
        if (!data || !theme || !other) throw new Error("178: the bundle is not the one expected");
        data.url = FILE_URL;
        bundle.themes.defaultTheme = THEME.id;
        theme.layers = shown.map((id) => ({ id, visible: true }));
        other.layers = [{ id: IMAGE.id, visible: true }];
    });
    await installSignals(page);
    await bootPage(page);
    expect(witness.served, "the bundle was rewritten").toBeGreaterThan(0);
    return toasts;
}

const setTheme = (page: Page, id: string) =>
    page.evaluate((theme) => (window as Win<Api>).GeoLeaf.ThemeSelector.setTheme(theme), id);

const refuse = (route: Route) => route.fulfill({ status: 403, body: "" });

const CASES: [string, (route: Route) => Promise<void>][] = [
    ["refused", refuse],
    [
        "unreadable",
        (route) =>
            route.fulfill({
                status: 206,
                headers: { "Content-Range": "bytes 0-63/64", "Access-Control-Allow-Origin": "*" },
                contentType: "image/tiff",
                body: Buffer.alloc(64, 0x41),
            }),
    ],
    ["out of reach", (route) => route.abort()],
    // The connection is taken and nothing is ever sent back.
    ["never answered", () => new Promise<void>(() => {})],
];

for (const [name, answer] of CASES) {
    test(`file ${name}: said once, by name, without its cause`, async ({ page, context }) => {
        test.slow();
        const toasts = await bootShowing(page, context, [IMAGE.id], answer);
        const said = async () => (await toasts()).filter((m) => m.includes(LABEL));
        await expect.poll(async () => (await said()).length, { timeout: 40_000 }).toBe(1);
        // Asked again by another theme: a layer already named is not named twice.
        await setTheme(page, OTHER.id);
        await page.waitForTimeout(1_500);
        expect(await said()).toHaveLength(1);
        expect((await toasts()).join(" ")).not.toMatch(/https?:|\.tif|private|error|status|40\d/i);
    });
}

test("beside a layer whose data does not come: one message for both", async ({ page, context }) => {
    await page.route(`**${layerDataPath(LOCAL)}*`, (route) => route.abort());
    const toasts = await bootShowing(page, context, [LOCAL.id, IMAGE.id], refuse);
    const said = async () => (await toasts()).filter((m) => m.includes(LABEL));
    await expect.poll(async () => (await said()).length, { timeout: 20_000 }).toBe(1);
    expect((await said())[0]).toContain(String(LOCAL.label));
    expect((await toasts()).filter((m) => m.includes(String(LOCAL.label)))).toHaveLength(1);
});

test("off the network: nothing is said of the layer, and the theme counts none", async ({
    page,
    context,
}) => {
    const toasts = await bootShowing(page, context, [LOCAL.id], (route) => route.abort());
    const applied = (theme: { label: string }) => async () =>
        (await toasts()).find((m) => m.includes(theme.label) && m.includes("appliqué")) ?? "";
    // One layer, then none: both counts are worded for what they are.
    await expect.poll(applied(THEME), { timeout: 20_000 }).toContain("(1 couche visible)");
    await page.evaluate(() => (window as Win<Api>).GeoLeaf.plugins.load("cog"));
    await context.setOffline(true);
    await setTheme(page, OTHER.id);
    await expect.poll(applied(OTHER), { timeout: 20_000 }).toContain("(aucune couche visible)");
    expect((await toasts()).filter((m) => m.includes(LABEL))).toEqual([]);

    // Back on the network, the file still does not come: now it is said.
    await context.setOffline(false);
    await setTheme(page, THEME.id);
    await setTheme(page, OTHER.id);
    await expect
        .poll(async () => (await toasts()).filter((m) => m.includes(LABEL)).length, {
            timeout: 20_000,
        })
        .toBe(1);
});
