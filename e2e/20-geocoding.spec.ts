// E2E geocoding (@geoleaf-plugins/geocoding) on deploy-coverage (port 8769).
//
// End-to-end guard for the core → plugin geocoding extraction: proves that,
// once the plugin's <script> tag is injected into the deploy variants, the
// address-search pill really mounts in a deployed profile and that the
// search → results → selection → recentre + event chain holds in a browser.
//
// Target: deploy-coverage — a copy of deploy-core (the reference profile, which
// enables the geocoding module). Port 8769 is started
// by playwright.config.js's webServer; `npm run build:deploy-coverage` must
// have populated `deploy/deploy-coverage` beforehand (after
// `build:deploy:all`).
//
// Mock mechanism (cf. cfg-c2): a `window.fetch` monkeypatch set in
// addInitScript — it short-circuits the geocoding providers' hosts and
// returns a canned GeoCodeJSON FeatureCollection WITHOUT touching
// the network (deterministic + independent of the `connect-src` CSP). All
// providers (addok/nominatim/photon) parse this format. The canned locality
// must stay INSIDE the profile's bounds (`positionFixed` → MapLibre
// maxBounds) or the recentre is clamped — see CANNED_GEOJSON's comment.
//
// The "disabled ⇒ no pill" gate is handled by the plugin-side registry
// (`_onMapReady` returns early if `!config.enabled`) and covered at the unit
// tier; here the nominal path is validated on a profile that enables
// geocoding.
//
// `serviceWorkers: 'block'`: keeps the PWA SW from mediating (and thus
// escaping) the fetch monkeypatch — same precaution as the plugin specs on
// PWA variants.

import type { Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { registerCoverageCollection } from "./helpers/coverage.js";
import { bootMapUntilIdle } from "./helpers/boot.js";
import type { EarlyCoreMapApi, EarlyWin } from "./helpers/page-api.js";
import { surfaceBench } from "./helpers/reference-profile.js";

/** The one member of the plugin's facade the spec asks. */
interface EarlyGeocodingApi {
    Geocoding?: { isEnabled?: () => boolean };
}

/** The detail of `geoleaf:geocoding:result`, reduced to what the spec reads. */
interface GeocodingResult {
    label?: unknown;
    lat: number;
    lng: number;
}

/** `window` with the events the harness records. */
type HarnessWin = Window & typeof globalThis & { __geocodingEvents?: GeocodingResult[] };

/** The canned answer of the providers. */
interface CannedCollection {
    type: "FeatureCollection";
    features: {
        type: "Feature";
        geometry: { type: "Point"; coordinates: number[] };
        properties: { geocoding: { label: string } };
        bbox: number[];
    }[];
}

test.use({ baseURL: baseURL("coverage"), serviceWorkers: "block" });

// This spec already TARGETED the instrumented variant without ever yielding
// its coverage: the bundle was measured, the data thrown away at page close.
// The wiring below pours it in. ⚠️ It only has value since the istanbul
// `include` covers `src/capabilities/**`: before that, the code exercised
// here was OUTSIDE the denominator, and three more dumps would have moved
// nothing.
registerCoverageCollection(test, "geocoding");

// Built-in providers' hosts (provider.ts) — intercepted whatever the active
// profile's provider, so the spec stays green if the profile switches to
// addok/photon.
const PROVIDER_HOSTS = [
    "nominatim.openstreetmap.org",
    "data.geopf.fr/geocodage",
    "photon.komoot.io",
];

// Canned response in GeoCodeJSON FeatureCollection format (parsed by
// _parseGeoJSON). bbox present ⇒ selection takes the fitBounds path
// (recentring on the city).
//
// ⚠️ The locality MUST fall inside the active profile's bounds. A profile may fix its
// position (`map.positionFixed` + `map.bounds`), which `core-map.module.ts` turns into a
// MapLibre `maxBounds`. A fitBounds outside that box is CLAMPED by MapLibre: the map does not
// move, whatever the geocoder. The place is the one the reference profile's bench gives: the
// middle of its extent — which is what makes the recentre assertion verifiable.
const PLACE = surfaceBench().geocoder;
const [PLACE_LNG = NaN, PLACE_LAT = NaN] = PLACE.point;
const [PLACE_WEST = NaN, PLACE_SOUTH = NaN, PLACE_EAST = NaN, PLACE_NORTH = NaN] = PLACE.bbox;
/** Where a fit on the place's bbox puts the camera. */
const PLACE_CENTRE = {
    lat: (PLACE_SOUTH + PLACE_NORTH) / 2,
    lng: (PLACE_WEST + PLACE_EAST) / 2,
};
const CANNED_GEOJSON: CannedCollection = {
    type: "FeatureCollection",
    features: [
        {
            type: "Feature",
            geometry: { type: "Point", coordinates: PLACE.point },
            properties: { geocoding: { label: PLACE.label } },
            bbox: PLACE.bbox,
        },
    ],
};

/**
 * Sets the geocoding harness BEFORE any page script:
 *  - records `geoleaf:geocoding:result` events in `window.__geocodingEvents`,
 *  - monkeypatches `window.fetch` to return `geojson` on the provider hosts.
 * Arguments passed explicitly (not via closure: addInitScript serialises the
 * function).
 */
async function installGeocodingHarness(
    page: Page,
    geojson: CannedCollection,
    hosts: string[]
): Promise<void> {
    await page.addInitScript(
        ({ geojson, hosts }) => {
            const events: GeocodingResult[] = [];
            (window as HarnessWin).__geocodingEvents = events;
            document.addEventListener("geoleaf:geocoding:result", (e) => {
                events.push((e as CustomEvent<GeocodingResult>).detail);
            });
            const origFetch = window.fetch.bind(window);
            window.fetch = async (input, init) => {
                const url =
                    typeof input === "string"
                        ? input
                        : input instanceof Request
                          ? input.url
                          : input.href;
                if (url && hosts.some((h) => url.includes(h))) {
                    return new Response(JSON.stringify(geojson), {
                        status: 200,
                        headers: { "Content-Type": "application/json" },
                    });
                }
                return origFetch(input, init);
            };
        },
        { geojson, hosts }
    );
}

test.describe("20-geocoding — pill + recherche + événement (deploy-coverage)", () => {
    test("le plugin se charge et le pill se monte (modules.geocoding.enabled)", async ({
        page,
    }) => {
        await installGeocodingHarness(page, CANNED_GEOJSON, PROVIDER_HOSTS);
        await bootMapUntilIdle(page);

        // The plugin bundle is injected and the facade mounted on the namespace.
        const enabled = await page.evaluate(
            () => (window as EarlyWin<EarlyGeocodingApi>).GeoLeaf?.Geocoding?.isEnabled?.() === true
        );
        expect(enabled).toBe(true);

        // Desktop (viewport 1280px > breakpoint 768px): the pill is visible by default.
        const input = page.locator('.gl-geocoding-ctrl input[role="combobox"]');
        await expect(input).toBeVisible({ timeout: 10000 });
    });

    test("recherche → résultats → sélection émet geoleaf:geocoding:result + recentre", async ({
        page,
    }) => {
        await installGeocodingHarness(page, CANNED_GEOJSON, PROVIDER_HOSTS);
        await bootMapUntilIdle(page);

        const input = page.locator('.gl-geocoding-ctrl input[role="combobox"]');
        await expect(input).toBeVisible({ timeout: 10000 });

        // Input ≥ minChars (3) ⇒ debounced search ⇒ mocked provider ⇒ dropdown.
        await input.fill(PLACE.query);
        const items = page.locator(".gl-geocoding-result-item");
        await expect(items.first()).toBeVisible({ timeout: 10000 });
        await expect(items.first()).toContainText(PLACE.query);

        // Select the 1st result.
        await items.first().click();

        // 1) The public event is emitted with the selected locality.
        await page.waitForFunction(
            () => ((window as HarnessWin).__geocodingEvents || []).length > 0,
            null,
            { timeout: 10000 }
        );
        const ev = await page.evaluate(() => (window as HarnessWin).__geocodingEvents?.[0]);
        expect(String(ev?.label)).toContain(PLACE.query);
        expect(ev?.lat).toBeGreaterThan(PLACE_LAT - 0.5);
        expect(ev?.lat).toBeLessThan(PLACE_LAT + 0.5);
        expect(ev?.lng).toBeGreaterThan(PLACE_LNG - 0.5);
        expect(ev?.lng).toBeLessThan(PLACE_LNG + 0.5);

        // 2) The map recentres near the place (fitBounds on the result's bbox).
        //    3rd argument = options: `waitForFunction(fn, arg, options)` —
        //    passing the timeout 2nd makes it a silently ignored `arg`.
        await page.waitForFunction(
            (centre) => {
                const c = (window as EarlyWin<EarlyCoreMapApi>).GeoLeaf?.Core?.getMap?.()
                    ?.getNativeMap?.()
                    ?.getCenter?.();
                return (
                    !!c && Math.abs(c.lat - centre.lat) < 0.6 && Math.abs(c.lng - centre.lng) < 0.6
                );
            },
            PLACE_CENTRE,
            // ⚠️ Measured: this test lasts **14,109 ms** in total on a 24-core
            // machine. A 10 s budget for a single one of its waits had no
            // margin on a runner ~5× slower. The wait bears on the right
            // predicate (the map's native centre after `fitBounds`): nothing
            // to synchronise better, only a budget to recalibrate. Generous
            // costs the passing case nothing.
            { timeout: 30000 }
        );
    });
});
