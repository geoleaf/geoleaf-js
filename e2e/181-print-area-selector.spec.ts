/**
 * e2e/181 — choosing the area to print: nothing covers what says how, nor the way out, and the
 * keyboard gets its place back.
 *
 *   - The choice is a tool of the map: its instruction, « Enter the area » and « Finish » are its
 *     options, in the ribbon. They have to be seen whole or brought into view by a scroll, whatever
 *     pane is open and whatever the size of the text.
 *   - On a phone, they leave the compass alone, in the engine's own corner.
 *   - Escape gives the focus back to the button that started the choice, then to the function that
 *     opened the panel.
 *   - The paper size kept the native look of a list: under WebKit, white under pale text in dark.
 */
import type { Page } from "@playwright/test";
import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { openPane, pickTab, toolOptions } from "./helpers/shell.js";
import { boot } from "./helpers/surfaces.js";
import type { CoreMapApi, Win } from "./helpers/page-api.js";
import { waitAnimationsSettled } from "./helpers/axe-config.js";
import { surfaceBench } from "./helpers/reference-profile.js";

const BENCH = surfaceBench();
const AREA = ".gl-print-area";

test.use({ baseURL: baseURL("full"), serviceWorkers: "block" });
test.beforeEach(() => test.setTimeout(120_000));

/** Opens the panel, then the choice of the area from its button, pressed as a keyboard does. */
async function openSelector(page: Page): Promise<void> {
    await pickTab(page, "share");
    await openPane(page, "print.panel");
    await page.locator(AREA).press("Enter");
    await expect(page.locator(".gl-emprise-overlay")).toBeVisible({ timeout: 20_000 });
    // The instruction, « Enter the area », « Finish ».
    await expect(toolOptions(page).locator(":scope > *")).toHaveCount(3);
    await waitAnimationsSettled(page);
}

/** The options of the choice that are laid over the engine's controls — the compass. */
function piecesOverControls(page: Page): Promise<string[]> {
    return page.evaluate(() => {
        const pieces = [...document.querySelectorAll(".gl-shell__options > *")];
        const controls = [...document.querySelectorAll(".maplibregl-ctrl-top-right button")]
            .map((el) => el.getBoundingClientRect())
            .filter((box) => box.width > 0);
        if (controls.length === 0) return ["no control to clear"];
        return pieces
            .filter((piece) => {
                const a = piece.getBoundingClientRect();
                return controls.some(
                    (b) =>
                        a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top
                );
            })
            .map((piece) => piece.textContent ?? "");
    });
}

/**
 * What sits over each option of the choice, sampled on a grid: empty when all can be seen. The
 * ribbon scrolls when it is short of room: each option is brought into view first, as the finger
 * or the focus brings it.
 */
function coveredPieces(page: Page): Promise<string[]> {
    return page.evaluate(() => {
        const found = new Set<string>();
        const pieces = [...document.querySelectorAll(".gl-shell__options > *")];
        if (pieces.length !== 3) return [`${pieces.length} options`];
        for (const piece of pieces) {
            piece.scrollIntoView({ behavior: "instant", block: "nearest", inline: "center" });
            const box = piece.getBoundingClientRect();
            for (const fx of [0.15, 0.5, 0.85]) {
                for (const fy of [0.15, 0.5, 0.85]) {
                    const top = document.elementFromPoint(
                        box.left + box.width * fx,
                        box.top + box.height * fy
                    );
                    if (!top || !piece.contains(top)) {
                        found.add(`${piece.textContent} under ${top?.className || "the edge"}`);
                    }
                }
            }
        }
        return [...found];
    });
}

for (const width of [1440, 1024, 800]) {
    test(`[print] à ${width} px, consigne et sortie restent à découvert, quel que soit le volet ouvert`, async ({
        page,
    }) => {
        await page.setViewportSize({ width, height: 900 });
        await boot(page, BENCH);
        await openSelector(page);
        expect(await coveredPieces(page), "volet de l'impression").toEqual([]);

        // Another pane opens while the area is being chosen: the options stay in sight.
        await page.locator('[data-gl-function="shell.bottom"]').click();
        await expect(page.locator(".gl-shell__pane--bottom")).toBeVisible();
        await waitAnimationsSettled(page);
        await expect(page.locator(".gl-emprise-overlay")).toBeVisible();
        await expect.poll(() => coveredPieces(page), "volet du bas ouvert").toEqual([]);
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

test("[print] Échap rend le focus au bouton de la zone, puis à la fonction d'impression", async ({
    page,
}) => {
    await boot(page, BENCH);
    await openSelector(page);
    await page.keyboard.press("Escape");
    await expect(page.locator(".gl-emprise-overlay")).toBeHidden();
    await expect(page.locator(AREA)).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(page.locator(".gl-print-panel")).toHaveCount(0);
    await expect(page.locator('button[data-gl-function="print.panel"]:visible')).toBeFocused();
});

test("[print] le format de la feuille suit le thème sombre, sans l'apparence du système", async ({
    page,
}) => {
    await boot(page, BENCH);
    await page.evaluate(() => {
        document.body.classList.remove("gl-theme-light");
        document.body.classList.add("gl-theme-dark");
    });
    await openPane(page, "print.panel");
    const select = page.locator(".gl-print-format-select");
    await expect(select).toBeVisible({ timeout: 20_000 });
    const look = await select.evaluate((el) => {
        const { appearance, colorScheme, backgroundImage } = getComputedStyle(el);
        return { appearance, colorScheme, hasArrow: backgroundImage.startsWith("url(") };
    });
    expect(look).toEqual({ appearance: "none", colorScheme: "dark", hasArrow: true });
});
