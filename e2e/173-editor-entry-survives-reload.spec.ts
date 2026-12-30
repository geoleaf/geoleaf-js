/**
 * 173 — AN ENTRY BEING TYPED SURVIVES A RELOAD, AND IS OFFERED BACK
 *
 * 🛑 THE DEFECT. A creation form being filled was lost without a word by a reload, or by a tab
 * the system closed in the background: the three exits a user triggers (cross, Escape, click
 * outside) go through a confirmation, the ones they do not trigger went through nothing.
 *
 * The editor now keeps the form when the page leaves — in the SESSION store, one entry per
 * profile — and offers it at the next entry into the editor: "Resume your entry?". Accepted, the
 * capture's marker is back, the form reopens on its layer with what was typed, and saving it
 * creates the feature. Declined, the entry is erased and never offered again.
 *
 * Seen red on the bundle built before the change: after the reload, the editor's button opened
 * its options and nothing else — no question, no form.
 *
 * ⚠️ THE EDITOR IS ENTERED BY ITS BUTTON IN THE MENU, a real click: the plugin is lazy, and what the
 * spec proves is that the offer comes at the user's own first gesture, on a plugin that was not
 * loaded yet.
 */

import type { BrowserContext, Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { drawOption } from "./helpers/editor.js";
import { pressFunction } from "./helpers/shell.js";
import { serveBasemapTilesLocally } from "./helpers/basemap.js";
import type { CoreMapApi, EarlyWin, LayersApi, PluginsApi, Win } from "./helpers/page-api.js";
import {
    REFERENCE_PROFILE,
    bundleLayer,
    defaultTheme,
    layerWith,
    propertyName,
    rewriteBundle,
    themeShowing,
    titleProperty,
    visibleLayerIds,
} from "./helpers/reference-profile.js";

test.use({ baseURL: baseURL("full") });

const LAYER = layerWith(
    { geometry: "point", localFile: true, titled: true, clustered: false },
    "une couche de points titrée, à fichier local, sans regroupement"
);
/** The one property the form captures: the layer's title. */
const TITLE = titleProperty(LAYER);
const ENDPOINT = "https://backend.test/captures";
const WAIT_MS = 20_000;
const TYPED = "Saisie interrompue 173";
const FORM = ".gl-form-modal-panel:not(.gl-form-modal-confirm)";
const QUESTION = ".gl-form-modal-confirm";

/** What this spec calls on the page. */
type Api = CoreMapApi &
    PluginsApi &
    LayersApi & {
        Editor: { AddForm: { openAddForm(at: { lat: number; lng: number }): void } };
    };

/** Makes the layer editable and writable, its title the only field the form captures. */
async function armLayer(context: BrowserContext): Promise<void> {
    await rewriteBundle(context, (bundle) => {
        if (!visibleLayerIds(defaultTheme()).includes(LAYER.id)) {
            bundle.themes.defaultTheme = themeShowing(LAYER.id).id;
        }
        const cfg = bundleLayer(bundle, LAYER);
        cfg.edition = { create: true, update: true, delete: true };
        cfg.editableGeometryTypes = ["Point"];
        cfg.offline = { ...(cfg.offline ?? {}), enabled: false };
        cfg.write = {
            enabled: true,
            endpoint: ENDPOINT,
            dialect: "collection",
            geometryProperty: "geom",
            properties: [TITLE],
        };
        const fields = cfg.attributes?.fields ?? [];
        const field = fields.find((f) => propertyName(f) === TITLE);
        if (!field) {
            throw new Error(`\`${LAYER.id}\` ne déclare plus le champ \`properties.${TITLE}\``);
        }
        for (const other of fields) delete other.edit;
        field.edit = {};
    });
    // The write is held by the device: what the spec reads is the layer's store.
    await context.route(`${ENDPOINT}**`, (route) => route.abort("internetdisconnected"));
}

/** Boots the page and waits for the layer's features. */
async function boot(page: Page): Promise<void> {
    await expect(page.locator("#geoleaf-map")).toBeVisible({ timeout: WAIT_MS });
    await page.waitForFunction(
        (id) => {
            try {
                const G = (window as EarlyWin<Partial<Api>>).GeoLeaf;
                return (G?.Layers?.getFeatureCount(id) ?? 0) > 0;
            } catch {
                return false;
            }
        },
        LAYER.id,
        { timeout: WAIT_MS }
    );
}

/** Opens the creation form at the map's centre and types in it — without saving. */
async function typeAnEntry(page: Page): Promise<void> {
    await page.evaluate(() => (window as Win<Api>).GeoLeaf.plugins.load("editor"));
    await page.waitForFunction(
        () => typeof (window as EarlyWin<Partial<Api>>).GeoLeaf?.Editor === "object",
        null,
        { timeout: 15_000 }
    );
    await page.evaluate(() => {
        const G = (window as Win<Api>).GeoLeaf;
        const c = G.Core.getMap().getNativeMap().getCenter();
        G.Editor.AddForm.openAddForm({ lat: c.lat, lng: c.lng });
    });
    await expect(page.locator(FORM)).toBeVisible({ timeout: 8000 });
    await page.locator(".gl-form-modal__layer select").selectOption(LAYER.id);
    await page.locator(`#gl-field-${TITLE}`).fill(TYPED);
}

/** The session-store keys the editor keeps an entry under. */
function keptKeys(page: Page): Promise<string[]> {
    return page.evaluate(() =>
        Object.keys(sessionStorage).filter((key) => key.startsWith("gl-editor-draft:"))
    );
}

/** Reloads, boots, and enters the editor by its button. */
async function reloadAndEnterEditor(page: Page): Promise<void> {
    await page.reload();
    await boot(page);
    await pressFunction(page, "editor.draw");
}

test.beforeEach(async ({ context, page }) => {
    await serveBasemapTilesLocally(context, REFERENCE_PROFILE);
    await armLayer(context);
    await page.goto("/");
    await boot(page);
});

test("🛑 l'entrée tapée est proposée après un rechargement, reprise, puis enregistrée", async ({
    page,
}) => {
    await typeAnEntry(page);
    await reloadAndEnterEditor(page);

    // Offered, not reopened on its own: the question comes first, and no form under it.
    const question = page.locator(QUESTION);
    await expect(question).toBeVisible({ timeout: WAIT_MS });
    await expect(page.locator(FORM)).toHaveCount(0);
    await question.locator(".gl-form-modal__btn-save").click();

    // The form is back on its layer, with what was typed, and the capture's marker on the map.
    await expect(page.locator(FORM)).toBeVisible({ timeout: WAIT_MS });
    await expect(page.locator(".gl-form-modal__layer select")).toHaveValue(LAYER.id);
    await expect(page.locator(`#gl-field-${TITLE}`)).toHaveValue(TYPED);
    await expect(page.locator(".gl-editor-placement-marker")).toHaveCount(1);

    // A draft like any other: saved, it is a feature of its layer, and nothing is kept of it.
    await page.locator(`${FORM} .gl-form-modal__btn-save`).click();
    await expect(page.locator(FORM)).toHaveCount(0, { timeout: 10_000 });
    await expect
        .poll(() =>
            page.evaluate(
                ({ id, title, typed }) =>
                    (window as Win<Api>).GeoLeaf.Layers.getFeatures(id).filter(
                        (f) => f.properties?.[title] === typed
                    ).length,
                { id: LAYER.id, title: TITLE, typed: TYPED }
            )
        )
        .toBe(1);
    expect(await keptKeys(page)).toEqual([]);
});

test("🛑 refusée, l'entrée est effacée et n'est plus proposée", async ({ page }) => {
    await typeAnEntry(page);
    await reloadAndEnterEditor(page);

    const question = page.locator(QUESTION);
    await expect(question).toBeVisible({ timeout: WAIT_MS });
    expect(await keptKeys(page)).toHaveLength(1);
    await question.locator(".gl-form-modal__btn-delete").click();
    await expect(question).toHaveCount(0);
    await expect(page.locator(FORM)).toHaveCount(0);
    expect(await keptKeys(page)).toEqual([]);

    // The next entry into the editor asks nothing: its options show, and that is all.
    await reloadAndEnterEditor(page);
    await expect(drawOption(page, "point")).toBeVisible({ timeout: WAIT_MS });
    await expect(question).toHaveCount(0);
});

test("une saisie enregistrée ne laisse rien à reprendre", async ({ page }) => {
    await typeAnEntry(page);
    await page.locator(`${FORM} .gl-form-modal__btn-save`).click();
    await expect(page.locator(FORM)).toHaveCount(0, { timeout: 10_000 });
    await reloadAndEnterEditor(page);
    await expect(drawOption(page, "point")).toBeVisible({ timeout: WAIT_MS });
    await expect(page.locator(QUESTION)).toHaveCount(0);
    expect(await keptKeys(page)).toEqual([]);
});

test("🛑 fermée sans réponse, l'entrée reste gardée, même après une autre saisie enregistrée", async ({
    page,
}) => {
    await typeAnEntry(page);
    await reloadAndEnterEditor(page);
    const question = page.locator(QUESTION);
    await expect(question).toBeVisible({ timeout: WAIT_MS });
    await page.keyboard.press("Escape");
    await expect(question).toHaveCount(0);
    await expect(page.locator(FORM)).toHaveCount(0);

    // Another entry, saved: its end takes nothing of the one left waiting.
    await typeAnEntry(page);
    await page.locator(`${FORM} .gl-form-modal__btn-save`).click();
    await expect(page.locator(FORM)).toHaveCount(0, { timeout: 10_000 });
    expect(await keptKeys(page)).toHaveLength(1);

    await reloadAndEnterEditor(page);
    await expect(question).toBeVisible({ timeout: WAIT_MS });
});
