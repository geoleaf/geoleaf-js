/**
 * On a phone, the credits of the map never cover its controls.
 *
 * The providers' terms ask for a credit in sight. On a phone it has one line at the bottom of the
 * map, cut when it is too long, and is read whole once touched: it then grows upwards. Neither
 * state may reach the buttons of the map, the mention beside it, or the row of functions below.
 */
import type { Page } from "@playwright/test";
import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { bootPage, installSignals } from "./helpers/mount.js";

test.use({
    baseURL: baseURL("core"),
    serviceWorkers: "block",
    viewport: { width: 412, height: 839 },
    hasTouch: true,
});

const CREDIT = ".maplibregl-ctrl-attrib";
const AROUND = [".gl-shell__map-buttons button", ".gl-branding", ".gl-shell__ribbon"];

/** What the credit covers, by selector; an element that is absent or empty is reported too. */
const covered = (page: Page): Promise<string[]> =>
    page.evaluate(
        ([credit, around]) => {
            const box = (el: Element | null) => el?.getBoundingClientRect();
            const a = box(document.querySelector(credit));
            if (!a?.width || !a.height) return [`${credit} absent`];
            return around.flatMap((selector) => {
                const all = [...document.querySelectorAll(selector)].map((el) => box(el));
                const shown = all.filter((b) => !!b && b.width > 0 && b.height > 0) as DOMRect[];
                if (shown.length === 0) return [`${selector} absent`];
                const isCovered = shown.some(
                    (b) =>
                        Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0.5 &&
                        Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0.5
                );
                return isCovered ? [selector] : [];
            });
        },
        [CREDIT, AROUND] as const
    );

test("au téléphone, le crédit ne couvre aucun bouton, ni coupé ni lu en entier", async ({
    page,
}) => {
    await installSignals(page);
    await bootPage(page);
    await expect(page.locator("#gl-loader")).toBeHidden({ timeout: 15_000 });
    const credit = page.locator(CREDIT);
    await expect(credit).toBeVisible({ timeout: 15_000 });
    await expect.poll(() => covered(page), { timeout: 10_000 }).toEqual([]);

    const isCut = (): Promise<boolean> =>
        page.locator(`${CREDIT}-inner`).evaluate((el) => el.scrollWidth > el.clientWidth + 1);
    expect(await isCut(), "le crédit tient sur sa ligne : le sujet a changé").toBe(true);
    await credit.click();
    await expect.poll(isCut, "touché, le crédit reste coupé").toBe(false);
    await expect.poll(() => covered(page)).toEqual([]);
});
