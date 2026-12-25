/**
 * 80 — `write.auth`, THE WHOLE CHAIN IN A BROWSER
 *
 * A layer declares whether its write endpoint takes the session's token. The declaration
 * crosses a seam: the core's drain writes it on the request (`geoleafWriteAuth`, a member of its
 * `init`), the connector's `fetch` patch reads it. Each half had its tests — the drain against a
 * controlled `fetch`, the patch against an `init` written by hand — and a guard held the two
 * names equal. Nothing sent a capture through both.
 *
 * What is judged here is the request THE SERVER RECEIVES, and what the operator is told while
 * a capture waits:
 *
 * - `none` — the write leaves WITHOUT a token, under the connector's `baseUrl`, a session open;
 * - `bearer` — with no session the write does not leave, the pass counts it in
 *   `heldForSession`, and the sync strip says signing in is what it waits for; at sign-in it
 *   leaves, with the token.
 *
 * 🛑 THE BACKEND IS ROUTED, AND THE REAL PROOF BENCH COULD NOT STAND IN FOR IT. That bench is
 * reached in host-token mode (`getToken`), where the connector registers no session reader:
 * a pass can never hold a capture for want of a session there. The hold exists in `auth.endpoint` mode only,
 * which needs a sign-in endpoint — routed here, like the API it protects.
 *
 * ⚠️ RUN ON THE `core` VARIANT: the strip that speaks is the core's, and `deploy-core` ships no
 * editor. A capture is made by `Storage.applyEdit`, the entry the editor itself goes through.
 */
import type { Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { wipeOnOrigin } from "./helpers/db-seed.js";
import { bootWithoutServiceWorker, seedConnectorToken } from "./helpers/connector.js";
import type { PluginsApi, Win } from "./helpers/page-api.js";
import { layerWith, positionInExtent, titleProperty } from "./helpers/reference-profile.js";

test.use({ baseURL: baseURL("core"), serviceWorkers: "block" });

const ORIGIN = baseURL("core");
/** The proof layer: editable points. Its write target is declared by this spec, at runtime. */
const LAYER = layerWith(
    { geometry: "point", editable: true, titled: true },
    "une couche de points modifiable et titrée"
);
/** The one property a capture carries: the layer's title. */
const TITLE = titleProperty(LAYER);
/** Where a capture is placed: the middle of the profile's extent. */
const AT = positionInExtent(0.5, 0.5);
const BASE = "https://backend.test";
const AUTH = `${BASE}/auth`;
const WRITE = `${BASE}/rows/${LAYER.id}`;
// Dotted values, so the connector's "static token" heuristic stays quiet.
const STORED = "eyJzdG9yZWQ.payload.sig";
const SIGNED_IN = "eyJzaWduZWQ.payload.sig";
const HOUR = 3600 * 1000;

/** What the routed backend received, in arrival order. */
interface Backend {
    writes: (string | null)[];
    probes: (string | null)[];
    signIns: number;
}

/** What a pass of the drain reports, reduced to what this spec reads. */
interface DrainReport {
    attempted: number;
    pushed: number;
    heldForSession?: number;
}

/** What this spec calls on the page. */
interface Api extends PluginsApi {
    Config: {
        getActiveProfile(): { layers?: { id: string; write?: Record<string, unknown> }[] } | null;
    };
    Storage: {
        applyEdit(edit: {
            layerId: string;
            kind: "create";
            feature: {
                type: "Feature";
                geometry: { type: "Point"; coordinates: [number, number] };
                properties: Record<string, unknown>;
            };
        }): Promise<unknown>;
        pushOutbox(): Promise<DrainReport>;
    };
    Connector: {
        configure(options: {
            baseUrl: string;
            auth: { endpoint: string; ui: boolean };
        }): Promise<unknown>;
    };
}

/** The flag this spec lays on `window`. */
type FlagWindow = Win<Api> & { __authed?: boolean };

/**
 * Routes the protected origin: the write endpoint, a plain data URL used as a witness, and the
 * sign-in endpoint.
 */
async function routeBackend(page: Page): Promise<Backend> {
    const backend: Backend = { writes: [], probes: [], signIns: 0 };
    await page.route(`${BASE}/**`, async (route) => {
        const request = route.request();
        const url = request.url();
        const authorization = (await request.allHeaders())["authorization"] ?? null;
        if (url.startsWith(AUTH)) {
            backend.signIns += 1;
            return route.fulfill({
                status: 200,
                contentType: "application/json",
                body: JSON.stringify({ token: SIGNED_IN, expiresIn: 3600 }),
            });
        }
        if (url.startsWith(WRITE)) {
            backend.writes.push(authorization);
            return route.fulfill({
                status: 201,
                contentType: "application/json",
                body: `[{"id":${backend.writes.length}}]`,
            });
        }
        backend.probes.push(authorization);
        return route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
    });
    return backend;
}

/** Declares the layer's write target on the active profile — the deliverable ships none. */
async function declareWrite(page: Page, auth: "none" | "bearer"): Promise<void> {
    const posed = await page.evaluate(
        ({ layer, endpoint, auth, title }) => {
            const gl = (window as Win<Api>).GeoLeaf;
            const cfg = gl.Config.getActiveProfile()?.layers?.find((l) => l.id === layer);
            if (!cfg) return false;
            cfg.write = {
                enabled: true,
                endpoint,
                dialect: "collection",
                auth,
                geometryProperty: "geom",
                properties: [title],
            };
            return true;
        },
        { layer: LAYER.id, endpoint: WRITE, auth, title: TITLE }
    );
    expect(posed, `layer ${LAYER.id} is in the active profile`).toBe(true);
}

/**
 * Queues one capture, as the editor does.
 *
 * @param name - The capture's title.
 */
async function capture(page: Page, name: string): Promise<void> {
    await page.evaluate(
        async ({ layer, title, name, at }) => {
            await (window as Win<Api>).GeoLeaf.Storage.applyEdit({
                layerId: layer,
                kind: "create",
                feature: {
                    type: "Feature",
                    geometry: { type: "Point", coordinates: [at.lng, at.lat] },
                    properties: { [title]: name },
                },
            });
        },
        { layer: LAYER.id, title: TITLE, name, at: AT }
    );
}

/** Runs one pass and hands back what it reports. */
function drain(page: Page): Promise<{ attempted: number; pushed: number; heldForSession: number }> {
    return page.evaluate(async () => {
        const report = await (window as Win<Api>).GeoLeaf.Storage.pushOutbox();
        return {
            attempted: report.attempted,
            pushed: report.pushed,
            heldForSession: report.heldForSession ?? 0,
        };
    });
}

test.describe("80 — write.auth, du drain du core à la requête reçue", () => {
    let backend: Backend;

    test.beforeEach(async ({ page }) => {
        // The machine's own dev bootstrap would configure the connector before the spec does.
        await page.route("**/connector.local.js*", (route) =>
            route.fulfill({ status: 200, contentType: "text/javascript", body: "" })
        );
        backend = await routeBackend(page);
        await wipeOnOrigin(page, ORIGIN);
        await bootWithoutServiceWorker(page);
        await page.waitForSelector(".gl-sync-banner", { state: "attached", timeout: 15000 });
        await page.evaluate(() => (window as Win<Api>).GeoLeaf.plugins.load("connector"));
    });

    test("🛑 `none` : la saisie part SANS jeton sous le `baseUrl`, session ouverte", async ({
        page,
    }) => {
        await seedConnectorToken(page, {
            baseUrl: BASE,
            token: STORED,
            expiresAt: Date.now() + HOUR,
        });
        await page.evaluate(
            ({ baseUrl, endpoint }) =>
                (window as Win<Api>).GeoLeaf.Connector.configure({
                    baseUrl,
                    auth: { endpoint, ui: false },
                }),
            { baseUrl: BASE, endpoint: AUTH }
        );

        // 🛑 THE WITNESS, WITHOUT WHICH "NO TOKEN" PROVES NOTHING: an ordinary request under
        // the same `baseUrl` DOES carry the session's token. A patch that was never installed
        // would send the write without one too.
        await page.evaluate((url) => fetch(url), `${BASE}/data/witness.json`);
        expect(backend.probes).toEqual([`Bearer ${STORED}`]);

        await declareWrite(page, "none");
        await capture(page, "sans-jeton");
        await drain(page);
        await expect.poll(() => backend.writes.length, { timeout: 12000 }).toBe(1);
        expect(backend.writes[0], "a `none` layer's write carries no token").toBeNull();

        // Same page, same session, same endpoint: the DECLARATION alone changes, and the
        // token is back. What the first write lacked, it lacked because the layer said so.
        await declareWrite(page, "bearer");
        await capture(page, "avec-jeton");
        await drain(page);
        await expect.poll(() => backend.writes.length, { timeout: 12000 }).toBe(2);
        expect(backend.writes[1]).toBe(`Bearer ${STORED}`);
    });

    test("🛑 `bearer` sans session : la saisie attend, le bandeau dit pourquoi, et elle part à la connexion", async ({
        page,
    }) => {
        // Not awaited: with no stored session, `configure()` waits on the sign-in window.
        await page.evaluate(
            ({ baseUrl, endpoint }) => {
                const w = window as FlagWindow;
                w.__authed = false;
                document.addEventListener("geoleaf:connector:authenticated", () => {
                    w.__authed = true;
                });
                void w.GeoLeaf.Connector.configure({
                    baseUrl,
                    auth: { endpoint, ui: true },
                }).catch(() => {});
            },
            { baseUrl: BASE, endpoint: AUTH }
        );
        const overlay = page.locator(".gc-overlay");
        await expect(overlay).toBeVisible({ timeout: 10000 });

        await declareWrite(page, "bearer");
        await capture(page, "en-attente");
        const held = await drain(page);

        expect(held.heldForSession).toBe(1);
        // Held BEFORE the request: nothing attempted, nothing received.
        expect(held.attempted).toBe(0);
        expect(backend.writes).toEqual([]);

        // The capture is still owed, and the strip says what it waits for.
        const mention = page.locator(".gl-sync-banner__session");
        await expect(mention).toBeVisible({ timeout: 8000 });
        await expect(mention).not.toBeEmpty();
        await expect(page.locator(".gl-sync-banner__pending")).toContainText("1");

        // Signing in is enough: nobody presses "send".
        await page.fill("#gc-login", "demo-user");
        await page.fill("#gc-password", "demo-pass"); // test fixture, not a real secret
        await overlay.locator('button[type="submit"]').click();
        await page.waitForFunction(() => (window as FlagWindow).__authed === true, null, {
            timeout: 30000,
        });

        await expect.poll(() => backend.writes.length, { timeout: 15000 }).toBe(1);
        expect(backend.writes[0]).toBe(`Bearer ${SIGNED_IN}`);
        await expect(mention).toBeHidden({ timeout: 8000 });
        await expect(page.locator(".gl-sync-banner")).toBeHidden();
    });
});
