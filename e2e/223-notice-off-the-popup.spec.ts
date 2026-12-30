/**
 * 223 — A NOTIFICATION LEAVES THE POPUP OF THE MAP READABLE, the table open under it.
 *
 * The open table lifts the notifications to the middle of the map, where the popup stands: they
 * covered its link, and one under the pointer does not close by itself.
 *
 * Target: deploy-coverage (port 8769).
 */
import type { Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { serveBasemapTilesLocally } from "./helpers/basemap.js";
import { clickCircuit, showCircuit } from "./helpers/circuit.js";
import { bootPage, installSignals } from "./helpers/mount.js";
import type { Win } from "./helpers/page-api.js";
import { REFERENCE_PROFILE, referenceCircuit } from "./helpers/reference-profile.js";
import { openPane } from "./helpers/shell.js";
import { toastsGone } from "./helpers/toasts.js";

test.use({ baseURL: baseURL("coverage"), serviceWorkers: "block" });

interface NoticeApi {
    Notifications: { error(message: string): void };
    UI: { setPaneSize(size: "peek"): Promise<boolean> };
}

const CIRCUIT = referenceCircuit();
const POPUP = ".gl-fi-popup-ml";
const STACK = ".gl-notifications";
const MESSAGES = [
    "The layer could not be read.",
    "The change could not be sent: it stays on this device until the network comes back.",
];

/** How much of the popup the notifications cover, in square pixels. */
const covered = (page: Page): Promise<number> =>
    page.evaluate(
        ([popup, stack]) => {
            const a = document.querySelector(popup)?.getBoundingClientRect();
            const b = document.querySelector(stack)?.getBoundingClientRect();
            if (!a || !b?.height) throw new Error("no popup, or no notification");
            const across = Math.min(a.right, b.right) - Math.max(a.left, b.left);
            const down = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
            return Math.max(0, across) * Math.max(0, down);
        },
        [POPUP, STACK] as const
    );

/** Whether the table is in place, neither it nor the notifications moving. */
const atRest = (page: Page): Promise<boolean> =>
    page.evaluate((selector) => {
        const panel = document.querySelector(".gl-shell__pane--bottom");
        const stack = document.querySelector(selector);
        if (!panel || !stack) throw new Error("no table, or no notification");
        const isMoving = [panel, stack].some((el) => el.getAnimations().length > 0);
        return !isMoving && panel.classList.contains("gl-is-open");
    }, STACK);

for (const viewport of [
    { width: 1440, height: 900 },
    { width: 820, height: 1180 },
    { width: 390, height: 844 },
]) {
    test(`the popup's link answers beside a notification, at ${viewport.width} px`, async ({
        page,
        context,
    }) => {
        await page.setViewportSize(viewport);
        await serveBasemapTilesLocally(context, REFERENCE_PROFILE);
        await installSignals(page);
        await bootPage(page);
        await showCircuit(page, CIRCUIT);
        await toastsGone(page);
        await clickCircuit(page, CIRCUIT);
        // Errors stay until they are closed: nothing here waits for them to leave. Two, one of them
        // over two lines: a single short one stops just under the popup of a phone.
        await page.evaluate((messages) => {
            const { error } = (window as Win<NoticeApi>).GeoLeaf.Notifications;
            for (const message of messages) error(message);
        }, MESSAGES);
        const toasts = page.locator(`${STACK} .gl-toast`);
        await expect(toasts).toHaveCount(MESSAGES.length);

        // The table is fetched, then slides in; the notifications slide up with it.
        await openPane(page, "table.panel", "table");
        await expect(page.locator(".gl-table-panel")).toBeVisible({ timeout: 20_000 });
        // On a phone the open sheet covers the middle of the map, popup included: it is lowered to
        // its title, as a user does to read the map again.
        if (viewport.width < 768) {
            await page.evaluate(() => (window as Win<NoticeApi>).GeoLeaf.UI.setPaneSize("peek"));
        }
        await expect
            .poll(() => atRest(page), "the table or the notifications are still sliding")
            .toBe(true);
        await expect.poll(() => covered(page), "the notification covers the popup").toBe(0);

        await page.locator(`${POPUP} .gl-poi-popup__link`).click({ timeout: 5000 });
        await expect(page.locator(".gl-poi-sidepanel")).toBeVisible();
        await expect(toasts, "a notification left by itself").toHaveCount(MESSAGES.length);
    });
}
