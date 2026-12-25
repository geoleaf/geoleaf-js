/**
 * Four keys of the profile contract that no shipped profile declares, read by the delivered
 * bundle in a real engine: `layerTemplates`, a style's `casing`, a rule's `extends`, and a
 * basemap's `terrain.activation`.
 *
 * WHY. The schemas accept them and integrators write them; a former demo profile carried them,
 * and since it left nothing in the browser suite read them any more. A profile is not decorated
 * to feed a test: the bundle the page receives is rewritten, and the spec first checks that the
 * rewrite was served.
 */
import type { Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { bootPage, installSignals } from "./helpers/mount.js";
import type { CoreMapApi, LayersApi, Win } from "./helpers/page-api.js";
import {
    basemaps,
    defaultTheme,
    positionInExtent,
    rewriteBundle,
} from "./helpers/reference-profile.js";

type Api = CoreMapApi & LayersApi;

const INSTANCES = ["e2e_tpl_a", "e2e_tpl_b"] as const;
const BASE = { color: "#7a1f5c", weight: 4 };
const CASING = { color: "#101820", widthPx: 3 };
const WIDE = 9;

const MIDDLE = positionInExtent(0.5, 0.5);

/** Two lines across the middle of the extent: the second one meets the style's rule. */
function lines(id: string): unknown {
    const line = (kind: string, dy: number) => ({
        type: "Feature",
        id: `${id}-${kind}`,
        properties: { kind },
        geometry: {
            type: "LineString",
            coordinates: [
                [MIDDLE.lng - 10, MIDDLE.lat + dy],
                [MIDDLE.lng + 10, MIDDLE.lat + dy],
            ],
        },
    });
    return { type: "FeatureCollection", features: [line("plain", -3), line("wide", 3)] };
}

/** The engine layers of a profile layer, with the paint this spec reads. */
function paintOf(
    page: Page,
    id: string
): Promise<{ id: string; color: unknown; width: unknown }[]> {
    return page.evaluate((layerId) => {
        const map = (window as Win<Api>).GeoLeaf.Core.getMap().getNativeMap();
        return (map.getStyle()?.layers ?? [])
            .filter((l) => l.id.startsWith(`gl-${layerId}-`) && l.type === "line")
            .map((l) => ({
                id: l.id,
                color: map.getPaintProperty(l.id, "line-color"),
                width: map.getPaintProperty(l.id, "line-width"),
            }));
    }, id);
}

test.describe("layerTemplates, style.casing, style.extends", () => {
    test.use({ baseURL: baseURL("core"), serviceWorkers: "block" });

    test("un gabarit donne une couche par instance, bordée, dont une règle hérite du style de base", async ({
        page,
    }) => {
        const asked: string[] = [];
        await page.route(/\/layers\/e2e_tpl_[ab]\/data\/[ab]\.geojson/, async (route) => {
            const url = route.request().url();
            asked.push(url);
            await route.fulfill({ json: lines(url.includes("_a/") ? "a" : "b") });
        });
        const witness = await rewriteBundle(page, (bundle) => {
            const layersFile = bundle["layersFile"] as Record<string, unknown>;
            layersFile["layerTemplates"] = [
                {
                    layerManagerId: "data-pays",
                    template: {
                        geometry: "polyline",
                        zIndex: 60,
                        interactive: true,
                        data: { directory: "data" },
                        styles: {
                            directory: "styles",
                            default: "default.json",
                            available: [{ id: "default", label: "Tracé", file: "default.json" }],
                        },
                    },
                    instances: [
                        { id: INSTANCES[0], label: "Gabarit A", dataFile: "a.geojson" },
                        { id: INSTANCES[1], label: "Gabarit B", dataFile: "b.geojson" },
                    ],
                },
            ];
            const documents = (bundle.layerStyleDocuments ??= {});
            const theme = bundle.themes.themes.find((t) => t.id === defaultTheme().id);
            for (const id of INSTANCES) {
                documents[id] = {
                    default: {
                        id: "default",
                        style: { ...BASE, opacity: 1, casing: { enabled: true, ...CASING } },
                        styleRules: [
                            {
                                when: { field: "kind", operator: "==", value: "wide" },
                                style: { extends: "base", weight: WIDE },
                            },
                        ],
                    },
                };
                theme?.layers.push({ id, visible: true, style: "default" });
            }
        });
        await installSignals(page);
        await bootPage(page);
        expect(witness.served, "the bundle was rewritten").toBeGreaterThan(0);

        for (const id of INSTANCES) {
            // Each instance is a layer of its own, with its own file.
            await expect
                .poll(
                    () =>
                        page.evaluate(
                            (i) => (window as Win<Api>).GeoLeaf.Layers.getFeatureCount(i),
                            id
                        ),
                    { timeout: 20_000 }
                )
                .toBe(2);
            await expect.poll(async () => (await paintOf(page, id)).length).toBeGreaterThan(1);
            const drawn = await paintOf(page, id);
            // The casing is a wider line of its own colour, under the stroke.
            const casing = drawn.find((l) => l.id.endsWith("-casing"));
            expect(casing?.color).toBe(CASING.color);
            // `extends: "base"`: the rule states its width alone, the base's colour is kept.
            const stroke = drawn.find((l) => l.id.endsWith("-line"));
            const color = JSON.stringify(stroke?.color);
            expect(color).toContain(BASE.color);
            expect(color, "the rule does not vary the colour").not.toContain('"kind"');
            const width = JSON.stringify(stroke?.width);
            expect(width).toContain('"kind"');
            expect(width).toContain(`${WIDE}`);
            expect(width).toContain(`${BASE.weight}`);
        }
        expect(new Set(asked.map((u) => new URL(u).pathname)).size).toBe(2);
        await expect(page.getByText("Gabarit A").first()).toBeAttached();
    });
});

test.describe('terrain.activation: "pitch"', () => {
    test.use({
        baseURL: baseURL("core"),
        serviceWorkers: "block",
        viewport: { width: 1440, height: 900 },
        relief: true,
    });

    test("le relief suit l'inclinaison : absent à plat, posé incliné, retiré au retour", async ({
        page,
    }) => {
        const relief = basemaps().find((b) => b.terrain?.["default3D"] === true);
        if (!relief) throw new Error("le profil de référence n'a pas de fond en relief");
        const witness = await rewriteBundle(page, (bundle) => {
            for (const basemap of Object.values(bundle.basemaps.basemaps)) {
                basemap.defaultBasemap = basemap.id === relief.id;
                if (basemap.id !== relief.id || !basemap.terrain) continue;
                basemap.terrain["activation"] = "pitch";
                basemap.terrain["activateFromPitch"] = 20;
                basemap.terrain["deactivateBelowPitch"] = 10;
                // The camera belongs to the user in this mode: the schema refuses both.
                delete basemap.terrain["pitch"];
                delete basemap.terrain["bearing"];
            }
        });
        await installSignals(page);
        await bootPage(page);
        expect(witness.served, "the bundle was rewritten").toBeGreaterThan(0);
        await expect(page.locator("#gl-loader")).toBeHidden({ timeout: 15_000 });

        const tilt = (pitch: number) =>
            page.evaluate((p) => {
                const map = (window as Win<Api>).GeoLeaf.Core.getMap().getNativeMap();
                map.jumpTo({ zoom: 7, pitch: p });
            }, pitch);
        const hasTerrain = () =>
            page.evaluate(
                () => !!(window as Win<Api>).GeoLeaf.Core.getMap().getNativeMap().getTerrain()
            );

        await tilt(0);
        await page.waitForTimeout(500);
        expect(await hasTerrain(), "à plat, aucun relief n'est posé").toBe(false);
        await tilt(45);
        await expect.poll(hasTerrain, { timeout: 10_000 }).toBe(true);
        await tilt(0);
        await expect.poll(hasTerrain, { timeout: 10_000 }).toBe(false);
    });
});
