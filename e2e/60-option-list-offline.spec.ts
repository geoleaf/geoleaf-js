/**
 * 60 — A DROPDOWN LOADING ITS CHOICES FROM A URL FILLS OFF-NETWORK, ON THE SHIPPED BUNDLE.
 *
 * The gesture this proves: the profile is prepared for offline use while the network is there;
 * the network is cut; the technician opens a form, and the field whose choices come from a URL
 * (`fetchOptions`) offers them — with no request.
 *
 * What no unit suite can give: the real preparation (`CacheManager.cacheProfile`, enumerating
 * the RAW layer configurations), the core keeping the list in IndexedDB, the editor plugin
 * wiring the field renderer's resolver to the core, and a real form.
 *
 * 🛑 THE DEFECT IT CLOSES. The dropdown re-fetched its URL at every render, with no copy the
 * device keeps: off the network it showed its placeholder alone, and a form was incomplete by
 * construction.
 *
 * ⚠️ THREE TRAPS THIS SPEC IS BUILT AROUND.
 * 1. The field's STATIC list is removed. A static list declared beside `fetchOptions` is the
 *    documented fallback: left in place, it would fill the dropdown off-network by itself and
 *    this spec would come out green having proved nothing.
 * 2. Service workers are BLOCKED. Under `deploy-full` the worker serves same-origin resources
 *    from its own cache: it would prove the worker, not the kept list.
 * 3. The list's route REFUSES while the network is cut: a `context.route` still answers under
 *    `setOffline(true)` (measured by spec 53), which would let a request that should not
 *    exist succeed.
 *
 * ⚠️ The preparation reads the layer's RAW configuration file, the runtime reads the inlined
 * `profile-bundle.json`: both are patched, or each half would see a different field.
 */

import type { Route } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { serveBasemapTilesLocally } from "./helpers/basemap.js";
import { goOffline, recordRequests } from "./helpers/offline.js";
import type { EarlyCoreMapApi, EarlyWin, PluginsApi, Win } from "./helpers/page-api.js";
import {
    REFERENCE_PROFILE,
    boundTaxonomy,
    bundleLayer,
    bundleRoute,
    editedFields,
    layerConfigPath,
    layerWith,
    propertyName,
    type LayerConfig,
    type LayerField,
    type ProfileBundle,
} from "./helpers/reference-profile.js";

test.use({ baseURL: baseURL("full"), serviceWorkers: "block" });

/** One choice of a list. */
interface Choice {
    value: string;
    label: string;
}

/** What this spec calls on the page. */
type Api = PluginsApi & {
    Storage: {
        whenReady(): Promise<unknown>;
        CacheManager: {
            cacheProfile(
                profileId: string,
                options: {
                    selection: { layers: string[]; basemaps: string[]; includeTiles: boolean };
                }
            ): Promise<unknown>;
        };
        DB: { getPreference(key: string, fallback: null): Promise<{ options?: Choice[] } | null> };
    };
    Editor: { toggleMenu(): void };
};

/** Whether the editor offers a field a static list of choices. */
function hasStaticChoices(field: LayerField): boolean {
    const options = field.edit?.["options"];
    return (
        typeof options === "object" &&
        options !== null &&
        Array.isArray((options as { options?: unknown }).options)
    );
}

/** An editable point layer one of whose fields is a dropdown with a static list. */
const LAYER = layerWith(
    {
        geometry: "point",
        editable: true,
        where: (layer) => editedFields(layer).some(hasStaticChoices),
    },
    "une couche de points modifiable dont un champ propose une liste fixe"
);

/**
 * The properties the taxonomy module drives on the layer, if it binds it: their two dropdowns
 * depend on each other, which is not this spec's subject.
 */
function taxonomyProperties(): string[] {
    try {
        const bound = boundTaxonomy({ where: (layer) => layer.id === LAYER.id }, "cette couche");
        return [bound.categoryField, bound.subCategoryField];
    } catch {
        return [];
    }
}

/** The property whose static list is replaced: a plain dropdown, driven by no other module. */
const PROPERTY = ((): string => {
    const driven = taxonomyProperties();
    const field = editedFields(LAYER).find(
        (f) => hasStaticChoices(f) && !driven.includes(propertyName(f))
    );
    if (!field) throw new Error("le profil de référence n'a aucune liste fixe hors taxonomie");
    return propertyName(field);
})();

/** Same origin, and a path no file answers: only the route below does. */
const LIST_PATH = "/e2e-lists/choices.json";
const LIST: Choice[] = [
    { value: "Ouvert", label: "Ouvert" },
    { value: "Fermé", label: "Fermé" },
    { value: "En travaux", label: "En travaux" },
];

/** Replaces the static choices of the field by a list loaded from `LIST_PATH`. */
function patchField(cfg: LayerConfig): void {
    const field = (cfg.attributes?.fields ?? []).find(
        (f) => f.edit !== undefined && propertyName(f) === PROPERTY
    );
    if (!field?.edit) throw new Error(`the layer no longer carries an editable \`${PROPERTY}\``);
    field.edit["options"] = { fetchOptions: LIST_PATH };
}

test.beforeEach(async ({ context }) => {
    await serveBasemapTilesLocally(context, REFERENCE_PROFILE);
});

test.describe("60 — an option list loaded by URL fills off-network", () => {
    test.setTimeout(180_000);

    test("prepared online, the list fills the form with the network cut", async ({
        page,
        context,
    }) => {
        let offline = false;
        // Only a GET answered 200 carries a body to rewrite: the preparation also SIZES its
        // resources (HEAD), and a revalidation can answer 304 — both pass through untouched.
        const rewrite =
            <T>(patch: (json: T) => void) =>
            async (route: Route): Promise<void> => {
                const response = await route.fetch();
                if (route.request().method() !== "GET" || response.status() !== 200) {
                    return route.fulfill({ response });
                }
                const json = (await response.json()) as T;
                patch(json);
                return route.fulfill({ response, json });
            };
        // The witnesses: each half was patched, or the form would show the profile's own list.
        const patched = { bundle: 0, raw: 0 };
        await context.route(
            bundleRoute(),
            rewrite<ProfileBundle>((bundle) => {
                patchField(bundleLayer(bundle, LAYER));
                patched.bundle += 1;
            })
        );
        await context.route(
            `**${layerConfigPath(LAYER)}**`,
            rewrite<LayerConfig>((cfg) => {
                patchField(cfg);
                patched.raw += 1;
            })
        );
        await context.route(`**${LIST_PATH}`, (route) =>
            offline ? route.abort("internetdisconnected") : route.fulfill({ json: LIST })
        );

        await page.goto("/");
        await expect(page.locator("#geoleaf-map")).toBeVisible({ timeout: 20_000 });
        await page.evaluate(() => (window as Win<Api>).GeoLeaf.Storage.whenReady());

        // The preparation, online — the real one, as the offline window's button runs it.
        const kept = await page.evaluate(
            async ({ path, profile, layer }) => {
                const gl = (window as Win<Api>).GeoLeaf;
                await gl.Storage.CacheManager.cacheProfile(profile, {
                    selection: { layers: [layer], basemaps: [], includeTiles: false },
                });
                // Read the STORE, not `resolveOptions`: resolving online keeps a list by itself — the
                // second writer — and would hide a preparation that kept nothing.
                const key = "offline.optionList:" + new URL(path, document.baseURI).href;
                return (await gl.Storage.DB.getPreference(key, null))?.options ?? null;
            },
            { path: LIST_PATH, profile: REFERENCE_PROFILE, layer: LAYER.id }
        );
        expect(kept, "the preparation kept no list").toEqual(LIST);
        expect(
            Math.min(patched.bundle, patched.raw),
            "the bundle and the raw layer file were not both patched"
        ).toBeGreaterThan(0);

        // Arm the editor ONLINE: service workers are blocked, so its lazy modules (the plugin,
        // then the drawing engine on the first tool) could not load once the network is cut —
        // an application in use has them already.
        await page.evaluate(() => (window as Win<Api>).GeoLeaf.plugins.load("editor"));
        await page.waitForFunction(
            () => typeof (window as EarlyWin<Partial<Api>>).GeoLeaf?.Editor === "object",
            null,
            { timeout: 15_000 }
        );
        const pointBtn = page.locator('button.gl-editor-tool-btn[data-tool="point"]');
        for (let i = 0; i < 3 && !(await pointBtn.isVisible()); i++) {
            await page.evaluate(() => (window as Win<Api>).GeoLeaf.Editor.toggleMenu());
            await page.waitForTimeout(300);
        }
        await pointBtn.click();
        await page.waitForFunction(
            () => {
                const native = (
                    window as EarlyWin<EarlyCoreMapApi>
                ).GeoLeaf?.Core?.getMap?.()?.getNativeMap?.();
                try {
                    return !!native?.getLayer?.("td-point");
                } catch {
                    return false;
                }
            },
            null,
            { timeout: 20_000 }
        );

        await goOffline(context, page);
        offline = true;
        const asked = recordRequests(context, { filter: (url) => url.includes(LIST_PATH) });

        // Open a creation form on the layer — the path specs 39 and 53 take.
        await page.locator(".maplibregl-canvas").click({ position: { x: 250, y: 180 } });
        await expect(page.locator(".gl-form-modal-panel")).toBeVisible({ timeout: 10_000 });
        await page.locator(".gl-form-modal__layer select").selectOption(LAYER.id);

        // The list is offered — the three choices, not the placeholder alone.
        const statut = page.locator(`select#gl-field-${PROPERTY}`);
        await expect(statut).toBeVisible({ timeout: 10_000 });
        await expect
            .poll(
                async () =>
                    statut.evaluate((el: HTMLSelectElement) =>
                        [...el.options].map((o) => o.value).filter(Boolean)
                    ),
                { timeout: 10_000 }
            )
            .toEqual(LIST.map((o) => o.value));

        asked.stop();
        expect(asked.urls, "the list was asked of the network while it was cut").toEqual([]);
    });
});
