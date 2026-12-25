/**
 * 202 — A VERTEX CLOSE TO THE LAST ONE IS A VERTEX
 *
 * The drawing engine took a click within 40 px of the last vertex for the gesture that ends the
 * line: a bend was lost, and the form opened on an unfinished line.
 */
import type { Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { acceptEveryGeometry, armEditor } from "./helpers/editor.js";
import { awaitSettledCamera } from "./helpers/camera.js";
import { serveBasemapTilesLocally } from "./helpers/basemap.js";
import type { CoreMapApi, Win } from "./helpers/page-api.js";
import { REFERENCE_PROFILE } from "./helpers/reference-profile.js";

test.use({ baseURL: baseURL("full"), serviceWorkers: "block" });

const FORM = ".gl-form-modal-panel";

/** The drawing engine's source, read through whichever of its two faces is there. */
interface DrawnSource {
    serialize?: () => { data?: DrawnData };
    _data?: DrawnData;
}
interface DrawnData {
    features?: { geometry: { coordinates: [number, number][] } }[];
}

/**
 * How many DISTINCT positions the line being drawn has, the pointer's own included: the engine
 * keeps the last one under the pointer until the line ends.
 */
const drawnPositions = (page: Page) =>
    page.evaluate(() => {
        const map = (window as Win<CoreMapApi>).GeoLeaf.Core.getMap().getNativeMap();
        const src = map.getSource("td-linestring") as DrawnSource | undefined;
        const data = src?.serialize?.().data ?? src?._data;
        const line = data?.features?.[0]?.geometry.coordinates ?? [];
        return new Set(line.map((c) => c.join())).size;
    });

test("🛑 trois sommets à 25 px l'un de l'autre tracent la ligne, sans la finir", async ({
    page,
    context,
}) => {
    await serveBasemapTilesLocally(context, REFERENCE_PROFILE);
    const witness = await acceptEveryGeometry(context);
    await page.goto("/");
    await armEditor(page);
    expect(witness.widened).toBeGreaterThan(0);
    await page.locator('button.gl-editor-tool-btn[data-tool="polyline"]').click();
    await awaitSettledCamera(page);

    // 25 px apart: under the engine's own 40, over the 12 the editor asks for.
    const at = { x: 640, y: 420 };
    for (const step of [0, 25, 50]) {
        await page.mouse.move(at.x + step, at.y + step / 5, { steps: 3 });
        await page.mouse.click(at.x + step, at.y + step / 5);
    }
    await page.mouse.move(at.x + 150, at.y, { steps: 4 });
    await expect(page.locator(FORM), "the line is still being drawn").toHaveCount(0);
    await expect.poll(() => drawnPositions(page)).toBe(4);
});
