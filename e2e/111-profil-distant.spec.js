// @ts-check
// E2E — a profile served by ANOTHER server than the application.
//
// The application's own `profiles/geoleaf.config.json` names an absolute `profilesBasePath`;
// the profile folder lives on a second origin, untouched — its layers keep their relative
// paths. What this spec measures, against the real bundle in a real Chromium:
//
//   ① The profile boots from the second origin: its configuration, its layers and
//      their data come from there, and NOTHING of the profile is asked of the application's
//      origin. The base is written WITH its trailing slash, as an integrator copies it: no
//      requested URL may carry a doubled `//` — an object store keys it apart and answers 404.
//   ② A layer whose `data.file` is an absolute URL of a THIRD origin (an open-data link) loads
//      from that origin, instead of being glued under the profile folder.
//   ③ When the second origin refuses `profile.json`, the failure is SAID: `geoleaf:profile:failed`
//      names it as fatal, with its REMOTE address and status. A silent spinner would be the defect.
//   ④ When the second origin gives NO answer at all, the failure is said the same way, and
//      WITHOUT a status. That is what a CORS refusal looks like to the code: the browser blocks
//      the response, and `fetch` rejects with nothing to read — as it does on a network failure.
//
// ⚠️ CORS itself is NOT measured here, and cannot be: a response fulfilled by `route.fulfill` is
// not subjected to the browser's CORS check — measured on 03/12/2026, the profile booted from a
// fulfilled response carrying no `Access-Control-Allow-Origin`. A first version of ③ claimed to
// test "without CORS"; it was green only because the `//` of the unfixed base answered 404.
// ④ reproduces what the CODE receives from a CORS refusal (`route.abort`: a rejected `fetch`);
// the refusal itself was seen against a real second vhost served without the header. The headers
// are still served here, so the routes look like the server a deployment needs.
//
// The second origin is not a server: `context.route` answers it from the deployed folder on
// disk, and its path matching is STRICT — a `//` is not normalised away, exactly as an object
// store would not. `context.route`, not `page.route`: the GeoJSON worker fetches too.
// `serviceWorkers: 'block'` — deploy-core ships a PWA worker, which would escape the routes.

import { test, expect } from "./helpers/test.js";
import { readFile } from "node:fs/promises";
import { baseURL } from "./helpers/base-url.js";

test.use({ baseURL: baseURL("core"), serviceWorkers: "block" });

const PROFILES_DIR = new URL("../deploy/deploy-core/profiles/", import.meta.url);
const REMOTE_ORIGIN = "https://profils-distants.test";
const REMOTE_BASE = `${REMOTE_ORIGIN}/geoleaf/`;
const OPEN_DATA_URL = "https://open-data.test/villes.geojson";
const PROFILE = "tourism";
const LAYER_FROM_PROFILE = "provinces";
const LAYER_FROM_OPEN_DATA = "villes_principales";

const CONTENT_TYPES = {
    json: "application/json",
    geojson: "application/geo+json",
    svg: "image/svg+xml",
    png: "image/png",
    pbf: "application/x-protobuf",
};

/** @param {string} path */
function contentTypeOf(path) {
    const ext = path.split(".").pop() ?? "";
    return (
        CONTENT_TYPES[/** @type {keyof typeof CONTENT_TYPES} */ (ext)] ?? "application/octet-stream"
    );
}

/**
 * Records the boot signals from the very first script of the page.
 *
 * @param {import("@playwright/test").Page} page
 */
async function recordSignals(page) {
    await page.addInitScript(() => {
        const slot = /** @type {any} */ (window);
        slot.__glSignals = [];
        for (const name of ["geoleaf:boot:failed", "geoleaf:profile:failed", "geoleaf:app:ready"]) {
            document.addEventListener(name, (event) => {
                slot.__glSignals.push({ name, detail: /** @type {CustomEvent} */ (event).detail });
            });
        }
    });
}

/**
 * Serves the application's root configuration with an absolute base, and the second origin
 * from the deployed profile folder.
 *
 * @param {import("@playwright/test").BrowserContext} context
 * @param {{ profileAnswer: "served" | "404" | "none" }} options - What the second origin
 *   answers for `profile.json`: the file, a refusal, or nothing (the request is aborted).
 */
async function serveRemoteProfile(context, { profileAnswer }) {
    const corsHeaders = { "Access-Control-Allow-Origin": "*" };

    await context.route("**/profiles/geoleaf.config.json*", async (route) => {
        const config = JSON.parse(
            await readFile(new URL("geoleaf.config.json", PROFILES_DIR), "utf8")
        );
        config.data = { ...config.data, activeProfile: PROFILE, profilesBasePath: REMOTE_BASE };
        await route.fulfill({ json: config });
    });

    await context.route(`${REMOTE_ORIGIN}/**`, async (route) => {
        const { pathname } = new URL(route.request().url());
        // STRICT, like an object store: the prefix must be exact and the rest must not start
        // with a slash — `/geoleaf//tourism/…` is another key, and it does not exist.
        const rest = pathname.startsWith("/geoleaf/") ? pathname.slice("/geoleaf/".length) : null;
        const isProfileJson = rest === `${PROFILE}/profile.json`;
        if (isProfileJson && profileAnswer === "none") {
            await route.abort("failed");
            return;
        }
        const refused = isProfileJson && profileAnswer === "404";
        if (rest === null || rest.startsWith("/") || rest.includes("..") || refused) {
            await route.fulfill({ status: 404, headers: corsHeaders, body: "not found" });
            return;
        }
        let body;
        try {
            body = await readFile(new URL(rest, PROFILES_DIR));
        } catch {
            await route.fulfill({ status: 404, headers: corsHeaders, body: "not found" });
            return;
        }
        if (rest === `${PROFILE}/profile-bundle.json`) {
            const bundle = JSON.parse(body.toString("utf8"));
            const layer = bundle.layerConfigs[LAYER_FROM_OPEN_DATA];
            layer.data = { ...layer.data, file: OPEN_DATA_URL };
            body = Buffer.from(JSON.stringify(bundle));
        }
        await route.fulfill({
            status: 200,
            headers: { "Content-Type": contentTypeOf(rest), ...corsHeaders },
            body,
        });
    });

    await context.route("https://open-data.test/**", async (route) => {
        const body = await readFile(
            new URL(
                `${PROFILE}/layers/${LAYER_FROM_OPEN_DATA}/data/${LAYER_FROM_OPEN_DATA}.geojson`,
                PROFILES_DIR
            )
        );
        await route.fulfill({
            status: 200,
            headers: { "Content-Type": "application/geo+json", "Access-Control-Allow-Origin": "*" },
            body,
        });
    });
}

/**
 * @param {import("@playwright/test").Page} page
 * @param {string} layerId
 */
async function waitFeatures(page, layerId) {
    await page.waitForFunction(
        (id) => {
            try {
                const gl = /** @type {any} */ (window).GeoLeaf;
                return (gl?.Layers?.getFeatureCount?.(id) ?? 0) > 0;
            } catch {
                return false;
            }
        },
        layerId,
        { timeout: 30000 }
    );
}

/**
 * Boots with the second origin answering `profile.json` as asked, and returns the one failure
 * `geoleaf:profile:failed` reports — after checking that it is fatal and names this profile.
 *
 * @param {import("@playwright/test").Page} page
 * @param {import("@playwright/test").BrowserContext} context
 * @param {"404" | "none"} profileAnswer
 * @returns {Promise<any>}
 */
async function profileFailureOf(page, context, profileAnswer) {
    await recordSignals(page);
    await serveRemoteProfile(context, { profileAnswer });
    await page.goto("/");
    await page.waitForFunction(
        () =>
            /** @type {any} */ (window).__glSignals?.some(
                (/** @type {{ name: string }} */ s) => s.name === "geoleaf:profile:failed"
            ),
        null,
        { timeout: 30000 }
    );
    const recorded = await page.evaluate(() => /** @type {any} */ (window).__glSignals);
    const detail = recorded.find(
        (/** @type {any} */ s) => s.name === "geoleaf:profile:failed"
    )?.detail;
    expect(detail).toMatchObject({ profileId: PROFILE, fatal: true });
    expect(detail.failures).toHaveLength(1);
    return detail.failures[0];
}

test.describe("profil servi par un autre serveur que l'application", () => {
    test("① ② le profil et ses données viennent du serveur distant, sans `//`", async ({
        page,
        context,
    }) => {
        await serveRemoteProfile(context, { profileAnswer: "served" });
        const requested = [];
        page.on("request", (r) => requested.push(r.url()));
        context.on("request", (r) => requested.push(r.url()));

        await page.goto("/");
        await waitFeatures(page, LAYER_FROM_PROFILE);
        await waitFeatures(page, LAYER_FROM_OPEN_DATA);

        const appOrigin = new URL(page.url()).origin;
        const unique = [...new Set(requested)];
        const fromApp = unique.filter(
            (u) => u.startsWith(appOrigin) && new URL(u).pathname.includes(`/profiles/${PROFILE}/`)
        );
        const remote = unique.filter((u) => u.startsWith(REMOTE_ORIGIN));
        const doubled = unique.filter((u) => /^[a-z]+:\/\/.*\/\//.test(u.split("?")[0]));

        expect(fromApp, "aucune ressource du profil demandée à l'origine de l'application").toEqual(
            []
        );
        expect(remote.some((u) => u.includes(`/geoleaf/${PROFILE}/profile.json`))).toBe(true);
        expect(doubled, "aucune URL demandée ne porte un `//` après le schéma").toEqual([]);
        expect(unique).toContain(OPEN_DATA_URL);
    });

    test("③ profile.json refusé par le serveur distant : l'échec est rapporté, fatal, à son adresse", async ({
        page,
        context,
    }) => {
        const failure = await profileFailureOf(page, context, "404");
        expect(failure).toMatchObject({ resource: "profile.json", required: true, status: 404 });
        expect(failure.url).toContain(`${REMOTE_ORIGIN}/geoleaf/${PROFILE}/profile.json`);
    });

    test("④ le serveur distant ne répond rien (refus CORS, réseau) : l'échec est rapporté, fatal, sans statut", async ({
        page,
        context,
    }) => {
        const failure = await profileFailureOf(page, context, "none");
        expect(failure).toMatchObject({ resource: "profile.json", required: true });
        expect(failure.url).toContain(`${REMOTE_ORIGIN}/geoleaf/${PROFILE}/profile.json`);
        // Absent, never `undefined`: a host reads « no answer » in the absence (event contract).
        expect("status" in failure).toBe(false);
    });
});
