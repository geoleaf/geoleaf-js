/**
 * 191 — A LAYER THAT CANNOT SHOW ITS DATA SAYS SO
 *
 * Two silences. A join table answered 503 and the layer kept the default color of its style,
 * which reads as a class: nothing was said, and the map was wrong. A layer read by a module the
 * page does not carry stayed off without a word. The page now names the layer and the reason,
 * and the legend shows a « no data » entry where the values are missing.
 */
import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { serveBasemapTilesLocally } from "./helpers/basemap.js";
import { armAppReadyWitness, waitAppReadyWitness } from "./helpers/boot.js";
import {
    REFERENCE_PROFILE,
    joinOf,
    layerById,
    layerStyleDocument,
    layerWith,
    rewriteBundle,
    themeShowing,
    themes,
    type LayerConfig,
    type ProfileTheme,
} from "./helpers/reference-profile.js";
import { openPane } from "./helpers/shell.js";
import { recordToasts } from "./helpers/toasts.js";

/** A theme that paints a joined layer by classes: the values missing, no class is true. */
function joinedAndClassed(): { layer: LayerConfig; theme: ProfileTheme } {
    for (const theme of themes())
        for (const { id, style, visible } of theme.layers) {
            const layer = layerById(id);
            if (visible === false || !style || !layer.join) continue;
            if (layerStyleDocument(layer, style)["classes"]) return { layer, theme };
        }
    throw new Error("191: aucun thème ne peint par classes une couche jointe");
}

test.use({ serviceWorkers: "block", viewport: { width: 1600, height: 900 } });

test.beforeEach(async ({ context }) => {
    await serveBasemapTilesLocally(context, REFERENCE_PROFILE);
});

test.describe("table de jointure refusée", () => {
    test.use({ baseURL: baseURL("full") });

    test("le message nomme la couche, la légende dit « Sans donnée »", async ({
        page,
        context,
    }) => {
        const { layer, theme } = joinedAndClassed();
        const witness = await rewriteBundle(context, (bundle) => {
            bundle.themes.defaultTheme = theme.id;
        });
        let refused = 0;
        await context.route(`**/${joinOf(layer).table.url}**`, (route) => {
            refused += 1;
            return route.fulfill({ status: 503, body: "" });
        });
        const said = await recordToasts(page);
        await armAppReadyWitness(page);
        await page.goto("/");
        await waitAppReadyWitness(page);
        await expect
            .poll(async () => (await said()).some((text) => text.includes(layer.label ?? "?")))
            .toBe(true);
        expect(witness.served).toBeGreaterThan(0);
        expect(refused, "la table n'a pas été demandée").toBeGreaterThan(0);

        await openPane(page, "legend.panel", "legend");
        await expect(page.locator(".gl-shell__pane .gl-map-legend")).toContainText("Sans donnée");
    });
});

test.describe("greffon absent de la page", () => {
    test.use({ baseURL: baseURL("core") });

    test("la couche est nommée, avec sa raison", async ({ page, context }) => {
        const layer = layerWith(
            { where: (l) => typeof l["plugin"] === "string" && l["plugin"] !== "" },
            "une couche lue par un greffon"
        );
        const theme = themeShowing(layer.id);
        const witness = await rewriteBundle(context, (bundle) => {
            bundle.themes.defaultTheme = theme.id;
            const served = bundle.layerConfigs[layer.id];
            if (served) served["plugin"] = "e2e-absent";
        });
        const said = await recordToasts(page);
        await armAppReadyWitness(page);
        await page.goto("/");
        await waitAppReadyWitness(page);
        await expect
            .poll(async () =>
                (await said()).some(
                    (text) =>
                        text.includes(layer.label ?? "?") &&
                        text.includes("n'a pas le module qui lit") &&
                        !text.includes("e2e-absent")
                )
            )
            .toBe(true);
        expect(witness.served).toBeGreaterThan(0);
    });
});
