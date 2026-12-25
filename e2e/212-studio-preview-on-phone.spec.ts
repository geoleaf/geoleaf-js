// Witness — on a phone, the button that previews a layer shows the map.
//
//   ① the studio's window covered the whole screen, preview included: the drawing was there, and
//      nobody could see it. While a preview is shown, a strip of the map stays in sight and the
//      data is framed inside it.
//   ② at 320 px the graduated assistant went past the right edge: nothing in the window is wider
//      than the window.

import type { Page } from "@playwright/test";

import { positionInExtent } from "./helpers/reference-profile.js";
import {
    NO_STUDIO,
    hasStudio,
    openStudio,
    serveWorkstation,
    waitForMap,
} from "./helpers/studio-workstation.js";
import { expect, test } from "./helpers/test.js";
import type { CoreMapApi, Win } from "./helpers/page-api.js";

const ORIGIN = "https://studio-phone.geoleaf.test";
// Made-up names, of no profile.
const LAYER = "reperes";
const COLUMN = "habitants";
const MIDDLE = positionInExtent(0.5, 0.5);
const COLLECTION = {
    type: "FeatureCollection",
    features: Array.from({ length: 20 }, (_, i) => ({
        type: "Feature",
        geometry: {
            type: "Point",
            coordinates: [MIDDLE.lng + (i % 5) * 0.4, MIDDLE.lat + Math.floor(i / 5) * 0.4],
        },
        properties: { [COLUMN]: 100 + i * i * 7 },
    })),
};

test.skip(!hasStudio, NO_STUDIO);
test.use({ serviceWorkers: "block", locale: "fr-FR", hasTouch: true });

/** Goes to the first tab of a depth whose id matches, through the list that stands for the bar. */
async function visitTab(page: Page, depth: number, id: string): Promise<void> {
    const list = page.locator(`#gl-studio-tabselect-${depth}`);
    const values = await list
        .locator("option")
        .evaluateAll((all) => all.map((o) => (o as HTMLOptionElement).value));
    const value = values.find((v) => v.toLowerCase().includes(id));
    expect(value, `onglet « ${id} » parmi ${values.join(", ")}`).toBeDefined();
    await list.selectOption(value ?? "");
}

/** Opens the studio, adds a layer of points and goes to its default style. */
async function openLayerStyle(page: Page): Promise<void> {
    await serveWorkstation(page.context(), ORIGIN, () => null);
    await page.goto(`${ORIGIN}/index.html`);
    await waitForMap(page);
    await openStudio(page);
    await visitTab(page, 0, "layers");
    await visitTab(page, 1, "_add");
    await page.fill("#gl-studio-new-layer", LAYER);
    await page.locator("#gl-studio-new-layer").press("Enter");
    await visitTab(page, 2, "data");
    await page
        .locator('.gl-studio input[type="file"]')
        .first()
        .setInputFiles({
            name: `${LAYER}.geojson`,
            mimeType: "application/geo+json",
            buffer: Buffer.from(JSON.stringify(COLLECTION)),
        });
    await expect(page.locator(".gl-studio")).toContainText(COLUMN);
    await visitTab(page, 2, "styles");
    await visitTab(page, 3, "default");
}

for (const width of [320, 390]) {
    test(`à ${width} px, l'aperçu se voit et l'assistant tient dans la fenêtre`, async ({
        page,
    }) => {
        await page.setViewportSize({ width, height: 760 });
        await openLayerStyle(page);

        // ② Every control of the style's tab ends inside the window.
        const window_ = page.locator(".gl-studio-dialog");
        await expect(page.locator('select[id$="-grad-field"]')).toBeAttached();
        const past = await window_.evaluate((dialog) => {
            const edge = dialog.getBoundingClientRect().right + 1;
            return [...dialog.querySelectorAll("fieldset, select, input, button")]
                .filter((e) => e.getBoundingClientRect().right > edge)
                .map((e) => e.id || e.className);
        });
        expect(past, "contrôles qui dépassent à droite").toEqual([]);

        // ① The data is drawn on a part of the map the window does not cover.
        await page.locator(".gl-studio-preview button", { hasText: "Voir sur la carte" }).click();
        await expect(window_).toHaveAttribute("data-previewing", "");
        await expect
            .poll(() =>
                page.evaluate(
                    ([first, last]) => {
                        const map = (globalThis as Win<CoreMapApi>).GeoLeaf.Core.getMap();
                        const box = map.getNativeMap().getContainer().getBoundingClientRect();
                        return [first, last].every((at) => {
                            const p = map.getNativeMap().project(at as [number, number]);
                            const hit = document.elementFromPoint(box.left + p.x, box.top + p.y);
                            return hit !== null && !hit.closest(".gl-studio-dialog");
                        });
                    },
                    [COLLECTION.features[0], COLLECTION.features[19]].map(
                        (f) => f?.geometry.coordinates ?? []
                    )
                )
            )
            .toBe(true);
    });
}
