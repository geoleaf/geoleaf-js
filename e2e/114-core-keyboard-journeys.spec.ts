// Keyboard-only journeys through the core's own surfaces: an entity's gallery and its viewer,
// the filter tree, a layer, the basemap.
//
// WHY. The core's panels were built for the pointer: a gallery of `<div>`s no key reached, an
// arrow of the filter tree that said neither its name nor its state, a layer toggle named the
// same on every row. These journeys are played with the keyboard ALONE once the page is up —
// no click, no `element.focus()`, names read from the accessibility tree (`getByRole`) — and
// each asserts where the focus IS after the key, because a lost focus is the defect a keyboard
// user cannot recover from without starting the page over.
//
// The entity journey opens its side panel through the public API: reaching an entity from the
// map with the keyboard is `113-map-access-keyboard`'s journey, and no entity of the shipped
// profiles carries a gallery — adding one would change what ships to satisfy a test. What is
// played here starts in the panel, where the gallery is.

import { test, expect } from "./helpers/test.js";
import type { Locator, Page } from "@playwright/test";
import { baseURL } from "./helpers/base-url.js";
import { installSignals, bootPage } from "./helpers/mount.js";
import { armAppReadyWitness, waitAppReadyWitness } from "./helpers/boot.js";
import { tabTo } from "./helpers/keyboard.js";
import { serveBasemapTilesLocally } from "./helpers/basemap.js";
import type { Win } from "./helpers/page-api.js";
import {
    REFERENCE_PROFILE,
    boundTaxonomy,
    positionInExtent,
    themeShowing,
} from "./helpers/reference-profile.js";
import { pickTheme } from "./helpers/shell.js";

/** The members of `GeoLeaf` the journeys call. */
interface JourneysApi {
    FeatureInfo: { openSidePanel(feature: unknown, config: unknown): unknown };
    Baselayers: { getActiveKey(): string | null };
}

/** Where the made-up entity stands: the middle of the profile's extent. */
const ENTITY_AT = positionInExtent(0.5, 0.5);

test.use({
    baseURL: baseURL("full"),
    serviceWorkers: "block",
    viewport: { width: 1440, height: 900 },
});

async function boot(page: Page): Promise<void> {
    await installSignals(page);
    await armAppReadyWitness(page);
    await bootPage(page);
    await waitAppReadyWitness(page);
    await expect(page.locator("#gl-loader")).toBeHidden({ timeout: 15_000 });
}

/**
 * Reaches a function of the ribbon with the keyboard alone: Tab to the row's one stop, then the
 * arrow until its button holds the focus.
 */
async function reachFunction(page: Page, target: Locator): Promise<void> {
    await expect(target).toBeVisible({ timeout: 10_000 });
    const isOnRow = (): Promise<boolean> =>
        page.evaluate(
            () =>
                document.activeElement?.matches('.gl-shell__ribbon [role="toolbar"] > button') ===
                true
        );
    for (let i = 0; i < 80 && !(await isOnRow()); i++) await page.keyboard.press("Tab");
    for (let i = 0; i < 12; i++) {
        if (await target.evaluate((el) => el === document.activeElement)) return;
        await page.keyboard.press("ArrowRight");
    }
    await expect(target, "not reached with the arrows").toBeFocused();
}

/** Whether the focus is inside `locator`. */
function holdsFocus(locator: Locator): Promise<boolean> {
    return locator.evaluate((el) => el.contains(document.activeElement));
}

test.describe("[a11y][keyboard] core journeys", () => {
    test("entity gallery → viewer → Escape → back on the image", async ({ page }) => {
        test.setTimeout(90_000);
        await boot(page);
        // Same-origin images: the shipped icons, which the CSP allows and the server holds.
        await page.evaluate(
            (lngLat) =>
                (window as Win<JourneysApi>).GeoLeaf.FeatureInfo.openSidePanel(
                    {
                        layerId: "kbd-e2e",
                        featureId: "kbd-1",
                        properties: {
                            title: "Entité au clavier",
                            galerie: ["icons/icon-192.png", "icons/icon-512.png"],
                        },
                        geometry: { type: "Point" },
                        lngLat,
                        point: { x: 0, y: 0 },
                    },
                    {
                        layerId: "kbd-e2e",
                        fields: [
                            { field: "title", type: "text", label: "Titre" },
                            { field: "galerie", type: "gallery", label: "Galerie" },
                        ],
                    }
                ),
            ENTITY_AT
        );
        const panel = page.locator(".gl-poi-sidepanel.open");
        await expect(panel).toBeVisible({ timeout: 10_000 });
        // The focus is on the close button of the pane that holds the card.
        const pane = page.locator(".gl-shell__pane", { has: panel });
        await expect(pane.locator(".gl-shell__pane-head button")).toBeFocused();

        // 1. The gallery's main image is a button Tab reaches, named by its position — and by
        // nothing else: the magnifier drawn over it is decoration, not part of its name.
        const image = panel.locator(".gl-poi-gallery__main");
        await expect(image).toHaveAccessibleName(/^\D*1\D+2$/);
        await tabTo(page, image, 30);

        // 2. Enter opens the viewer: a named modal dialog holding the focus.
        await page.keyboard.press("Enter");
        const viewer = page.getByRole("dialog").filter({ has: page.locator("img") });
        await expect(viewer).toBeVisible();
        await expect.poll(() => holdsFocus(viewer)).toBe(true);

        // 3. Escape closes it, and the focus is back on the image it was opened from.
        await page.keyboard.press("Escape");
        await expect(viewer).toBeHidden();
        await expect(image).toBeFocused();

        // 4. A thumbnail is a button too, and Enter makes it the main image.
        const second = panel.locator(".gl-poi-gallery__thumb").nth(1);
        await tabTo(page, second, 10);
        await page.keyboard.press("Enter");
        await expect(second).toHaveClass(/(^|\s)active(\s|$)/);
    });

    test("filter: its function → unfold a category → tick it → press a tag", async ({ page }) => {
        test.setTimeout(90_000);
        await boot(page);
        // A map whose points the taxonomy classifies, with sub-categories to unfold: the panel
        // offers the filters of the layers shown.
        const { layer } = boundTaxonomy({ geometry: "point" }, "une couche de points");
        await pickTheme(page, themeShowing(layer.id).id);

        // 1. The filter function is reached in the ribbon and opens its pane.
        await reachFunction(page, page.getByRole("button", { name: /^(Filtres|Filters)$/ }));
        await page.keyboard.press("Enter");
        const panel = page.locator("#gl-filter-panel");
        await expect(panel).toBeVisible({ timeout: 10_000 });

        // 2. The first arrow of the tree says what it unfolds and whether it is unfolded.
        const arrow = panel.getByRole("button", { name: /Sous-catégories|Subcategories/ }).first();
        await tabTo(page, arrow, 60);
        await expect(arrow).toHaveAttribute("aria-expanded", "false");
        await page.keyboard.press("Enter");
        await expect(arrow).toHaveAttribute("aria-expanded", "true");
        await expect(arrow).toBeFocused();

        // 3. Its first subcategory is ticked with Space.
        const sub = page.locator(`#${await arrow.getAttribute("aria-controls")}`);
        const box = sub.getByRole("checkbox").first();
        await tabTo(page, box, 10);
        const was = await box.isChecked();
        await page.keyboard.press("Space");
        await expect(box).toBeChecked({ checked: !was });
        await expect(box).toBeFocused();

        // 4. A tag says whether it is pressed, and Space toggles it.
        const tags = panel.locator("[aria-pressed]");
        if ((await tags.count()) > 0) {
            const tag = tags.first();
            const before = await tag.getAttribute("aria-pressed");
            await tabTo(page, tag, 80);
            await page.keyboard.press("Space");
            await expect(tag).toHaveAttribute("aria-pressed", before === "true" ? "false" : "true");
            await expect(tag).toBeFocused();
        }
    });

    test("layer: its function → section → the layer's own toggle → its state, focus kept", async ({
        page,
    }) => {
        test.setTimeout(90_000);
        await boot(page);

        await reachFunction(page, page.getByRole("button", { name: /^(Couches|Layers)$/ }));
        await page.keyboard.press("Enter");
        const manager = page.locator(".gl-layer-manager:visible").first();
        await expect(manager).toBeVisible({ timeout: 10_000 });

        // 1. Each layer's toggle carries the layer's name: a list of "Show layer" says nothing.
        const toggle = manager
            .getByRole("button", { name: /Afficher la couche|Show layer/ })
            .first();
        await expect(toggle).toBeVisible({ timeout: 10_000 });
        const name = (await toggle.getAttribute("aria-label")) ?? "";
        expect(name, "the toggle names its layer").toMatch(/(couche|layer)\s+\S/i);
        await tabTo(page, toggle, 80);

        // 2. Enter switches the layer; the state is said, and the focus stays on the toggle
        // while the layer loads.
        const before = await toggle.getAttribute("aria-pressed");
        await page.keyboard.press("Enter");
        await expect(toggle).not.toHaveAttribute("aria-pressed", String(before), {
            timeout: 15_000,
        });
        await expect(toggle).toBeFocused();
    });

    test("basemap: section → its named list → another basemap", async ({ page, context }) => {
        test.setTimeout(90_000);
        // A third-party tile server that does not answer keeps the style "not loaded", and the
        // switch waits on it: the basemap's latency is not this journey's subject.
        await serveBasemapTilesLocally(context, REFERENCE_PROFILE);
        await boot(page);
        const activeKey = () =>
            page.evaluate(() => (window as Win<JourneysApi>).GeoLeaf.Baselayers.getActiveKey());

        await reachFunction(page, page.getByRole("button", { name: /^(Couches|Layers)$/ }));
        await page.keyboard.press("Enter");
        const manager = page.locator(".gl-layer-manager:visible").first();
        await expect(manager).toBeVisible({ timeout: 10_000 });

        // 1. The basemap section unfolds from its header. Folded, its body is inert: the list is
        // out of the accessibility tree, so the header is found by its own role and state.
        const header = manager
            .getByRole("button", { name: /fond|basemap/i, expanded: false })
            .first();
        await tabTo(page, header, 300);
        const body = await header.getAttribute("aria-controls");
        await page.keyboard.press("Enter");
        await expect(page.locator(`[aria-controls="${body}"]`)).toHaveAttribute(
            "aria-expanded",
            "true"
        );
        const select = manager.getByRole("combobox", { name: /fond de carte|basemap/i });

        // 2. The list is reached with Tab, and an arrow key picks another basemap.
        // The basemap section comes after every layer row: a long walk, but the one there is.
        await tabTo(page, select, 300);
        // The list says which basemap is on before any key is pressed (WCAG 4.1.2, value).
        await expect.poll(() => select.inputValue()).toBe(await activeKey());
        const before = await select.inputValue();
        await page.keyboard.press("ArrowDown");
        await expect(select).not.toHaveValue(before);
        await expect(select).toBeFocused();
        const picked = await select.inputValue();
        await expect.poll(activeKey, { timeout: 15_000 }).toBe(picked);
    });
});
