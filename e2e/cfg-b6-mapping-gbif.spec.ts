// cfg-b6 — E2E: runtime mapping pipeline on the DEPLOYED bundle.
//
// The boot source of the mapped layer is a LOCAL profile file, shaped like the response of a
// records API (`{ results: [...] }`); nothing is mocked. The test therefore verifies the SHIPPED
// artifact: the values asserted below are those of the mapped layer's own data file and of the
// profile's mapping file, read through `helpers/reference-profile.ts` — and that coupling is
// intended (same posture as `16-flatgeobuf`).
//
// DISCRIMINATING test of the wiring: the data is `{ results: [...] }` (an
// object, not an array). WITHOUT the mapping pipeline,
// `DataConverter.autoConvert` cannot convert it → 0 features. WITH the
// pipeline (`data.mapping` + `data.itemsPath` →
// normalizePoiWithMapping → autoConvert), it becomes a FeatureCollection of
// Points. So we assert that a source carries the mapped feature
// (title from the title column, coords from the latitude / longitude columns).
//
// The `cfg-` prefix marks the config-contract spec family.

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import type { EarlyCoreMapApi, EarlyWin } from "./helpers/page-api.js";
import { layerWith, mappedRows, rewriteBundle, themeShowing } from "./helpers/reference-profile.js";

test.use({ baseURL: baseURL("core"), serviceWorkers: "block" });

/** The layer whose rows go through a mapping, and what its first row must become. */
const LAYER = layerWith({ geometry: "point", mapped: true }, "une couche de points à mapping");
const { rows: ROWS, columns: COLUMNS } = mappedRows(LAYER);
/** The first `attributes.<name>` path of the mapping that reads another column than the title. */
const ATTRIBUTE_PATH =
    Object.keys(COLUMNS).find(
        (path) => path.startsWith("attributes.") && COLUMNS[path] !== COLUMNS["title"]
    ) ?? "";
const ATTRIBUTE = ATTRIBUTE_PATH.replace(/^attributes\./, "");
const [FIRST] = ROWS;
if (!FIRST || !ATTRIBUTE) throw new Error("le mapping du profil ne porte ni ligne ni attribut");
/** Reads the column a normalised path is mapped from, in the first row. */
const cell = (path: string): unknown => FIRST[COLUMNS[path] ?? ""];

/** A feature as the mapping pipeline leaves it in the engine's source. */
interface MappedFeature {
    properties?: Record<string, unknown> | null;
    geometry?: { coordinates?: unknown } | null;
}

/** What the page reports of the mapped feature. */
interface Mapped {
    sourceId: string;
    count: number;
    id: unknown;
    coords: unknown;
    attribute: unknown;
}

test.describe("cfg-b6 — pipeline mapping runtime (bundle déployé)", () => {
    test("data.mapping + itemsPath → Points mappés sur la carte", async ({ page }) => {
        // The mapped layer is on the map at boot: the page starts on a theme that shows it.
        // `page.route` is enough here — only *Service* Workers escape it, hence the
        // serviceWorkers:'block' (deploy-core ships a PWA service worker).
        const witness = await rewriteBundle(page, (bundle) => {
            bundle.themes.defaultTheme = themeShowing(LAYER.id).id;
        });
        await page.goto("/");
        await expect(page.locator("#geoleaf-map")).toBeVisible({ timeout: 20000 });

        // Wait until a native source carries the MAPPED feature — proof that the raw
        // `{results}` went through normalizePoiWithMapping → autoConvert in the
        // deployed bundle (numeric id coerced to string, coords from the two columns).
        //
        // ⚠️ The signature is `waitForFunction(fn, arg, options)`. The 25 s
        // below used to be passed as 2nd argument: Playwright serialised them
        // as `arg` (ignored by the predicate) and the wait fell back to the
        // DEFAULT timeout — i.e. `actionTimeout`, worth 10 s at that date
        // (30 s since 2026-08-01; the current value lives in
        // `playwright.config.js`, not here).
        //
        // This test then timed out at 25 s for an ENTIRELY OTHER reason, and
        // it was a real production defect: the layer went through the GeoJSON
        // Web Worker, whose `_normalizeFeatures` keeps only `.features` / a
        // root array. The `{ results: [...] }` envelope was thus DESTROYED
        // before reaching the main thread, `applyDataMapping` found nothing at
        // `itemsPath="results"` any more, and the layer rendered 0 features —
        // the mapping pipeline was dead in the browser. Fixed in
        // `loader/single-layer.ts` (`data.mapping` ⇒ main-thread fetch). Since
        // then, the predicate passes in ~1.2 s: the 25 s are a CEILING (cold
        // SwiftShader software-WebGL boot), not an expected delay.
        const mapped = await page.waitForFunction(
            ({ title, attribute }): Mapped | null => {
                const m = (window as EarlyWin<EarlyCoreMapApi>).GeoLeaf;
                const native = m?.Core?.getMap?.()?.getNativeMap?.();
                if (!native || typeof native.getStyle !== "function") return null;
                const sources = native.getStyle()?.sources || {};
                for (const id of Object.keys(sources)) {
                    const spec = sources[id];
                    const inline: unknown = spec && "data" in spec ? spec.data : null;
                    let data = inline as { features?: MappedFeature[] } | null;
                    if (!data || !Array.isArray(data.features)) {
                        try {
                            const ser: { data?: unknown } | undefined = native
                                .getSource(id)
                                ?.serialize?.();
                            data = (ser?.data ?? null) as { features?: MappedFeature[] } | null;
                        } catch {
                            data = null;
                        }
                    }
                    const feats = data && data.features;
                    if (Array.isArray(feats)) {
                        const found = feats.find((f) => f?.properties?.["title"] === title);
                        if (found) {
                            return {
                                sourceId: id,
                                count: feats.length,
                                id: found.properties?.["id"],
                                coords: found.geometry?.coordinates,
                                attribute: found.properties?.[attribute],
                            };
                        }
                    }
                }
                return null;
            },
            { title: String(cell("title")), attribute: ATTRIBUTE },
            { timeout: 25000 }
        );

        const result = await mapped.jsonValue();
        if (!result) throw new Error("aucune source ne porte l'entité mappée");
        expect(witness.served, "la retouche du profil n'a pas mordu").toBeGreaterThan(0);
        expect(result.sourceId).toContain(LAYER.id);
        expect(result.count).toBe(ROWS.length);
        expect(typeof cell("id"), "la clé de la table est numérique").toBe("number");
        expect(result.id).toBe(String(cell("id"))); // numeric key coerced to string
        expect(result.coords).toEqual([cell("location.lng"), cell("location.lat")]); // [lng, lat]
        expect(result.attribute).toBe(cell(ATTRIBUTE_PATH));
    });
});
