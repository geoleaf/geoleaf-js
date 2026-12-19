// @ts-check
// Keyboard-only journeys through the plugins that hold forms and dialogs: the table, printing,
// the sign-in window, the offline window.
//
// WHY. These plugins were built for the pointer: a table whose headers sorted on a click and whose
// rows opened nothing, a print area that only a drag could draw, a sign-in error said to the eye,
// an offline window whose tabs were two buttons. Each journey is played with the keyboard ALONE
// once its surface is up — no click, no `element.focus()`, names read from the accessibility tree
// where the journey depends on them — and asserts where the focus IS after the key: a lost focus is
// the defect a keyboard user cannot recover from without reloading the page.
//
// The sign-in window is opened through the public API (`Connector.configure`), as
// `11-connector.spec.js` does: what is played here starts in the window. Its backend is a route.

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { installSignals, bootPage } from "./helpers/mount.js";
import { armAppReadyWitness, waitAppReadyWitness } from "./helpers/boot.js";
import { tabTo } from "./helpers/keyboard.js";

/** @param {import('@playwright/test').Page} page */
async function boot(page) {
    await installSignals(page);
    await armAppReadyWitness(page);
    await bootPage(page);
    await waitAppReadyWitness(page);
    await expect(page.locator("#gl-loader")).toBeHidden({ timeout: 15_000 });
}

/**
 * Whether the focus is inside `locator`.
 * @param {import('@playwright/test').Locator} locator
 */
function holdsFocus(locator) {
    return locator.evaluate((el) => el.contains(document.activeElement));
}

/**
 * The toolbar button of an action, the one drawn at this width — the toolbar renders a copy per
 * layout, and only one is visible.
 * @param {import('@playwright/test').Page} page
 * @param {string} action
 */
function toolbarButton(page, action) {
    return page.locator(`[data-gl-toolbar-action="${action}"]`).filter({ visible: true }).first();
}

test.describe("[a11y][keyboard] form plugins — deploy-full", () => {
    test.use({
        baseURL: baseURL("full"),
        serviceWorkers: "block",
        viewport: { width: 1440, height: 900 },
    });

    test("table: choose a layer, sort, open a row's entity, Escape → back on the row", async ({
        page,
    }) => {
        test.setTimeout(120_000);
        // The earthquakes layer boots from a local snapshot, then polls the live feed: cut off, the
        // poll falls back to the same snapshot, and the rows below are the same on every run.
        await page.route("https://earthquake.usgs.gov/**", (route) => route.abort());
        await boot(page);

        // 1. The toolbar's table button opens the panel.
        const open = toolbarButton(page, "table");
        await tabTo(page, open);
        await page.keyboard.press("Enter");
        const panel = page.locator(".gl-table-panel.gl-is-visible");
        await expect(panel).toHaveCount(1, { timeout: 20_000 });

        // 2. The layer is chosen from its select, with the arrows.
        const select = page.locator("#geoleaf-table-layer-selector");
        await tabTo(page, select);
        for (let i = 0; i < 6; i++) {
            if ((await select.inputValue()) === "epicentres_seismes") break;
            await page.keyboard.press("ArrowDown");
        }
        await expect(select).toHaveValue("epicentres_seismes");
        const rows = panel.locator("tr[data-feature-id]");
        await expect(rows.first()).toBeVisible({ timeout: 15_000 });

        // 3. A header sorts with Enter: a real button, its state on the header cell, the focus
        // kept on the button through the re-render.
        const header = panel.getByRole("columnheader", { name: /Lieu/ });
        const sort = header.getByRole("button");
        await tabTo(page, sort);
        await page.keyboard.press("Enter");
        await expect(header).toHaveAttribute("aria-sort", "ascending");
        await expect(header.getByRole("button")).toBeFocused();

        // 4. Enter on a row opens its entity, the focus inside its surface — on screen. A row the
        // map cannot reach, the earthquake off Japan outside the profile's limits: a popup would
        // open off screen, so the entity opens in the side panel, which needs no anchor.
        const popup = page.locator(".maplibregl-popup");
        const beyond = rows.filter({ hasText: "Iwo Jima" });
        const beyondId = await beyond.getAttribute("data-feature-id");
        await tabTo(page, beyond, 40);
        await page.keyboard.press("Enter");
        const side = page.locator(".gl-poi-sidepanel.open");
        await expect(side).toBeVisible({ timeout: 10_000 });
        await expect.poll(() => holdsFocus(side)).toBe(true);
        await expect(popup).toHaveCount(0);
        await page.keyboard.press("Escape");
        await expect(side).toBeHidden();
        await expect(panel.locator(`tr[data-feature-id="${beyondId}"]`)).toBeFocused();
        // Closed, the panel is no longer painted: slid aside only, a strip of it stayed drawn over
        // the toolbar at the right edge. Read once its slide-out has had time to end.
        await expect
            .poll(() =>
                page.locator(".gl-poi-sidepanel").evaluate((el) => getComputedStyle(el).visibility)
            )
            .toBe("hidden");

        // 5. A row within the map's limits opens the popup a click would, the map brought to it
        // when needed.
        const viewport = page.viewportSize();
        const inside = rows.filter({ hasText: "Central Chile" });
        const insideId = await inside.getAttribute("data-feature-id");
        await tabTo(page, inside, 40);
        await page.keyboard.press("Enter");
        await expect(popup).toBeVisible({ timeout: 10_000 });
        await expect.poll(() => holdsFocus(popup)).toBe(true);
        const box = await popup.boundingBox();
        expect(box && viewport, "the popup has a box").toBeTruthy();
        if (box && viewport) {
            expect(box.x).toBeGreaterThanOrEqual(0);
            expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
        }

        // 6. Escape closes it, and the focus is back on the row it was opened from.
        await page.keyboard.press("Escape");
        await expect(popup).toHaveCount(0);
        await expect(panel.locator(`tr[data-feature-id="${insideId}"]`)).toBeFocused();
    });

    // The body of a long table is virtual: past 150 rows only a window of them is in the DOM,
    // rebuilt on every scroll. Measured before the fix, on 722 earthquakes: the rebuild destroyed
    // the focused row, the focus fell to the page about every ten rows and Tab started again at
    // the first row — nothing past the tenth row could be reached. The feed is answered with 300
    // made-up earthquakes: the local snapshot has 8, under the threshold, and a table that short
    // is not virtual — Tab simply leaves it at its end.
    test("table: Tab walks down a long table, the focus never falls to the page", async ({
        page,
    }) => {
        test.setTimeout(120_000);
        const quakes = Array.from({ length: 300 }, (_, i) => ({
            type: "Feature",
            id: `e2e${i}`,
            properties: { mag: 3 + (i % 30) / 10, place: `Essai ${i}`, time: 1713657600000 + i },
            geometry: { type: "Point", coordinates: [-60 + (i % 20) / 10, -32 - i / 300, 10] },
        }));
        await page.route("https://earthquake.usgs.gov/**", (route) =>
            route.fulfill({
                status: 200,
                contentType: "application/json",
                body: JSON.stringify({ type: "FeatureCollection", features: quakes }),
            })
        );
        await boot(page);
        await tabTo(page, toolbarButton(page, "table"));
        await page.keyboard.press("Enter");
        const panel = page.locator(".gl-table-panel.gl-is-visible");
        await expect(panel).toHaveCount(1, { timeout: 20_000 });
        await page.locator("#geoleaf-table-layer-selector").selectOption("epicentres_seismes");
        const rows = panel.locator("tr[data-feature-id]");
        await expect(rows.first()).toBeVisible({ timeout: 15_000 });
        // The witness that the body is virtual — without it the walk below proves nothing.
        await expect(panel.locator("tbody[data-virtual=true]")).toHaveCount(1, { timeout: 15_000 });
        await rows.first().focus();

        // Each row is two stops (the row, its checkbox): 120 presses walk sixty rows.
        let deepest = 0;
        for (let i = 0; i < 120; i++) {
            await page.keyboard.press("Tab");
            const at = await page.evaluate(() => {
                const a = document.activeElement;
                const row = a?.closest("tr[data-feature-id]");
                return row
                    ? { rank: Number(row.getAttribute("aria-rowindex")), on: "" }
                    : { rank: 0, on: `${a?.tagName} ${a?.className}`.trim() };
            });
            expect(at.on, `Tab ${i + 1}: the focus left the rows`).toBe("");
            deepest = Math.max(deepest, at.rank);
        }
        expect(deepest, "the deepest row reached").toBeGreaterThan(50);
    });

    test("print: the current view, the dialog, Escape → back on the toolbar button", async ({
        page,
    }) => {
        test.setTimeout(120_000);
        await boot(page);

        // 1. The print button opens the area selector; its way in for the keyboard takes the focus.
        const open = toolbarButton(page, "print");
        await tabTo(page, open);
        await page.keyboard.press("Enter");
        const keyboardWay = page.locator(".gl-emprise-keyboard");
        await expect(keyboardWay).toBeFocused({ timeout: 15_000 });

        // 2. It hands the choice to the map's keyboard chooser: "the current view" comes first.
        await page.keyboard.press("Enter");
        const chooser = page
            .getByRole("dialog")
            .filter({ has: page.locator(".gl-map-pointer__actions") });
        await expect(chooser).toBeVisible();
        await expect.poll(() => holdsFocus(chooser)).toBe(true);
        await page.keyboard.press("Enter");

        // 3. The preview is a named modal dialog holding the focus.
        const dialog = page.getByRole("dialog").filter({ has: page.locator("#gl-print-title") });
        await expect(dialog).toBeVisible({ timeout: 15_000 });
        await expect(dialog).toHaveAttribute("aria-modal", "true");
        // The preview draws a second map as it opens, which holds the main thread: on a runner
        // without a GPU this one read took 6 s, past the poll's default 5 s, while the focus was
        // already on the title field. The budget covers the read, not a wait for the focus.
        await expect.poll(() => holdsFocus(dialog), { timeout: 20_000 }).toBe(true);

        // 4. Tab stays inside it.
        for (let i = 0; i < 25; i++) await page.keyboard.press("Tab");
        expect(await holdsFocus(dialog)).toBe(true);

        // 5. Escape closes it, and the focus is back on the button the flow started from.
        await page.keyboard.press("Escape");
        await expect(dialog).toHaveCount(0);
        await expect(open).toBeFocused();
    });

    test("offline: tabs with the arrows, Escape → back on the toolbar button", async ({ page }) => {
        test.setTimeout(120_000);
        await boot(page);

        const open = toolbarButton(page, "offline-ui");
        await tabTo(page, open);
        await page.keyboard.press("Enter");
        const dialog = page.getByRole("dialog").filter({ has: page.getByRole("tablist") });
        await expect(dialog).toBeVisible({ timeout: 15_000 });
        // The focus lands in the window — on its content, not on the close cross.
        await expect.poll(() => holdsFocus(dialog)).toBe(true);
        await expect(dialog.locator(".gl-cache-modal__close")).not.toBeFocused();

        // The tab list is one tab stop, BEFORE the content the focus lands on: Shift+Tab reaches it
        // (forward, the walk goes through every layer of the list first). The arrows then move
        // between its tabs and select them.
        const importTab = dialog.getByRole("tab", { name: /import/i });
        const exportTab = dialog.getByRole("tab", { name: /export/i });
        for (let i = 0; i < 10; i++) {
            if (await importTab.evaluate((el) => el === document.activeElement)) break;
            await page.keyboard.press("Shift+Tab");
        }
        await expect(importTab).toBeFocused();
        await page.keyboard.press("ArrowRight");
        await expect(exportTab).toBeFocused();
        await expect(exportTab).toHaveAttribute("aria-selected", "true");
        await expect(importTab).toHaveAttribute("aria-selected", "false");
        await expect(dialog.getByRole("tabpanel")).toHaveAttribute(
            "aria-labelledby",
            (await exportTab.getAttribute("id")) ?? "export-tab-id"
        );
        await page.keyboard.press("ArrowLeft");
        await expect(importTab).toBeFocused();

        await page.keyboard.press("Escape");
        await expect(dialog).toHaveCount(0);
        await expect(open).toBeFocused();
    });
});

test.describe("[a11y][keyboard] sign-in window — deploy-core", () => {
    test.use({ baseURL: baseURL("core"), serviceWorkers: "block" });

    const BASE = "https://api.geoleaf-e2e.test";
    const AUTH = BASE + "/auth";

    test.beforeEach(async ({ page }) => {
        // The machine's dev bootstrap stays out, as in 11-connector. Trailing `*`: a string glob
        // is anchored, and a cache-busting query would slip past it.
        await page.route("**/connector.local.js*", (route) =>
            route.fulfill({ status: 200, contentType: "application/javascript", body: "" })
        );
        await page.route(AUTH, (route) =>
            route.fulfill({
                status: 401,
                contentType: "application/json",
                body: JSON.stringify({ error: "invalid_credentials" }),
            })
        );
    });

    test("an empty field, then a refusal: each error tied to the fields it is about", async ({
        page,
    }) => {
        test.setTimeout(90_000);
        await boot(page);
        // The connector is lazy: its credential button says it is loaded (11-connector).
        await expect(page.locator(".gc-credential-btn").first()).toBeVisible({ timeout: 10_000 });
        await page.evaluate(
            ({ baseUrl, endpoint }) => {
                // Not awaited: with `auth.ui` and no token, configure() waits for the window.
                void (
                    /** @type {any} */ (window).GeoLeaf.Connector.configure({
                        baseUrl,
                        auth: { endpoint, ui: true },
                    }).catch(() => {})
                );
            },
            { baseUrl: BASE, endpoint: AUTH }
        );
        const dialog = page.getByRole("dialog").filter({ has: page.locator("#gc-login") });
        await expect(dialog).toBeVisible({ timeout: 10_000 });
        const login = page.locator("#gc-login");
        const password = page.locator("#gc-password");
        await expect(login).toBeFocused({ timeout: 5_000 });

        // 1. The password left empty: the error names that field only, and the focus stays put.
        await page.keyboard.type("demo-user");
        await page.keyboard.press("Enter");
        const error = page.locator("#gc-error");
        await expect(error).toBeVisible();
        await expect(error).toHaveAttribute("role", "alert");
        await expect(password).toHaveAttribute("aria-invalid", "true");
        await expect(password).toHaveAttribute("aria-describedby", "gc-error");
        await expect(login).not.toHaveAttribute("aria-invalid", "true");
        await expect(login).toBeFocused();

        // 2. Refused credentials: both fields are about it, and the focus is still in the window.
        await page.keyboard.press("Tab");
        await expect(password).toBeFocused();
        await page.keyboard.type("not-the-password"); // test fixture, not a real secret
        await page.keyboard.press("Enter");
        await expect(login).toHaveAttribute("aria-invalid", "true", { timeout: 10_000 });
        await expect(password).toHaveAttribute("aria-invalid", "true");
        await expect(login).toHaveAttribute("aria-describedby", "gc-error");
        await expect(error).not.toBeEmpty();
        await expect.poll(() => holdsFocus(dialog)).toBe(true);
    });
});
