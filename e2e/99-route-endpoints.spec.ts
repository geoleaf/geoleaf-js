/**
 * The endpoint markers of a route follow their layer — first browser test of the `route` capability.
 *
 * ## The defects
 *
 * 1. **Hidden layer, markers still there.** Switching the decorated layer off in the layer manager
 *    hid the line, but the endpoint sub-layer stayed visible: markers without a line, which misread
 *    the map. The capability listened to no visibility change.
 * 2. **Drawn under everything.** The endpoint sub-layer was inserted at the bottom of GeoLeaf's
 *    layers (rank 1, the decorated layer at 14 to 16): the layer's own grey points covered the
 *    coloured start / end markers.
 * 3. **`gl-` twice.** The sub-layer id was built `gl-route-<id>-endpoints`, and the adapter
 *    prefixes `gl-` again: `gl-gl-route-<id>-endpoints-circle` in the style.
 *
 * The reference profile decorates a line layer; the theme it starts on may not show it, so the
 * spec starts the page on a theme that does by rewriting the served bundle, and counts the
 * rewrites.
 */
import type { Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { bootPage, installSignals } from "./helpers/mount.js";
import type { EngineMap, Win } from "./helpers/page-api.js";
import {
    layerById,
    moduleConfig,
    rewriteBundle,
    themeShowing,
} from "./helpers/reference-profile.js";

test.use({
    baseURL: baseURL("core"),
    serviceWorkers: "block",
    viewport: { width: 1440, height: 900 },
});

/** What this spec calls on the page. */
interface Api {
    Core: { getAdapter(): { getNativeMap(): EngineMap } };
    Layers: { isVisible(id: string): boolean };
}

/** What the engine and the registry say of the decorated layer and of its endpoint markers. */
interface RouteState {
    endpoints: string[];
    endpointsRank: number;
    ownTopRank: number;
    visible: boolean;
    endpointsVisibility: string[];
}

/** The first layer the profile's `route` module decorates. */
const LAYER = (() => {
    const decorated = moduleConfig("route")["layers"];
    const [first] = Object.keys(
        typeof decorated === "object" && decorated !== null ? decorated : {}
    );
    if (!first) throw new Error("le module `route` du profil ne décore aucune couche");
    return layerById(first).id;
})();

function state(page: Page): Promise<RouteState> {
    return page.evaluate((layer) => {
        const m = (window as Win<Api>).GeoLeaf.Core.getAdapter().getNativeMap();
        const ids = m.getStyle().layers.map((l) => l.id);
        const endpoints = ids.filter((id) => id.includes(`route-${layer}-endpoints`));
        // The layer's own SHAPES: its labels, when its style declares some, are drawn in the
        // label band above every layer of the map, the markers included, and are not what a
        // marker must stand over.
        const own = ids.filter(
            (id) => id.startsWith(`gl-${layer}-`) && !id.startsWith(`gl-${layer}-label-`)
        );
        return {
            endpoints,
            endpointsRank: Math.min(...endpoints.map((id) => ids.indexOf(id))),
            ownTopRank: Math.max(...own.map((id) => ids.indexOf(id))),
            visible: (window as Win<Api>).GeoLeaf.Layers.isVisible(layer),
            endpointsVisibility: endpoints.map((id) =>
                String(m.getLayoutProperty(id, "visibility") ?? "visible")
            ),
        };
    }, LAYER);
}

async function toggleInLayerManager(page: Page): Promise<void> {
    // A click on the already-active tab folds the panel: open it only when it is not selected.
    const tab = page.locator("#gl-rp-tab-layers");
    if ((await tab.getAttribute("aria-selected")) !== "true") await tab.click();
    const toggle = page.locator(
        `#gl-rp-pane-layers [data-layer-id='${LAYER}'] .gl-layer-manager__item-toggle`
    );
    await expect(toggle).toBeVisible({ timeout: 10_000 });
    // The button drops a click that follows the previous one within its anti-double-click
    // window: click again until it has flipped, never assume the first click took.
    const want = (await toggle.getAttribute("aria-pressed")) === "true" ? "false" : "true";
    await expect(async () => {
        if ((await toggle.getAttribute("aria-pressed")) !== want) await toggle.click();
        await expect(toggle).toHaveAttribute("aria-pressed", want, { timeout: 500 });
    }).toPass({ timeout: 10_000 });
}

test("les marqueurs de route suivent leur couche, au-dessus d'elle, sans double préfixe", async ({
    page,
    context,
}) => {
    const witness = await rewriteBundle(context, (bundle) => {
        bundle.themes.defaultTheme = themeShowing(LAYER).id;
        const theme = bundle.themes?.themes?.find((t) => t.id === bundle.themes.defaultTheme);
        if (!theme) throw new Error("le bundle n'a plus de thème par défaut");
    });
    await installSignals(page);
    await bootPage(page);
    expect(witness.served, "la retouche du profil n'a pas mordu").toBeGreaterThan(0);
    await expect
        .poll(async () => (await state(page)).endpoints.length, { timeout: 15_000 })
        .toBeGreaterThan(0);

    const shown = await state(page);
    expect(
        shown.endpoints.every((id) => !id.startsWith("gl-gl-")),
        shown.endpoints.join(", ")
    ).toBe(true);
    expect(shown.endpointsRank, "marqueurs sous la couche qu'ils décorent").toBeGreaterThan(
        shown.ownTopRank
    );

    await toggleInLayerManager(page);
    await expect.poll(async () => (await state(page)).visible).toBe(false);
    await expect
        .poll(async () => (await state(page)).endpointsVisibility.every((v) => v === "none"))
        .toBe(true);

    await toggleInLayerManager(page);
    await expect.poll(async () => (await state(page)).visible).toBe(true);
    await expect
        .poll(async () => (await state(page)).endpointsVisibility.every((v) => v === "visible"))
        .toBe(true);
});
