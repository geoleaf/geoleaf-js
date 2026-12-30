// Keyboard-only journeys through the plugins that take their input on the map: drawing an
// entity, measuring a surface, placing the origin of isochrones, reordering an itinerary.
//
// WHY. These plugins were built for the pointer: a line traced by clicks, a surface by clicks or a
// drag, an origin by a click on the map, a list of steps rebuilt — focus lost — at every move.
// Each journey is played with the keyboard ALONE once the page is up: no click, no
// `element.focus()`, names read from the accessibility tree where the journey depends on them.
// A point is designated the way a keyboard user does it, through the core's pointer dialog and
// its « Coordinates or address » field; what the journey asserts is that the plugin opens that
// dialog, takes the point it gives, and leaves the focus where the user can go on.
//
// The coordinates typed lie inside the profile's extent: the engine clamps any centre to its
// `maxBounds`, and a point outside would be moved before it is given.

import fs from "node:fs";
import path from "node:path";
import packages from "../scripts/lib/packages.cjs";
import { test, expect } from "./helpers/test.js";
import type { Locator, Page } from "@playwright/test";
import { baseURL } from "./helpers/base-url.js";
import { installSignals, bootPage } from "./helpers/mount.js";
import { armAppReadyWitness, waitAppReadyWitness } from "./helpers/boot.js";
import { tabTo, tabToTab } from "./helpers/keyboard.js";
import { toolOptions } from "./helpers/shell.js";
import { acceptEveryGeometry } from "./helpers/editor.js";
import type { CoreMapApi, Win } from "./helpers/page-api.js";
import {
    anchorOf,
    layerFeatures,
    layerWith,
    positionInExtent,
    rewriteBundle,
    themeShowing,
    type ProfileFeature,
} from "./helpers/reference-profile.js";

/** A captured answer of the isochrone engine, reduced to what the journey reads. */
interface CapturedAnswer {
    request: { contours: { time: number }[] };
    status: number;
    body: { features: unknown[] };
}

/** The package's directory: the registry of packages types its entries as bare objects. */
const ISOCHRONE_PACKAGE = packages.requireByDirName("isochrone") as { absDir: string };

/** The captured answer of the isochrone engine, read from the package (never a path written here). */
const ISOCHRONE: CapturedAnswer = JSON.parse(
    fs.readFileSync(
        path.join(ISOCHRONE_PACKAGE.absDir, "fixtures", "valhalla-isochrone-nominal.json"),
        "utf8"
    )
);

/** A typed point, around the middle of the profile's extent. */
interface TypedPoint {
    lat: number;
    lng: number;
    /** What the user types: « latitude, longitude ». */
    text: string;
}

/** A point `dLat` north and `dLng` east of the middle of the extent, as typed. */
function typed(dLat: number, dLng: number): TypedPoint {
    const middle = positionInExtent(0.5, 0.5);
    const lat = Number((middle.lat + dLat).toFixed(1));
    const lng = Number((middle.lng + dLng).toFixed(1));
    return { lat, lng, text: `${lat}, ${lng}` };
}

const FIRST = typed(0, 0);
const SECOND = typed(-0.1, 0.2);
const THIRD = typed(0.2, 0.1);

/**
 * A layer of points whose entries open a popup, each point drawn on its own — the entity list
 * names its rows after it.
 */
const POINTS = layerWith(
    { geometry: "point", localFile: true, titled: true, clustered: false },
    "une couche de points titrée, lue dans un fichier local, sans regroupement"
);
/** Where the map goes before the list is opened: on the layer's first point. */
const POINTS_AT = anchorOf(layerFeatures(POINTS)[0] as ProfileFeature);

const FIELD_NAME = /Coordonnées ou adresse|Coordinates or address/;
const POINTER_DIALOG = "section.gl-map-pointer[role='dialog']";

async function boot(page: Page): Promise<void> {
    await installSignals(page);
    await armAppReadyWitness(page);
    await bootPage(page);
    await waitAppReadyWitness(page);
    await expect(page.locator("#gl-loader")).toBeHidden({ timeout: 15_000 });
}

/** The button of a function, once the menu shows it. */
const functionButton = (page: Page, id: string): Locator =>
    page.locator(`button[data-gl-function="${id}"]:visible`);

/**
 * Reaches a function of the menu: the tabs with the arrows, opened with Enter until one shows it,
 * then the ribbon — one tab stop, its other buttons by the arrows.
 */
async function reachFunction(page: Page, id: string): Promise<Locator> {
    const button = functionButton(page, id);
    const tabs = page.locator("[data-gl-tab]:visible");
    await expect(tabs.first()).toBeVisible({ timeout: 15_000 });
    for (let i = 0; (await button.count()) === 0 && i < (await tabs.count()); i++) {
        await tabToTab(page, tabs.nth(i));
        await page.keyboard.press("Enter");
    }
    await expect(button, `the function "${id}" is in no tab`).toHaveCount(1);
    const row = button.locator("xpath=ancestor::*[@role='toolbar'][1]");
    // A field of the ribbon keeps its own stop and its own arrows: the buttons come after it.
    const isOnButton = (el: Element): boolean =>
        [...el.children].some((c) => c === document.activeElement && c.tagName === "BUTTON");
    for (let i = 0; i < 80; i++) {
        if (await row.evaluate(isOnButton)) break;
        await page.keyboard.press("Tab");
    }
    for (let i = 0; i < 24; i++) {
        if (await button.evaluate((el) => el === document.activeElement)) break;
        await page.keyboard.press("ArrowRight");
    }
    await expect(button, "the function is not reached with the arrows").toBeFocused();
    return button;
}

/** Starts a tool of the map from its function: a tab that opens on a tool has started it. */
async function startWithKeys(page: Page, id: string): Promise<Locator> {
    const button = await reachFunction(page, id);
    if ((await button.getAttribute("aria-pressed")) !== "true") await page.keyboard.press("Enter");
    await expect(button).toHaveAttribute("aria-pressed", "true", { timeout: 20_000 });
    return toolOptions(page);
}

/**
 * Types a point into the open pointer dialog and adds it: the field, the coordinates, Enter
 * (the map goes there, the focus to the main button), Enter (the point is taken).
 * @param page
 * @param dialog
 * @param latLon
 * @param main The dialog's main button.
 */
async function typePoint(page: Page, dialog: Locator, latLon: string, main: RegExp): Promise<void> {
    // Zoom in first, the focus still on a button of the dialog: at the profile's whole extent the
    // engine clamps any centre to its `maxBounds`, and the typed point would be moved.
    await page.keyboard.press("+");
    await page.keyboard.press("+");
    const field = dialog.getByRole("textbox", { name: FIELD_NAME });
    await tabTo(page, field, 20);
    await page.keyboard.press("ControlOrMeta+A");
    await page.keyboard.type(latLon);
    await page.keyboard.press("Enter");
    const button = dialog.getByRole("button", { name: main });
    await expect(button).toBeFocused();
    // The main button holds the focus from the start: wait until the map has gone to the typed
    // point, or Enter takes the centre it left.
    const [lat, lon] = latLon.split(",").map((v) => Number(v).toFixed(5));
    await expect(dialog.locator(".gl-map-pointer__position")).toHaveText(
        new RegExp(`${lat}, ${lon}`)
    );
    await page.keyboard.press("Enter");
}

/**
 * The text a keyed announcement holds, once written — read from the message node, which carries
 * its text at once and writes it after a short delay.
 */
function announced(page: Page, key: string): Promise<string> {
    return page.evaluate(
        (k) =>
            [...document.querySelectorAll(`[data-gl-key="${k}"]`)]
                .map((n) => (n as HTMLElement).dataset["glText"] ?? "")
                .join(" | "),
        key
    );
}

test.describe("[a11y][keyboard] map input plugins — deploy-full", () => {
    test.use({
        baseURL: baseURL("full"),
        serviceWorkers: "block",
        viewport: { width: 1440, height: 900 },
    });

    test("editor: trace a line through the pointer, then the creation form opens", async ({
        page,
        context,
    }) => {
        test.setTimeout(120_000);
        // An editable layer that takes points only leaves the line tool offered disabled, rightly:
        // every editable layer is made to take a line. The subject here is the keyboard, not the
        // profile.
        await acceptEveryGeometry(context);
        await boot(page);

        // 1. The function starts the editor, whose shapes are the options of the tool.
        const options = await startWithKeys(page, "editor.draw");
        const line = options.getByRole("button", { name: /^(Ligne|Line)$/ });
        await tabTo(page, line);
        await expect(line).toBeEnabled();

        // 2. Enter on the shape opens the core's pointer, as a session of points.
        await page.keyboard.press("Enter");
        const dialog = page.locator(POINTER_DIALOG);
        await expect(dialog).toBeVisible({ timeout: 20_000 });
        await expect(
            dialog.getByRole("button", { name: /Ajouter ce point|Add this point/ })
        ).toBeFocused();

        // 3. Two points typed, then « Finish ».
        const add = /Ajouter ce point|Add this point/;
        await typePoint(page, dialog, FIRST.text, add);
        await typePoint(page, dialog, SECOND.text, add);
        const finish = dialog.getByRole("button", { name: /Terminer|Finish/ });
        await tabTo(page, finish, 20);
        await page.keyboard.press("Enter");

        // 4. The pointer goes, and the line is filed like a traced one: the creation form, the
        // focus inside it.
        await expect(dialog).toBeHidden();
        const form = page.getByRole("dialog", { name: /Créer une entité|Create a feature/ });
        await expect(form).toBeVisible({ timeout: 15_000 });
        await expect
            .poll(() => form.evaluate((el) => el.contains(document.activeElement)))
            .toBe(true);
    });

    test("measure: a polygon by three typed points, its result said", async ({ page }) => {
        test.setTimeout(120_000);
        await boot(page);

        // 1. The function starts the measure, whose kinds are the options of the tool.
        const options = await startWithKeys(page, "measure.tool");
        const polygon = options.getByRole("button", { name: /^Polygone?$/ });
        await tabTo(page, polygon);

        // 2. Enter opens the pointer, named after the kind.
        await page.keyboard.press("Enter");
        const dialog = page.locator(POINTER_DIALOG);
        await expect(dialog).toBeVisible({ timeout: 20_000 });
        await expect(dialog).toHaveAccessibleName(/polygone|polygon/i);

        // 3. Three points; each is listed in the recap, under its caption.
        const add = /Ajouter ce point|Add this point/;
        await typePoint(page, dialog, FIRST.text, add);
        await typePoint(page, dialog, SECOND.text, add);
        await typePoint(page, dialog, THIRD.text, add);
        const recap = page.locator(".gl-measure-recap");
        await expect(recap.locator("caption, .gl-measure-recap__caption").first()).toBeAttached();
        await expect(recap.locator("tbody tr")).toHaveCount(3);

        // 4. « Finish »: the pointer goes, the focus is back on the kind, the area is said.
        const finish = dialog.getByRole("button", { name: /Terminer|Finish/ });
        await tabTo(page, finish, 20);
        await page.keyboard.press("Enter");
        await expect(dialog).toBeHidden();
        await expect(polygon).toBeFocused();
        await expect.poll(() => announced(page, "measure:result")).toMatch(/Surface mesurée|area/i);
    });

    test("isochrone: « Enter a point » takes a typed origin, the zones are computed", async ({
        page,
    }) => {
        test.setTimeout(120_000);
        let askedFrom: { lat: number; lon: number } | null = null;
        await page.route(
            (url) => url.pathname === "/isochrone",
            (route) => {
                const question = JSON.parse(
                    new URL(route.request().url()).searchParams.get("json") ?? "{}"
                ) as { locations?: { lat: number; lon: number }[] };
                askedFrom = question.locations?.[0] ?? null;
                return route.fulfill({
                    status: ISOCHRONE.status,
                    contentType: "application/json",
                    body: JSON.stringify(ISOCHRONE.body),
                });
            }
        );
        // The captured answer holds the zones of ITS question: the profile asks for those
        // durations, or the plugin would refuse an answer that is not the one to what it asked.
        const rewritten = await rewriteBundle(page, (bundle) => {
            const settings = bundle.modules["isochrone"];
            if (settings) settings["durations"] = ISOCHRONE.request.contours.map((c) => c.time);
        });
        await boot(page);
        expect(rewritten.served, "the bundle was not rewritten").toBeGreaterThan(0);

        // 1. The function starts the tool.
        const options = await startWithKeys(page, "isochrone.tool");

        // 2. « Enter a point » opens the core's pointer — no click on the map needed, no GPS.
        const pick = options.getByRole("button", { name: /^(Saisir un point|Enter a point)$/ });
        await tabTo(page, pick, 40);
        await page.keyboard.press("Enter");
        const dialog = page.getByRole("dialog", { name: /Origine des zones|Origin of the zones/ });
        await expect(dialog).toBeVisible({ timeout: 15_000 });

        // 3. A typed origin: the engine is asked from there, and the zones are listed under the
        // options of the tool.
        await typePoint(page, dialog, FIRST.text, /Valider ce point|Use this point/);
        await expect(dialog).toBeHidden();
        const count = ISOCHRONE.body.features.length;
        const rows = options.locator("li.gl-isochrone__row");
        await expect(rows).toHaveCount(count, { timeout: 30_000 });
        expect(askedFrom, "the engine was not asked from the typed origin").toMatchObject({
            lat: expect.closeTo(FIRST.lat, 4),
            lon: expect.closeTo(FIRST.lng, 4),
        });
        // « Cancel » stood in for the gestures while the engine answered: the focus it held went
        // back to the first of them, never to the page.
        await expect(
            options.getByRole("button", { name: /^(Placer le point|Place the point)$/ })
        ).toBeFocused();
        await tabTo(page, rows.first().getByRole("button").first(), 10);
    });

    test("routing: two typed steps, « Move down » keeps the focus and the new order", async ({
        page,
    }) => {
        test.setTimeout(120_000);
        await boot(page);

        // 1. The function opens the itinerary.
        await reachFunction(page, "routing.panel");
        await page.keyboard.press("Enter");
        const panel = page.locator(".gl-routing-panel").filter({ visible: true }).first();
        await expect(panel).toBeVisible({ timeout: 15_000 });

        // 2. Two steps typed in the field, Enter each time.
        const field = panel.getByRole("textbox", {
            name: /Adresse ou coordonnées|Address or coordinates/,
        });
        for (const at of [FIRST.text, SECOND.text]) {
            await tabTo(page, field, 40);
            await page.keyboard.press("ControlOrMeta+A");
            await page.keyboard.type(at);
            await page.keyboard.press("Enter");
        }
        const list = panel.getByRole("list", { name: /Étapes de l'itinéraire|Itinerary steps/ });
        const items = list.locator("li.gl-routing-steps__item");
        await expect(items).toHaveCount(2, { timeout: 10_000 });
        const names = list.locator(".gl-routing-steps__name");
        const first = (await names.nth(0).textContent()) ?? "";
        const second = (await names.nth(1).textContent()) ?? "";
        expect(first).not.toBe(second);

        // 3. « Move down » on the first step, with Enter: the order changes, the focus stays on
        // a control of the moved step — the list is rearranged in place, not rebuilt.
        const down = items.nth(0).getByRole("button", { name: /Descendre|Move down/ });
        await tabTo(page, down, 40);
        await page.keyboard.press("Enter");
        await expect(names).toHaveText([second, first]);
        await expect
            .poll(() => items.nth(1).evaluate((el) => el.contains(document.activeElement)))
            .toBe(true);
    });

    test("address search: never over the entity list while the entity it opened is shown", async ({
        page,
        context,
    }) => {
        // Opened, the list once stepped down under the feature popup it would otherwise hide; it
        // then went under the address search too, which covered its title and its close button — a
        // focused control hidden (WCAG 2.4.11). In its pane, nothing may lie over either.
        // Preparation: the layer of points whose entries open a popup is shown by the theme the
        // page starts on.
        const rewritten = await rewriteBundle(context, (bundle) => {
            bundle.themes.defaultTheme = themeShowing(POINTS.id).id;
        });
        await boot(page);
        expect(rewritten.served, "the bundle was not rewritten").toBeGreaterThan(0);
        // Preparation, not the journey: a point in view, the entity opened stays on screen.
        await page.evaluate(
            (center) =>
                (window as Win<CoreMapApi>).GeoLeaf.Core.getMap()
                    .getNativeMap()
                    .jumpTo({ center, zoom: 14 }),
            POINTS_AT
        );
        await page.waitForTimeout(1500);
        await reachFunction(page, "map-access.list");
        await page.keyboard.press("Enter");
        const list = page.locator(".gl-map-access");
        await expect(list).toBeVisible({ timeout: 10_000 });
        await tabTo(page, list.locator(`[data-key^="${POINTS.id}|"]`).first());
        await page.keyboard.press("Enter");
        await expect(page.locator(".gl-poi-popup, body.gl-poi-sidepanel-open")).not.toHaveCount(0, {
            timeout: 10_000,
        });
        const pane = page.locator(".gl-shell__pane").filter({ has: list });
        for (const part of ['[data-gl-function="shell.close"]', ".gl-shell__pane-title"]) {
            await expect
                .poll(
                    () =>
                        pane.locator(part).evaluate((b) => {
                            const r = b.getBoundingClientRect();
                            const top = document.elementFromPoint(
                                r.x + r.width / 2,
                                r.y + r.height / 2
                            );
                            return !!top && b.contains(top);
                        }),
                    { message: `${part} is covered` }
                )
                .toBe(true);
        }
    });
});
