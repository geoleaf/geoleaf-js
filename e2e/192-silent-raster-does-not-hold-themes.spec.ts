/**
 * 192 — A SILENT HOST DOES NOT HOLD THE THEMES
 *
 * A layer whose file never answers was waited for by the boot, then again by the theme: the
 * choice of map came after sixteen seconds instead of four. A batch now goes on without a layer that
 * stops progressing, and a layer being loaded is not loaded a second time.
 */
import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { serveBasemapTilesLocally } from "./helpers/basemap.js";
import {
    REFERENCE_PROFILE,
    layerWith,
    rewriteBundle,
    themeShowing,
} from "./helpers/reference-profile.js";

test.use({
    baseURL: baseURL("full"),
    serviceWorkers: "block",
    viewport: { width: 1600, height: 900 },
});

/** One silent host was worth two waits of ten seconds: one alone would already be too long. */
const PATIENCE_MS = 9_000;

test("un fichier d'image muet ne retient pas le choix de la carte", async ({ page, context }) => {
    await serveBasemapTilesLocally(context, REFERENCE_PROFILE);
    const layer = layerWith(
        { where: (l) => l["plugin"] === "cog" && typeof l.data?.["url"] === "string" },
        "une couche GeoTIFF distante"
    );
    const theme = themeShowing(layer.id);
    await rewriteBundle(context, (bundle) => {
        bundle.themes.defaultTheme = theme.id;
    });
    let asked = 0;
    let askedAt = 0;
    // Never answered: the host is silent, not down.
    await context.route(`${String(layer.data?.["url"])}**`, () => {
        asked += 1;
        askedAt ||= Date.now();
    });
    await page.goto("/");
    await expect.poll(() => asked, { timeout: 30_000 }).toBeGreaterThan(0);
    // The title offers the maps of the profile once they are known.
    await expect(page.locator('button[data-gl-function="shell.title"]')).toBeVisible({
        timeout: 30_000,
    });
    expect(Date.now() - askedAt).toBeLessThan(PATIENCE_MS);
    expect(asked, "le fichier muet est redemandé").toBe(1);
});
