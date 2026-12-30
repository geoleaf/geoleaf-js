/**
 * 148 — THE CREDIT, in sight whatever a bottom panel does, on a phone and on a tablet.
 *
 * A bottom panel takes the foot of the map, where the credit of the data and the scale stand. The
 * terms of the providers ask for the credit: a panel must neither cover it nor leave it half-way up
 * the map once closed, and the credit must never cover the scale.
 *
 *   · on a phone the credit lies on the map: the sheet lowered to its head lifts it, and it comes
 *     back down with the sheet gone. The scale is in the settings, out of its way;
 *   · on a tablet both are in the status bar, which the panel stands on.
 *
 * Both panels are measured, because the pane that holds them is shared, not theirs.
 *
 * Target: deploy-coverage (port 8769).
 */
import type { Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { serveBasemapTilesLocally } from "./helpers/basemap.js";
import { bootPage, installSignals } from "./helpers/mount.js";
import { cardButton, clickCircuit, serveElevationLocally, showCircuit } from "./helpers/circuit.js";
import type { Win } from "./helpers/page-api.js";
import { REFERENCE_PROFILE, referenceCircuit } from "./helpers/reference-profile.js";
import { closePane, openPane, openSettings } from "./helpers/shell.js";

test.use({
    baseURL: baseURL("coverage"),
    serviceWorkers: "block",
    // The panes slide: at rest, what they lift is measured where it stands.
    contextOptions: { reducedMotion: "reduce" },
});

const OPEN = "elevation-profile.open";

/**
 * The circuit of the reference profile: its layer of lines, the name of its first line, and a
 * theme that shows it with no surface under it.
 */
const CIRCUIT = referenceCircuit();
const CREDIT = ".maplibregl-ctrl-attrib";
const SCALE = ".gl-scale-main-wrapper";
const PHONE = { width: 412, height: 839 };
const TABLET = { width: 1024, height: 768 };

const PANELS: [string, (page: Page) => Promise<void>, string][] = [
    ["the table", (page) => openPane(page, "table.panel", "table"), ".gl-table-panel"],
    [
        "the elevation profile",
        async (page) => {
            await clickCircuit(page, CIRCUIT);
            await cardButton(page, OPEN).click();
        },
        ".gl-elevation-profile",
    ],
];

interface Edges {
    left: number;
    right: number;
    top: number;
    bottom: number;
}

/** Where an element stands; an error when it is not drawn. */
const edges = (page: Page, selector: string): Promise<Edges> =>
    page.evaluate((sel) => {
        const box = document.querySelector(sel)?.getBoundingClientRect();
        if (!box?.width || !box.height) throw new Error(`${sel} is not drawn`);
        const { left, right, top, bottom } = box;
        return { left, right, top, bottom };
    }, selector);

/** Whether the credit is what the user sees at its own middle: nothing lies over it. */
const isCreditInSight = (page: Page): Promise<boolean> =>
    page.evaluate((sel) => {
        const credit = document.querySelector(sel);
        const box = credit?.getBoundingClientRect();
        if (!credit || !box?.width) return false;
        const at = document.elementFromPoint(
            (box.left + box.right) / 2,
            (box.top + box.bottom) / 2
        );
        return at !== null && (credit.contains(at) || at.contains(credit));
    }, CREDIT);

/**
 * Whether the credit and the scale stand side by side. Both are read in one go: the scale changes
 * width with the zoom, so two reads a few milliseconds apart describe two different layouts.
 */
const isCreditBesideScale = (page: Page): Promise<boolean> =>
    page.evaluate(
        ([credit, scale]) => {
            const boxOf = (sel: string): DOMRect => {
                const box = document.querySelector(sel)?.getBoundingClientRect();
                if (!box?.width || !box.height) throw new Error(`${sel} is not drawn`);
                return box;
            };
            const [a, b] = [boxOf(credit), boxOf(scale)];
            return a.left >= b.right || a.right <= b.left;
        },
        [CREDIT, SCALE] as const
    );

test.beforeEach(async ({ context, page }) => {
    await serveBasemapTilesLocally(context, REFERENCE_PROFILE);
    await serveElevationLocally(context);
    await installSignals(page);
});

for (const [name, open, panel] of PANELS) {
    test(`${name}, on a phone: its sheet lifts the credit, which comes back down`, async ({
        page,
    }) => {
        await page.setViewportSize(PHONE);
        await bootPage(page);
        await showCircuit(page, CIRCUIT);
        await expect.poll(() => isCreditInSight(page)).toBe(true);
        const before = await edges(page, CREDIT);

        await open(page);
        await expect(page.locator(panel)).toBeVisible({ timeout: 20_000 });
        const isLowered = await page.evaluate(() =>
            (
                window as Win<{ UI: { setPaneSize(size: "peek"): Promise<boolean> } }>
            ).GeoLeaf.UI.setPaneSize("peek")
        );
        expect(isLowered, "the sheet is lowered to its head").toBe(true);
        // First: a sheet still sliding in stands lower than where it stops, under any credit.
        await expect
            .poll(async () => (await edges(page, CREDIT)).top)
            .toBeLessThan(before.top - 40);
        await expect
            .poll(async () => {
                const sheet = await edges(page, ".gl-shell__pane--bottom");
                return (await edges(page, CREDIT)).bottom <= sheet.top;
            })
            .toBe(true);
        expect(await isCreditInSight(page)).toBe(true);

        await closePane(page);
        await expect.poll(async () => (await edges(page, CREDIT)).top).toBe(before.top);

        // The scale is read in the settings: nothing of it is left under the credit.
        await openSettings(page);
        await expect(page.locator(`.gl-shell__list ${SCALE}`)).toBeVisible();
        await expect(page.locator(SCALE)).toHaveCount(1);
    });

    test(`${name}, on a tablet: it stands on the credit and the scale`, async ({ page }) => {
        await page.setViewportSize(TABLET);
        await bootPage(page);
        await showCircuit(page, CIRCUIT);
        const before = await edges(page, CREDIT);
        /** The credit is in sight, beside the scale and never over it. */
        const expectApart = async (): Promise<void> => {
            await expect.poll(() => isCreditInSight(page)).toBe(true);
            expect(await isCreditBesideScale(page)).toBe(true);
        };
        await expectApart();

        await open(page);
        await expect(page.locator(panel)).toBeVisible({ timeout: 20_000 });
        await expectApart();
        const pane = await edges(page, ".gl-shell__pane--bottom");
        expect(pane.bottom).toBeLessThanOrEqual((await edges(page, CREDIT)).top);

        await closePane(page);
        await expect(page.locator(panel)).toBeHidden();
        await expectApart();
        expect((await edges(page, CREDIT)).top).toBe(before.top);
    });
}

test("on a phone, a pointer resting on the credit opens it once: it does not blink", async ({
    page,
}) => {
    await page.setViewportSize(PHONE);
    await bootPage(page);
    await expect.poll(() => isCreditInSight(page)).toBe(true);
    const line = await edges(page, ".gl-shell__credits");
    // Every part of the line: opened, it must still hold the pointer that opened it.
    for (const x of [line.left + 4, (line.left + line.right) / 2, line.right - 4]) {
        await page.mouse.move(x, line.bottom - 4);
        await expect
            .poll(async () => (await edges(page, CREDIT)).bottom)
            .toBeLessThan(line.top + 2);
        const tops = await page.evaluate(async (sel) => {
            const seen = new Set<number>();
            for (let frame = 0; frame < 30; frame += 1) {
                await new Promise(requestAnimationFrame);
                seen.add(
                    Math.round(document.querySelector(sel)?.getBoundingClientRect().top ?? -1)
                );
            }
            return [...seen];
        }, CREDIT);
        expect(tops, `pointer at ${Math.round(x)} px`).toHaveLength(1);
        await page.mouse.move(200, 300);
    }
});
