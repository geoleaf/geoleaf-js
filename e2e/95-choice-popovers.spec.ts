/**
 * The lists under the header's buttons open inside the screen, and announce what they are.
 *
 * ## The defects
 *
 * 1. **Off screen on the phone.** The list of a choice was anchored for the desktop only: on a
 *    phone the same rule threw it off the screen — measured on a Pixel 7, at x = −156, 160 px
 *    wide. The choice was unreachable.
 * 2. **A menu in name only.** `role="menu"` / `menuitem` promise the menu keyboard contract —
 *    arrows, focus on the active entry — and none of it was there; `aria-expanded` was never set,
 *    and the list was appended at the END of the bar, three tabs away from its button. It is a
 *    disclosure: a button that says whether it is expanded, and a list placed right after it,
 *    that receives the focus.
 *
 * ## What the spec demands
 *
 * On a Pixel 7 and at the desktop width, for the settings — where the language and the accent
 * colour are chosen — and for the maps of the profile: the list lies entirely in the viewport, the
 * button reports `aria-expanded="true"`, no role promises a menu, the focus is inside the list, and
 * Escape gives it back to the button.
 */
import type { Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { bootPage, installSignals } from "./helpers/mount.js";

/** A button of the header, and the choices its list must show. */
interface Choice {
    name: string;
    button: string;
    entries: string[];
}

/** What the spec reads of the list's place. */
interface Placement {
    box: { x: number; y: number; width: number; height: number } | null;
    viewport: { width: number; height: number } | null;
}

const CHOICES: Choice[] = [
    {
        name: "réglages",
        button: "shell.settings",
        entries: [
            '[data-gl-function="language-switcher.choice"] select',
            '[data-gl-function="theme-palette.choice"] select',
        ],
    },
    { name: "cartes du profil", button: "shell.title", entries: ['[aria-current="true"]'] },
];

/**
 * Opens one list through its button and reads what the spec judges.
 */
async function openAndRead(page: Page, choice: Choice) {
    const button = page.locator(`button[data-gl-function="${choice.button}"]`);
    await expect(button).toBeVisible({ timeout: 15_000 });
    await expect(button).toHaveAttribute("aria-expanded", "false");
    await button.click();
    const list = page.locator(`#${await button.getAttribute("aria-controls")}`);
    await expect(list).toBeVisible({ timeout: 5_000 });
    const box = await list.boundingBox();
    const state = await list.evaluate((el) => ({
        menuRoles: el.querySelectorAll('[role="menu"], [role="menuitem"]').length,
        selfMenu: el.getAttribute("role") === "menu",
        focusInside: el.contains(document.activeElement),
        isNextToButton: el.previousElementSibling?.getAttribute("aria-controls") === el.id,
    }));
    return { button, list, box, viewport: page.viewportSize(), ...state };
}

/** Whether the list lies entirely in the viewport. */
function inside(r: Placement): boolean {
    return (
        !!r.box &&
        !!r.viewport &&
        r.box.x >= 0 &&
        r.box.y >= 0 &&
        r.box.x + r.box.width <= r.viewport.width &&
        r.box.y + r.box.height <= r.viewport.height
    );
}

for (const [format, use] of [
    // The Pixel 7 width the capability recipe measured on (412 px), touch on.
    ["téléphone (412 px)", { viewport: { width: 412, height: 839 }, hasTouch: true }],
    ["bureau (1 440 px)", { viewport: { width: 1440, height: 900 } }],
] as const) {
    test.describe(`listes du bandeau — ${format}`, () => {
        test.use({ ...use, baseURL: baseURL("core"), serviceWorkers: "block" });

        test.beforeEach(async ({ page }) => {
            await installSignals(page);
            await bootPage(page);
            await expect(page.locator("#gl-loader")).toBeHidden({ timeout: 15_000 });
        });

        for (const choice of CHOICES) {
            test(`${choice.name} : la liste tient dans l'écran, s'annonce ouverte et reçoit le focus`, async ({
                page,
            }) => {
                const r = await openAndRead(page, choice);
                expect(
                    inside(r),
                    `boîte ${JSON.stringify(r.box)} hors de ${JSON.stringify(r.viewport)}`
                ).toBe(true);
                await expect(r.button).toHaveAttribute("aria-expanded", "true");
                expect(r.isNextToButton, "la liste ne suit pas son bouton").toBe(true);
                expect(r.selfMenu || r.menuRoles > 0, "un rôle promet encore un menu").toBe(false);
                expect(r.focusInside, "le focus n'est pas entré dans la liste").toBe(true);
                for (const entry of choice.entries) {
                    const placement = {
                        box: await r.list.locator(entry).boundingBox(),
                        viewport: r.viewport,
                    };
                    expect(inside(placement), `${entry} hors de l'écran`).toBe(true);
                }

                await page.keyboard.press("Escape");
                await expect(r.list).toHaveCount(0);
                await expect(r.button).toBeFocused();
            });
        }
    });
}
