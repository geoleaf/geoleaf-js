/**
 * 196 — THE TERRAIN COMES BACK DRESSED AFTER A LOST GRAPHICS CONTEXT
 *
 * A browser takes a page's WebGL context back — a tab asleep, a driver reset — and gives another.
 * The engine puts the terrain back on it by itself, with the drape textures of the context it
 * lost: nothing can be written in them any more, and each tile showed whatever texture was bound
 * last. On a real map, that was the glyph sheet — giant letters over the relief.
 *
 * What is demanded of the screen: the same ground, pixel for pixel, before the loss and after it.
 * The ground is local and a checkerboard — of one color, a tile dressed in its neighbor's texture
 * looked right, and this spec was green over the defect.
 */
import type { Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { bootMapUntilLoaded } from "./helpers/boot.js";
import { awaitSettledCamera } from "./helpers/camera.js";
import { serveBasemapTilesLocally } from "./helpers/basemap.js";
import { flatDemTile } from "./helpers/dem-tile.js";
import type { CoreMapApi, Win } from "./helpers/page-api.js";
import { REFERENCE_PROFILE } from "./helpers/reference-profile.js";

test.use({ baseURL: baseURL("core"), serviceWorkers: "block" });

/** What this spec calls on the page. */
interface Api extends CoreMapApi {
    Baselayers: {
        getActiveKey(): string | null;
        setBaseLayer(key: string): unknown;
        registerBaseLayer(key: string, definition: Record<string, unknown>): unknown;
    };
}

/** In the South Pacific, away from any land: nothing of the profile is drawn over the ground. */
const VIEW = { center: { lng: -123, lat: -48.5 }, zoom: 12, pitch: 45, bearing: 0 };
/** Sea level everywhere; and, a level elevation tile being also a plain picture, two images. */
const LEVEL = flatDemTile(0);
const IMAGES = [flatDemTile(0), flatDemTile(-20000)] as const;

/** Moves to the view and waits for what it asks for to be drawn. */
async function settleOn(page: Page, zoom: number): Promise<void> {
    await page.evaluate(
        (view) =>
            new Promise<void>((resolve) => {
                const map = (window as Win<Api>).GeoLeaf.Core.getMap().getNativeMap();
                map.jumpTo(view);
                map.once("idle", () => resolve());
                map.triggerRepaint();
            }),
        { ...VIEW, zoom }
    );
}

/** The share of the middle of the screen that is the same on two captures. */
async function sameShare(page: Page, before: Buffer): Promise<number> {
    const now = await page.screenshot();
    return page.evaluate(
        async (pngs) => {
            const middles = await Promise.all(
                pngs.map(async (png) => {
                    const bytes = Uint8Array.from(atob(png), (c) => c.charCodeAt(0));
                    const image = await createImageBitmap(new Blob([bytes]));
                    const canvas = new OffscreenCanvas(image.width, image.height);
                    const context = canvas.getContext("2d");
                    if (!context) throw new Error("pas de contexte 2D");
                    context.drawImage(image, 0, 0);
                    const [w, h] = [Math.floor(image.width / 3), Math.floor(image.height / 3)];
                    return context.getImageData(w, h, w, h).data;
                })
            );
            const [a, b] = [middles[0] ?? [], middles[1] ?? []];
            let same = 0;
            for (let at = 0; at < a.length; at += 4) {
                const near = [0, 1, 2].every(
                    (i) => Math.abs((a[at + i] ?? 0) - (b[at + i] ?? 0)) <= 12
                );
                if (near) same += 1;
            }
            return same / (a.length / 4);
        },
        [before.toString("base64"), now.toString("base64")]
    );
}

test("contexte graphique perdu puis rendu : le relief retrouve l'image du sol", async ({
    page,
    context,
}) => {
    await serveBasemapTilesLocally(context, REFERENCE_PROFILE);
    await context.route("**/__e2e_context__/dem/**", (route) =>
        route.fulfill({ contentType: "image/png", body: LEVEL })
    );
    await context.route("**/__e2e_context__/image/**", (route) => {
        const [x = 0, y = 0] = (
            route
                .request()
                .url()
                .match(/\d+(?=[/.])/g) ?? []
        )
            .slice(-2)
            .map(Number);
        const body = IMAGES[(x + y) % 2 === 0 ? 0 : 1];
        return route.fulfill({ contentType: "image/png", body });
    });
    await bootMapUntilLoaded(page);
    await awaitSettledCamera(page);
    await page.evaluate(() => {
        const { Baselayers } = (window as Win<Api>).GeoLeaf;
        const at = (kind: string) => `${location.origin}/__e2e_context__/${kind}/{z}/{x}/{y}.png`;
        Baselayers.registerBaseLayer("e2e-context", {
            id: "e2e-context",
            label: "e2e-context",
            url: at("image"),
            attribution: "© E2E",
            terrain: { enabled: true, demUrl: at("dem"), default3D: true, pitch: 45 },
        });
        Baselayers.setBaseLayer("e2e-context");
    });
    await expect
        .poll(() => page.evaluate(() => (window as Win<Api>).GeoLeaf.Baselayers.getActiveKey()))
        .toBe("e2e-context");
    // Twice: the terrain comes with the first rest above its zoom floor, its tiles with the next.
    await settleOn(page, VIEW.zoom);
    await settleOn(page, VIEW.zoom + 0.3);
    const before = await page.screenshot();

    await page.evaluate(
        () =>
            new Promise<void>((resolve) => {
                const map = (window as Win<Api>).GeoLeaf.Core.getMap().getNativeMap();
                const gl = map.getCanvas().getContext("webgl2");
                const lose = gl?.getExtension("WEBGL_lose_context");
                if (!lose) throw new Error("WEBGL_lose_context absent");
                map.once("webglcontextrestored", () => map.once("idle", () => resolve()));
                map.once("webglcontextlost", () => setTimeout(() => lose.restoreContext(), 200));
                lose.loseContext();
            })
    );

    const terrain = await page.evaluate(
        () => !!(window as Win<Api>).GeoLeaf.Core.getMap().getNativeMap().getTerrain()
    );
    expect(terrain, "le relief n'est pas revenu").toBe(true);
    await expect
        .poll(() => sameShare(page, before), { message: "le relief porte une autre image" })
        .toBeGreaterThan(0.95);
});
