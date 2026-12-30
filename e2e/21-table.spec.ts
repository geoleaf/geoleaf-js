// E2E table (@geoleaf-plugins/table) on deploy-coverage (port 8769).
//
// End-to-end guard for the core → plugin table extraction: proves that, once
// the plugin is loaded, the GeoLeaf.Table facade mounts, the table is built
// through the plugin lifecycle and shown in the bottom pane of the interface,
// and that open/close + the wiring of its menu function
// (`geoleaf:toolbar:action` → Table.show) hold in a browser.
//
// 2026-07-02 — table converted to a LAZY plugin (registerLazy +
// registerLazyForAction in init.js, like print/measure/editor — cf.
// 14-print.spec.ts). The `dist/geoleaf-table.plugin.js` bundle is no longer
// loaded at boot: the function is in the menu at once (registerLazyForAction),
// but GeoLeaf.Table only exists after a load (real click or
// GeoLeaf.plugins.load('table')).
//
// TWO distinct lazinesses, not to be conflated:
//   1. the BUNDLE is lazy (registerLazy)             → lifted by plugins.load('table')
//   2. the DOM PANEL is lazy (TB-01, d2e3187a)       → lifted by the `table` action
// `defaultVisible: false` ⇒ `geoleaf:map:ready` builds nothing;
// `TableLifecycle.ensureInitialized()` builds the DOM on the action's 1st
// trigger, then `entry.ts` shows it. Loading the bundle alone thus does NOT
// make `.gl-table-panel` appear — the menu does (`openTable`).
//
// Target: deploy-coverage — a copy of deploy-core (the reference profile,
// `modules.table.showButton` not disabled). Port 8769 is started by
// playwright.config.js's webServer; `npm run build:deploy-coverage` must have
// populated `deploy/deploy-coverage` beforehand (after `build:deploy:all`).
//
// Scope: deterministic guard of the extraction (mount + facade + open + UI).
// The rich data-driven flow (layer selection → rows, sort, row selection →
// map highlight/zoom, GeoJSON/CSV/KML/GPX/Excel export) is deliberately left
// to the MANUAL desktop+mobile test: it depends on a `table.enabled` layer
// *visible* at boot and loaded as full GeoJSON (vectorTiles layers expose no
// `features`), which is not deterministic here — same posture as
// 04-core-ui-features / 05-accessibility which only assert the panel's
// presence.
//
// `serviceWorkers: 'block'`: same precaution as the other plugin specs on PWA
// variants.

import type { Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { registerCoverageCollection } from "./helpers/coverage.js";
import { bootMapUntilIdle } from "./helpers/boot.js";
import type { EarlyWin, PluginsApi, Win } from "./helpers/page-api.js";
import { openPane, pressFunction } from "./helpers/shell.js";

test.use({ baseURL: baseURL("coverage"), serviceWorkers: "block" });

// This spec already TARGETED the instrumented variant without ever yielding
// its coverage: the bundle was measured, the data thrown away at page close.
// The wiring below pours it in. ⚠️ It only has value since the istanbul
// `include` covers `src/capabilities/**`: before that, the code exercised
// here was OUTSIDE the denominator, and three more dumps would have moved
// nothing.
registerCoverageCollection(test, "table");

/** The members of the table facade this spec calls. */
interface TableFacade {
    open(): void;
    show(): void;
    hide(): void;
    toggle(): void;
    isOpen(): boolean;
    setLayer(layerId: string): void;
    sortByField(field: string): void;
    getSelectedIds(): unknown[];
}

/** What this spec calls on the page. */
type Api = PluginsApi & { Table: TableFacade };

const PANEL = ".gl-table-panel";
/** The bottom pane of the interface, which holds the table. */
const PANE = ".gl-shell__pane--bottom";

const TABLE_CHUNK = /geoleaf-table\.plugin\.js/;

/** Returns whether a resource matching `re` has been requested by the page. */
function resourceLoaded(page: Page, re: RegExp): Promise<boolean> {
    return page.evaluate(
        (src) => performance.getEntriesByType("resource").some((e) => new RegExp(src).test(e.name)),
        re.source
    );
}

/** Loads the lazy table plugin (what the toolbar action does) and waits for its API. */
async function armTable(page: Page): Promise<void> {
    await page.evaluate(() => (window as Win<Api>).GeoLeaf.plugins.load("table"));
    await page.waitForFunction(
        () => typeof (window as EarlyWin<Partial<Api>>).GeoLeaf?.Table === "object",
        null,
        { timeout: 10000 }
    );
}

/**
 * Opens the table from the menu, as a user does — the ONLY path that builds the panel (TB-01 in
 * docs/specs/plugins/CDC_table.md): with `modules.table.defaultVisible: false`, loading the
 * bundle does not make `.gl-table-panel` exist.
 */
async function openTable(page: Page): Promise<void> {
    await openPane(page, "table.panel", "table");
    await expect(page.locator(PANEL)).toBeVisible({ timeout: 15_000 });
}

test.describe("21-table — lazy boundary (registerLazy + registerLazyForAction)", () => {
    test("the namespace and the lazy bundle are both absent at boot", async ({ page }) => {
        await bootMapUntilIdle(page);
        const ns = await page.evaluate(
            () => typeof (window as EarlyWin<Partial<Api>>).GeoLeaf?.Table
        );
        expect(ns).toBe("undefined");
        expect(await resourceLoaded(page, TABLE_CHUNK)).toBe(false);
    });

    test("the table is offered at boot, before its bundle (lazy action)", async ({ page }) => {
        await bootMapUntilIdle(page);
        // The menu draws the declared function at once. The bottom pane that holds it is folded:
        // its button is what the user sees.
        await expect(page.locator(`${PANE} [data-gl-function="table.panel"]`)).toBeAttached({
            timeout: 10000,
        });
        await expect(page.locator('[data-gl-function="shell.bottom"]')).toBeVisible();
        expect(await resourceLoaded(page, TABLE_CHUNK)).toBe(false);
    });
});

test.describe("21-table — façade + panneau + ouverture (deploy-coverage, profil de référence)", () => {
    test("le plugin se charge et le panneau se monte (chargement lazy)", async ({ page }) => {
        await bootMapUntilIdle(page);
        await armTable(page);
        expect(await resourceLoaded(page, TABLE_CHUNK)).toBe(true);

        // The plugin bundle is injected and the facade mounted on the public namespace.
        const api = await page.evaluate(() => {
            const T = (window as EarlyWin<Partial<Api>>).GeoLeaf?.Table;
            if (!T) return null;
            const members: (keyof TableFacade)[] = [
                "open",
                "show",
                "hide",
                "toggle",
                "setLayer",
                "sortByField",
                "getSelectedIds",
            ];
            return members.map((m) => typeof T[m]);
        });
        expect(api).not.toBeNull();
        expect(api).toEqual([
            "function",
            "function",
            "function",
            "function",
            "function",
            "function",
            "function",
        ]);

        // TB-01 — `defaultVisible: false` in its STRONG form: loading the
        // bundle builds NO DOM. (Before d2e3187a, panel.ts attached the hidden
        // panel at plugin boot; no longer the contract — cf. lifecycle.ts
        // `_onMapReady`.)
        await expect(page.locator(PANEL)).toHaveCount(0);

        // The function's first press builds the panel (ensureInitialized).
        await openTable(page);
    });

    test("open() révèle un panneau fonctionnel, toggle() le referme", async ({ page }) => {
        await bootMapUntilIdle(page);
        await armTable(page);
        // TB-01: the panel only exists after the function's 1st press, which
        // builds AND opens it. It is closed back through the facade to recover
        // EXACTLY the precondition tested below (panel built, closed) before
        // exercising open().
        await openTable(page);
        const panel = page.locator(PANEL);
        await page.evaluate(() => (window as Win<Api>).GeoLeaf.Table.hide());
        await expect(panel).toBeHidden();

        // Open via the public facade.
        await page.evaluate(() => (window as Win<Api>).GeoLeaf.Table.open());
        await expect(panel).toBeVisible({ timeout: 10000 });

        // The toolbar and its controls are rendered.
        await expect(page.locator(".gl-table-panel__toolbar")).toBeVisible();
        await expect(page.locator("[data-table-layer-select]")).toBeAttached();
        await expect(page.locator("[data-table-search]")).toBeAttached();

        // Without a selection, the selection-dependent actions are disabled.
        await expect(page.locator("[data-table-btn='zoom']")).toBeDisabled();
        await expect(page.locator("[data-table-btn='highlight']")).toBeDisabled();

        // Close via the facade.
        await page.evaluate(() => (window as Win<Api>).GeoLeaf.Table.toggle());
        await expect(panel).toBeHidden();
    });

    test("la fonction `table.panel` du menu déclenche le chargement lazy PUIS l'ouverture", async ({
        page,
    }) => {
        await bootMapUntilIdle(page);
        expect(await resourceLoaded(page, TABLE_CHUNK)).toBe(false);

        // No pre-load: the interface loads the bundle of a lazy action before it answers it.
        await openTable(page);
        expect(await resourceLoaded(page, TABLE_CHUNK)).toBe(true);
    });
});

// The table stands in the bottom pane of the interface. happy-dom lays nothing out: what depends
// on the drawn height — the pane bounds it, the map ends on it — is held here.
test.describe("21-table — the bottom pane", () => {
    test.use({
        viewport: { width: 1440, height: 900 },
        contextOptions: { reducedMotion: "reduce" },
    });

    /** The room the interface reserves, the height drawn, and what the pane covers of the map. */
    function measure(page: Page): Promise<{ drawn: number; reserved: number; over: number }> {
        return page.evaluate((sel) => {
            const pane = document.querySelector<HTMLElement>(sel);
            const map = document.querySelector<HTMLElement>("#geoleaf-map");
            const frame = document.querySelector<HTMLElement>(".gl-shell");
            if (!pane || !map || !frame) throw new Error("the pane or the map is not in the page");
            return {
                drawn: pane.offsetHeight,
                reserved: parseFloat(frame.style.getPropertyValue("--gl-shell-bottom")),
                over: map.getBoundingClientRect().bottom - pane.getBoundingClientRect().top,
            };
        }, PANE);
    }

    // A height that is only computed is wrong as soon as something else bounds the pane: dragged
    // under its floor, or in a window made shorter, the map then went on under the table.
    test("the map ends where it starts: dragged under its floor, and in a window made shorter", async ({
        page,
    }) => {
        await bootMapUntilIdle(page);
        await openTable(page);
        const handle = page.getByRole("separator");
        const grip = await handle.boundingBox();
        if (!grip) throw new Error("the handle has no box");
        const before = await measure(page);
        await page.mouse.move(700, grip.y + grip.height / 2);
        await page.mouse.down();
        await page.mouse.move(700, 890, { steps: 5 });
        await page.mouse.up();
        await expect.poll(async () => (await measure(page)).drawn).toBeLessThan(before.drawn);

        for (const height of [900, 500]) {
            await page.setViewportSize({ width: 1440, height });
            // Retried: the room is reserved by an observer, a moment after the window changes.
            await expect(async () => {
                const m = await measure(page);
                expect(m.reserved, `reserved at ${height} px`).toBe(m.drawn);
                expect(m.over, `map under the pane at ${height} px`).toBeLessThanOrEqual(0);
            }).toPass({ timeout: 5000 });
            await expect(page.locator(PANEL)).toBeVisible();
        }
    });

    test("keyboard: the focus enters it, the handle moves it, Escape gives the focus back", async ({
        page,
    }) => {
        await bootMapUntilIdle(page);
        // The button that shows the pane opens the first function of the profile's bottom menu.
        const button = page.locator('[data-gl-function="shell.bottom"]');
        await button.focus();
        await page.keyboard.press("Enter");
        await expect(page.locator(PANEL)).toBeVisible({ timeout: 15_000 });
        await expect(page.getByRole("group", { name: "Tableau" })).toBeFocused();

        // The handle is the top edge of the pane, before the tabs and the button that closes it.
        const handle = page.getByRole("separator", { name: "Changer la hauteur du volet" });
        await expect(async () => {
            await page.keyboard.press("Shift+Tab");
            await expect(handle).toBeFocused({ timeout: 250 });
        }).toPass({ timeout: 5000 });
        const before = await measure(page);
        await page.keyboard.press("ArrowUp");
        await expect.poll(async () => (await measure(page)).drawn).toBeGreaterThan(before.drawn);

        await page.keyboard.press("Escape");
        // Gone, it is not in the Tab order either.
        await expect(page.locator(PANEL)).toBeHidden();
        await expect(button).toBeFocused();
    });

    test("one content at a time: the table and the elevation profile replace each other", async ({
        page,
    }) => {
        await bootMapUntilIdle(page);
        await openTable(page);
        const isOpen = (): Promise<boolean> =>
            page.evaluate(() => (window as Win<Api>).GeoLeaf.Table.isOpen());
        expect(await isOpen()).toBe(true);

        await openPane(page, "elevation-profile.panel", "elevation-profile");
        const profile = page.locator(".gl-elevation-profile");
        await expect(profile).toBeVisible({ timeout: 15_000 });
        await expect(page.locator(PANEL)).toBeHidden();
        expect(await isOpen(), "the table knows it is no longer shown").toBe(false);

        await openTable(page);
        await expect(profile).toBeHidden();
        expect(await isOpen()).toBe(true);
        // Its own button, pressed again, closes it.
        await pressFunction(page, "table.panel");
        await expect(page.locator(PANEL)).toBeHidden();
        expect(await isOpen()).toBe(false);
    });
});
