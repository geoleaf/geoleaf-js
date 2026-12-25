/**
 * e2e/181 — choosing the area to print: nothing covers what says how, nor the way out, and the
 * keyboard gets its place back.
 *
 *   - The instruction and « ✕ » stood at fixed places, blind to what covers the map: the ✕ was
 *     under the tabs of the side panel on every desktop, the instruction under the second theme
 *     bar once the panel was open, and both under the first one at 200 % text size.
 *   - On a phone, the ✕ was over the compass, in the engine's own corner.
 *   - Escape left the focus on the page's body.
 *   - The paper size kept the native look of a list: under WebKit, white under pale text in dark.
 */
import type { Page } from "@playwright/test";
import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { boot } from "./helpers/surfaces.js";
import type { CoreMapApi, Win } from "./helpers/page-api.js";
import { waitAnimationsSettled } from "./helpers/axe-config.js";
import { surfaceBench } from "./helpers/reference-profile.js";

const BENCH = surfaceBench();
const ACTION = '[data-gl-toolbar-action="print"]:visible';

test.use({ baseURL: baseURL("full"), serviceWorkers: "block" });
test.beforeEach(() => test.setTimeout(120_000));

/** Opens the choice of the area from the button that offers it, focused as a keyboard has it. */
async function openSelector(page: Page): Promise<void> {
    await page.locator(ACTION).evaluate((button: HTMLElement) => {
        button.focus();
        button.click();
    });
    await expect(page.locator(".gl-emprise-overlay")).toBeVisible({ timeout: 20_000 });
    await waitAnimationsSettled(page);
}

/** The engine's controls — the compass — that a piece of the selector is laid over. */
function piecesOverControls(page: Page): Promise<string[]> {
    return page.evaluate(() => {
        const pieces = ["hint", "keyboard", "cancel"].map((n) => `.gl-emprise-${n}`);
        const controls = [...document.querySelectorAll(".maplibregl-ctrl-top-right button")]
            .map((el) => el.getBoundingClientRect())
            .filter((box) => box.width > 0);
        if (controls.length === 0) return ["no control to clear"];
        return pieces.filter((piece) => {
            const a = document.querySelector(piece)?.getBoundingClientRect();
            return controls.some(
                (b) =>
                    !a ||
                    (a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top)
            );
        });
    });
}

/** What sits over each piece of the selector, sampled on a grid: empty when all can be seen. */
function coveredPieces(page: Page): Promise<string[]> {
    return page.evaluate(() => {
        const found = new Set<string>();
        for (const name of ["hint", "keyboard", "cancel"]) {
            const piece = document.querySelector(`.gl-emprise-${name}`);
            if (!piece) return [`${name}: not there`];
            const box = piece.getBoundingClientRect();
            for (const fx of [0.15, 0.5, 0.85]) {
                for (const fy of [0.15, 0.5, 0.85]) {
                    const top = document.elementFromPoint(
                        box.left + box.width * fx,
                        box.top + box.height * fy
                    );
                    // The instruction lets clicks through: the overlay that holds it answers.
                    if (!top?.contains(piece) && !piece.contains(top)) {
                        found.add(`${name} under ${top?.id || top?.className || "the edge"}`);
                    }
                }
            }
        }
        return [...found];
    });
}

for (const width of [1440, 1024, 800]) {
    test(`[print] à ${width} px, consigne et sortie restent à découvert, quelle que soit la place des barres`, async ({
        page,
    }) => {
        await page.setViewportSize({ width, height: 900 });
        await boot(page, BENCH);
        await openSelector(page);
        expect(await coveredPieces(page), "panneau fermé").toEqual([]);
        // The side panel is that of a wide window.
        if (width < 1440) return;

        // The panel opens while the area is being chosen: the pieces follow.
        const panel = page.locator("#gl-right-panel");
        const before = (await panel.boundingBox())?.width ?? 0;
        await page.locator('#gl-right-panel [data-gl-rp-tab="legend"]').click();
        await expect
            .poll(async () => (await panel.boundingBox())?.width ?? 0)
            .toBeGreaterThan(before + 100);
        await waitAnimationsSettled(page);
        await expect.poll(() => coveredPieces(page), "panneau ouvert").toEqual([]);
    });
}

for (const size of ["100%", "200%"]) {
    test(`[print] sur un téléphone, texte à ${size} : consigne et sortie à découvert, la boussole aussi`, async ({
        page,
    }) => {
        await page.setViewportSize({ width: 412, height: 839 });
        await boot(page, BENCH);
        await page.evaluate((to) => {
            document.documentElement.style.fontSize = to;
            // The compass is there once the view is turned.
            const { Core } = (window as Win<CoreMapApi>).GeoLeaf;
            Core.getMap().getNativeMap().jumpTo({ bearing: 40 });
        }, size);
        await expect(page.locator(".gl-map-compass")).toBeVisible();
        await openSelector(page);
        expect(await coveredPieces(page)).toEqual([]);
        expect(await piecesOverControls(page), "sur la boussole").toEqual([]);
    });
}

test("[print] Échap rend le focus au bouton d'impression", async ({ page }) => {
    await boot(page, BENCH);
    await openSelector(page);
    await expect(page.locator(".gl-emprise-keyboard")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(page.locator(".gl-emprise-overlay")).toHaveCount(0);
    await expect(page.locator(ACTION)).toBeFocused();
});

test("[print] le format de la feuille suit le thème sombre, sans l'apparence du système", async ({
    page,
}) => {
    await boot(page, BENCH);
    await page.evaluate(() => {
        document.body.classList.remove("gl-theme-light");
        document.body.classList.add("gl-theme-dark");
    });
    await openSelector(page);
    await page.mouse.move(500, 300);
    await page.mouse.down();
    await page.mouse.move(800, 550, { steps: 5 });
    await page.mouse.up();
    await page.locator(".gl-emprise-ok").click();
    const select = page.locator(".gl-print-format-select");
    await expect(select).toBeVisible({ timeout: 20_000 });
    const look = await select.evaluate((el) => {
        const { appearance, colorScheme, backgroundImage } = getComputedStyle(el);
        return { appearance, colorScheme, hasArrow: backgroundImage.startsWith("url(") };
    });
    expect(look).toEqual({ appearance: "none", colorScheme: "dark", hasArrow: true });
});
