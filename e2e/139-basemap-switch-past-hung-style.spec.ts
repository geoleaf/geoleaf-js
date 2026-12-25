// A vector basemap whose style document never answers does not leave the basemap switch hanging —
// measured on the delivered bundle, in the real MapLibre.
//
// 🛑 THE DEFECT. A switch to a vector basemap replaces the style by URL, and the engine sets no
// deadline on that download. GeoLeaf set the active key at once, so that `getActiveKey()` is
// consistent during the wait: when the document never came, the map kept showing the previous
// basemap while the key named the new one, no `geoleaf:basemap:change` was ever emitted, and
// asking for the same basemap again was a no-op — it was "already active". Seen on the IGN plan
// style, whose document did not answer once in five switches under Chromium and twice in ten
// under WebKit: the user stayed on the old basemap with no way to retry but to pick a third one.
//
// The first request for the fixture's style is HELD for the whole test, never answered; the next
// one is answered. The switch must give up past its deadline, put the previous basemap back as
// the active one, and let the same basemap be asked again.

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { armAppReadyWitness, waitAppReadyWitness } from "./helpers/boot.js";
import { serveBasemapTilesLocally } from "./helpers/basemap.js";
import type { CoreMapApi, Win } from "./helpers/page-api.js";
import { REFERENCE_PROFILE } from "./helpers/reference-profile.js";

test.use({ baseURL: baseURL("core"), serviceWorkers: "block" });

/** What this spec calls on the page. */
interface Api extends CoreMapApi {
    Baselayers: {
        getActiveKey(): string | null;
        registerBaseLayer(
            key: string,
            basemap: { type: string; label: string; style: string }
        ): void;
        setBaseLayer(key: string): void;
    };
}

/** `window` with the basemap changes the spec records. */
type ProbeWin = Win<Api> & { __e2eChanges: string[] };

const KEY = "e2e-hung-style";
const STYLE_PATH = "/__e2e__/hung-style.json";
const STYLE_NAME = "e2e-hung-style";
const WAIT_MS = 30_000;

test.describe("139 — a style document that never answers", () => {
    test("la bascule revient au fond précédent, et le même fond se redemande", async ({
        page,
        context,
    }) => {
        test.setTimeout(120_000);
        let asked = 0;
        await serveBasemapTilesLocally(context, REFERENCE_PROFILE);
        await context.route(`**${STYLE_PATH}*`, (route) => {
            asked += 1;
            // The first download is held for good; the retry is answered.
            if (asked === 1) return new Promise<void>(() => {});
            return route.fulfill({
                json: {
                    version: 8,
                    name: STYLE_NAME,
                    sources: {},
                    layers: [
                        {
                            id: "e2e-hung-style-background",
                            type: "background",
                            paint: { "background-color": "#efe" },
                        },
                    ],
                },
            });
        });
        await armAppReadyWitness(page);
        await page.goto("/");
        await waitAppReadyWitness(page);
        await page.waitForFunction(
            () => !!(window as Win<Api>).GeoLeaf.Baselayers.getActiveKey(),
            null,
            { timeout: WAIT_MS }
        );

        const bootKey = await page.evaluate(
            ({ key, path }) => {
                const w = window as ProbeWin;
                const G = w.GeoLeaf;
                const boot = G.Baselayers.getActiveKey();
                w.__e2eChanges = [];
                document.addEventListener("geoleaf:basemap:change", (e) =>
                    w.__e2eChanges.push((e as CustomEvent<{ key: string }>).detail.key)
                );
                G.Baselayers.registerBaseLayer(key, {
                    type: "maplibre",
                    label: "Style sans réponse",
                    style: location.origin + path,
                });
                G.Baselayers.setBaseLayer(key);
                return boot;
            },
            { key: KEY, path: STYLE_PATH }
        );
        expect(bootKey, "le fond du démarrage").not.toBe(KEY);
        await expect.poll(() => asked, { timeout: WAIT_MS }).toBe(1);

        // Past the deadline: the previous basemap is the active one again, the switch announced
        // nothing, and the map still holds the previous style.
        await expect
            .poll(
                () => page.evaluate(() => (window as Win<Api>).GeoLeaf.Baselayers.getActiveKey()),
                {
                    message: "la bascule attend encore un document de style qui ne viendra pas",
                    timeout: 40_000,
                }
            )
            .toBe(bootKey);
        const held = await page.evaluate(() => ({
            changes: (window as ProbeWin).__e2eChanges,
            name: (window as Win<Api>).GeoLeaf.Core.getMap().getNativeMap().getStyle()?.name,
        }));
        expect(held.changes, "aucune bascule annoncée").toEqual([]);
        expect(held.name, "le style du fond précédent est resté").not.toBe(STYLE_NAME);

        // Asked again, the same basemap lands.
        await page.evaluate((key) => {
            (window as Win<Api>).GeoLeaf.Baselayers.setBaseLayer(key);
        }, KEY);
        await expect
            .poll(() => page.evaluate(() => (window as ProbeWin).__e2eChanges), {
                message: "le fond redemandé n'a pas été appliqué",
                timeout: WAIT_MS,
            })
            .toEqual([KEY]);
        expect(asked, "un second téléchargement du style").toBe(2);
        expect(
            await page.evaluate(
                () => (window as Win<Api>).GeoLeaf.Core.getMap().getNativeMap().getStyle()?.name
            )
        ).toBe(STYLE_NAME);
    });
});
