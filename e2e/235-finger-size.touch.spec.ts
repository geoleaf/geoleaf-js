/**
 * 235 — EVERY CONTROL HAS A FINGER'S SIZE, AND A SWITCH THAT IS ON LOOKS ON
 *
 * Found on a real phone: in the panels, switches answered on 27 px, fields and buttons on 28 to
 * 40 px. The size measured here is the one that ANSWERS — `elementFromPoint` around the centre —
 * not the drawn box: a switch keeps its drawing and a wider zone answers for it, and a zone that a
 * neighbour covers does not count.
 *
 * The switch: the fill of a pressed button, painted over it, made « on » paler than « off ».
 */

import type { Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { bootMapUntilIdle } from "./helpers/boot.js";
import { serveBasemapTilesLocally } from "./helpers/basemap.js";
import { openPane, openSettings, startTool } from "./helpers/shell.js";
import { REFERENCE_PROFILE } from "./helpers/reference-profile.js";

test.use({ baseURL: baseURL("full"), serviceWorkers: "block" });

/** What answers a finger on less than 44 px (one lost to rounding), as « name width×height ». */
const tooSmall = (page: Page, root = ".gl-shell"): Promise<string[]> =>
    page.evaluate(async (within) => {
        const found: string[] = [];
        // A box of a table and a radio of a line of text: the 24 px of their own rule.
        const controls = `${within} :is(button, select, textarea, input:not([type=checkbox], [type=radio]))`;
        for (const el of document.querySelectorAll<HTMLElement>(controls)) {
            const isShown = el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
            if (!isShown || (el as HTMLButtonElement).disabled) continue;
            el.scrollIntoView({ block: "center", inline: "center" });
            await new Promise((done) => requestAnimationFrame(done));
            const box = el.getBoundingClientRect();
            const x = box.x + box.width / 2;
            const y = box.y + box.height / 2;
            const answers = (dx: number, dy: number): boolean =>
                el.contains(document.elementFromPoint(x + dx, y + dy));
            if (!answers(0, 0)) continue; // under a sheet: not a target now
            const reach = (dx: number, dy: number): number => {
                let n = 0;
                while (n < 45 && answers(dx * (n + 1), dy * (n + 1))) n++;
                return n;
            };
            const width = reach(1, 0) + reach(-1, 0) + 1;
            const height = reach(0, 1) + reach(0, -1) + 1;
            if (width >= 43 && height >= 43) continue;
            const name = el.getAttribute("aria-label") ?? el.textContent ?? "";
            found.push(`${el.className} « ${name.trim().slice(0, 30)} » ${width}×${height}`);
        }
        return found;
    }, root);

const PANES = [
    ["core.layers", "layers"],
    ["filter.panel", "filters"],
    ["legend.panel", "legend"],
    ["map-access.list", "map-access"],
    ["permalink.share", "share"],
    ["routing.panel", "routing"],
    ["table.panel", "table"],
    ["print.panel", "print.panel"],
    ["offline-ui.cache", "offline-ui.cache"],
] as const;

test.beforeEach(async ({ page, context }) => {
    await serveBasemapTilesLocally(context, REFERENCE_PROFILE);
    await bootMapUntilIdle(page);
    expect(await page.evaluate(() => matchMedia("(pointer: coarse)").matches)).toBe(true);
});

for (const [id, pane] of PANES) {
    test(`🛑 au doigt, tout ce qui se touche fait 44 px : ${id}`, async ({ page }) => {
        await openPane(page, id, pane);
        await expect(
            page.locator(".gl-shell__pane.gl-is-open :is(button, select, input):visible").nth(2)
        ).toBeVisible();
        await expect.poll(() => tooSmall(page), { timeout: 15_000 }).toEqual([]);
    });
}

test("🛑 au doigt, 44 px aussi pour un outil et pour les réglages", async ({ page }) => {
    await openSettings(page);
    await expect.poll(() => tooSmall(page, ".gl-shell__list"), { timeout: 15_000 }).toEqual([]);
    await page.keyboard.press("Escape");
    await startTool(page, "measure.tool");
    await expect.poll(() => tooSmall(page), { timeout: 15_000 }).toEqual([]);
});

test("🛑 une couche allumée a la couleur d'accent, une couche éteinte ne l'a pas", async ({
    page,
}) => {
    await openPane(page, "core.layers", "layers");
    const toggle = page.locator('.gl-layer-manager__item-toggle[aria-pressed="true"]').first();
    await expect(toggle).toBeVisible();
    const name = await toggle.evaluate((el) => {
        el.id = "e2e-toggle";
        return el.id;
    });
    const fill = (): Promise<{ fill: string; accent: string }> =>
        page.locator(`#${name}`).evaluate((el) => {
            const probe = document.createElement("i");
            probe.style.color = "var(--gl-color-accent-text)";
            el.append(probe);
            const accent = getComputedStyle(probe).color;
            probe.remove();
            return { fill: getComputedStyle(el).backgroundColor, accent };
        });
    await expect.poll(async () => (await fill()).fill).toBe((await fill()).accent);
    await page.locator(`#${name}`).tap();
    await expect(page.locator(`#${name}`)).toHaveAttribute("aria-pressed", "false");
    await expect.poll(async () => (await fill()).fill).not.toBe((await fill()).accent);
});
