// E2E: 11-connector — @geoleaf-plugins/connector on deploy-core (port 8766).
// The connector is lazy: the profile's `ui.showCredentialButton` loads it, which the spec asks
// for itself (`askForConnector`). The account then joins the settings, in UI-only
// mode at boot WITHOUT configure(). The full auth flow (login modal -> token in IDB
// -> Authorization header injection -> 401 handling) is driven from the test via a
// page-evaluated GeoLeaf.Connector.configure() plus page.route() mocks — exactly as
// 09-editor drives plugins.load(). Validates CDC_plugin-connector.md §1.2-1.4 (auth
// flow), §5 (the account), §6 (login modal), §15 (interceptor), §24 (events).
//
// Network note: a fake HTTPS baseUrl (api.geoleaf-e2e.test) is used so the interceptor
// scope never collides with the app's own asset requests, whichever origin serves the
// deploy-core variant (see e2e/helpers/base-url.ts — port or vhost). Playwright
// page.route() fulfills these at the network layer, below the captured _originalFetch,
// so injected Authorization headers are observable via route.request().headers().

import { test, expect } from "./helpers/test.js";
import type { Locator, Page } from "@playwright/test";
import { baseURL } from "./helpers/base-url.js";
import { openSettings, pressFunction } from "./helpers/shell.js";
import { askForConnector } from "./helpers/reference-profile.js";
import { scanComponent } from "./helpers/axe-config.js";
import { readConnectorToken } from "./helpers/connector.js";
import type { EarlyWin, Win } from "./helpers/page-api.js";

/** The members of the connector the spec calls. */
interface ConnectorApi {
    Connector: {
        configure(options: {
            baseUrl: string;
            auth?: { endpoint: string; ui?: boolean };
            getToken?: () => string;
        }): Promise<unknown>;
    };
}

/** The same namespace before the spec has checked what it exposes. */
interface EarlyConnectorApi {
    Connector?: { configure?: unknown; openLoginModal?: unknown };
}

/** Detail of the event the account's button sends. */
interface ButtonDetail {
    authenticated: boolean;
}

/** Detail of the connector's events that name their backend. */
interface BackendDetail {
    baseUrl: string;
}

/** The flags the spec lays on `window`. */
interface Flags {
    __authed?: string | true | null;
    __cfg?: Promise<unknown>;
    __cfgErr?: string;
    __btnClicked?: ButtonDetail | null;
    __authErr?: BackendDetail | null;
}

/** `window` with the connector and the spec's flags. */
type SpecWindow = Win<ConnectorApi> & Flags;

/** A session as the connector's store keeps it. */
interface TokenRecord {
    token: string;
}

// serviceWorkers:'block' — deploy-core ships a PWA SW that intercepts fetch; without
// blocking it, page.route() does not see the connector's requests (they fail "Failed to
// fetch"). Blocking the SW makes page.route authoritative for the mocked backend.
test.use({ baseURL: baseURL("core"), serviceWorkers: "block" });

// Fake protected origin — distinct from the app origin, on either target.
const BASE = "https://api.geoleaf-e2e.test";
const AUTH = BASE + "/auth";
// Dotted value so the interceptor's "static token" heuristic (no '.') stays quiet.
const TOKEN = "eyJhbGc.payload.signature";

/** The account, among the settings: the connector is loaded on demand, the settings stay open. */
const account = async (page: Page): Promise<Locator> =>
    (await openSettings(page)).locator('[data-gl-function="connector.account"]');

/** Waits for map + connector auto-bootstrap (the account offered among the settings). */
async function bootReady(page: Page): Promise<void> {
    await expect(page.locator("#geoleaf-map")).toBeVisible({ timeout: 15000 });
    await page.waitForFunction(
        () =>
            typeof (window as EarlyWin<EarlyConnectorApi>).GeoLeaf?.Connector?.configure ===
            "function",
        null,
        { timeout: 10000 }
    );
    await expect(await account(page)).toBeVisible({ timeout: 10000 });
    await page.keyboard.press("Escape");
}

/** Mocks the auth endpoint: POST {endpoint} -> { token, expiresIn }. */
async function mockAuth(page: Page): Promise<void> {
    await page.route(AUTH, (route) =>
        route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify({ token: TOKEN, expiresIn: 3600 }),
        })
    );
}

/**
 * Fires configure({ auth: { ui: true } }) WITHOUT awaiting (it blocks on the modal
 * until login), then fills and submits the login modal, and waits for the
 * geoleaf:connector:authenticated event.
 */
async function configureAndLogin(page: Page): Promise<void> {
    await page.evaluate(
        ({ baseUrl, endpoint }) => {
            const w = window as SpecWindow;
            w.__authed = null;
            document.addEventListener("geoleaf:connector:authenticated", (e) => {
                const detail = (e as CustomEvent<Partial<BackendDetail> | undefined>).detail;
                w.__authed = detail?.baseUrl ?? true;
            });
            // Not awaited: with auth.ui:true and no token, configure() awaits the modal.
            w.__cfg = w.GeoLeaf.Connector.configure({
                baseUrl,
                auth: { endpoint, ui: true },
            }).catch((err: unknown) => {
                w.__cfgErr = String(err);
            });
        },
        { baseUrl: BASE, endpoint: AUTH }
    );

    const overlay = page.locator(".gc-overlay");
    await expect(overlay).toBeVisible({ timeout: 5000 });
    await page.fill("#gc-login", "demo-user");
    await page.fill("#gc-password", "demo-pass"); // test fixture, not a real secret
    await overlay.locator('button[type="submit"]').click();
    // ⚠️ TWO SUPERIMPOSED DEFECTS HERE, and fixing one without the other
    // makes things WORSE.
    //
    // 1. The signature is `waitForFunction(fn, arg, options)`. The
    //    `{ timeout: 5000 }` left in 2nd position, hence as the page
    //    function's ARGUMENT: it was silently ignored, and the wait fell
    //    back to `actionTimeout` (10 s).
    // 2. 5 s do not suffice anyway on a 2-4 core runner.
    //
    // Fixing the signature alone would have REDUCED the effective budget
    // from 10 s to 5 s and made the failure MORE frequent. So both are
    // fixed together: right shape, measured budget.
    await page.waitForFunction(() => (window as SpecWindow).__authed !== null, null, {
        timeout: 30000,
    });
}

test.describe("11-connector", () => {
    // Neutralize the machine-specific, git-ignored dev bootstrap (connector.local.js).
    // init.js imports it BEFORE GeoLeaf.boot() and, when present, calls configure() in
    // getToken mode before the profile loads — which sets _currentInstance and thereby
    // suppresses the profile's ui.showCredentialButton auto-bootstrap (documented
    // finding). Stubbing it to an empty module makes these tests validate the connector's
    // intrinsic behavior reproducibly, whether or not the dev file exists on the host.
    //
    // ⚠️ THIS STUB BECAME REDUNDANT ON 2026-08-09, AND IT STAYS.
    // `build-deploy.cjs` no longer writes anything but the inert stub into the
    // deliverable variants — the ones this spec targets —, so
    // `window.GEOLEAF_DEV_CONNECTOR` is already `undefined` at boot. Removing
    // it would make these tests' reproducibility depend on a property of
    // ANOTHER script: the day someone targets `deploy-local` from this file,
    // or restores a copy of the bootstrap, the tests would become sensitive
    // again to whatever lies on the host, without a line saying so. A
    // redundancy that costs two lines and removes a coupling is not a
    // redundancy.
    test.beforeEach(async ({ page }) => {
        // Trailing `*`: Playwright anchors a string glob, so a cache-busting query
        // would silently kill this intercept — and the paragraph above says exactly
        // what that costs. Gated by `scripts/check-e2e-route-glob.cjs`.
        await askForConnector(page);
        await page.route("**/connector.local.js*", (route) =>
            route.fulfill({ status: 200, contentType: "application/javascript", body: "" })
        );
    });

    test("boot: map + account auto-offered in the settings, no critical console error", async ({
        page,
    }) => {
        const errors: string[] = [];
        page.on("pageerror", (err) => errors.push(err.message));
        await page.goto("/");
        await bootReady(page);
        const critical = errors.filter(
            (e) => !e.includes("favicon") && !e.includes("chrome-extension")
        );
        expect(critical).toHaveLength(0);
    });

    test("the account is named in the settings, and opens its styled panel (CDC §5)", async ({
        page,
    }) => {
        await mockAuth(page);
        await page.goto("/");
        await bootReady(page);
        const row = await account(page);
        await expect(row).toHaveText("Connexion");
        // Never under the smallest target a finger may be given.
        expect((await row.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(24);
        await page.keyboard.press("Escape");

        // With an endpoint the session is the connector's: the button opens its own panel.
        await page.evaluate(
            ({ baseUrl, endpoint }) =>
                void (window as SpecWindow).GeoLeaf.Connector.configure({
                    baseUrl,
                    auth: { endpoint },
                }).catch(() => {}),
            { baseUrl: BASE, endpoint: AUTH }
        );
        await pressFunction(page, "connector.account");
        const panel = page.locator(".gc-account");
        await expect(panel).toBeVisible({ timeout: 10000 });
        await expect(panel.locator("#gc-login")).toBeVisible();
        await expect(page.locator(".gc-overlay"), "a panel, not a window").toHaveCount(0);
        // Its stylesheet is a constructable one (document.adoptedStyleSheets), not a <style>
        // element: CSP-safe. Adopted, then applied.
        expect(
            await page.evaluate(() =>
                document.adoptedStyleSheets.some((s) =>
                    Array.from(s.cssRules).some((r) => r.cssText.includes(".gc-account"))
                )
            )
        ).toBe(true);
        expect(await panel.evaluate((el) => getComputedStyle(el).paddingTop)).toBe("12px");
    });

    test("runtime API GeoLeaf.Connector is exposed (CDC §11)", async ({ page }) => {
        await page.goto("/");
        await bootReady(page);
        const api = await page.evaluate(() => {
            const G = (window as EarlyWin<EarlyConnectorApi>).GeoLeaf ?? {};
            return {
                configure: typeof G.Connector?.configure,
                openLoginModal: typeof G.Connector?.openLoginModal,
            };
        });
        expect(api.configure).toBe("function");
        expect(api.openLoginModal).toBe("function");
    });

    // 🛑 THE CLICK ONLY EMITS, AND NO WINDOW OPENS (connector 1.5.1, CN-22). Without an
    // endpoint the window could only say « endpoint missing »; the host listens to the event
    // and opens its own sign-in. This spec asserted the window, i.e. the defect.
    test("UI-only click dispatches its event, and opens no window (CN-22)", async ({ page }) => {
        await page.goto("/");
        await bootReady(page);
        await page.evaluate(() => {
            const w = window as SpecWindow;
            w.__btnClicked = null;
            document.addEventListener("geoleaf:connector:credential-button-clicked", (e) => {
                w.__btnClicked = (e as CustomEvent<ButtonDetail>).detail;
            });
        });
        await pressFunction(page, "connector.account");
        await page.waitForFunction(() => (window as SpecWindow).__btnClicked !== null, null, {
            timeout: 30000,
        });
        const detail = await page.evaluate(() => (window as SpecWindow).__btnClicked);
        expect(detail?.authenticated).toBe(false);
        await expect(page.locator(".gc-overlay")).toHaveCount(0);
    });

    test("full auth flow: login -> geoleaf:connector:authenticated + token persisted in IDB (CDC §1.2/§6/§13)", async ({
        page,
    }) => {
        const errors: string[] = [];
        page.on("pageerror", (err) => errors.push(err.message));
        await mockAuth(page);
        await page.goto("/");
        await bootReady(page);
        await configureAndLogin(page);

        // Modal dismissed after success
        await expect(page.locator(".gc-overlay")).toHaveCount(0);

        // authenticated event carried the right baseUrl
        const authedBaseUrl = await page.evaluate(() => (window as SpecWindow).__authed);
        expect(authedBaseUrl).toBe(BASE);

        // Token persisted in IndexedDB (geoleaf-connector / auth-tokens / keyPath baseUrl)
        const record = await page.evaluate(
            (baseUrl) =>
                new Promise<TokenRecord | null>((resolve) => {
                    const open = indexedDB.open("geoleaf-connector");
                    open.onsuccess = () => {
                        const db = open.result;
                        try {
                            const tx = db.transaction("auth-tokens", "readonly");
                            const get = tx.objectStore("auth-tokens").get(baseUrl);
                            get.onsuccess = () =>
                                resolve((get.result as TokenRecord | undefined) ?? null);
                            get.onerror = () => resolve(null);
                        } catch {
                            resolve(null);
                        }
                    };
                    open.onerror = () => resolve(null);
                }),
            BASE
        );
        expect(record).toBeTruthy();
        expect(record?.token).toBe(TOKEN);

        const critical = errors.filter(
            (e) => !e.includes("favicon") && !e.includes("chrome-extension")
        );
        expect(critical).toHaveLength(0);
    });

    test("injects Authorization: Bearer header on baseUrl fetch (CDC §15)", async ({ page }) => {
        await mockAuth(page);
        let capturedAuth: string | undefined;
        await page.route(BASE + "/data.json", (route) => {
            capturedAuth = route.request().headers()["authorization"];
            void route.fulfill({
                status: 200,
                contentType: "application/json",
                body: '{"ok":true}',
            });
        });
        await page.goto("/");
        await bootReady(page);
        await configureAndLogin(page);

        await page.evaluate((url) => fetch(url).then((r) => r.json()), BASE + "/data.json");
        expect(capturedAuth).toBe("Bearer " + TOKEN);
    });

    test("getToken mode: 401 triggers one retry with a rotated token then succeeds (CDC §15)", async ({
        page,
    }) => {
        const seen: (string | undefined)[] = [];
        await page.route(BASE + "/g.json", (route) => {
            seen.push(route.request().headers()["authorization"]);
            void route.fulfill({
                status: seen.length === 1 ? 401 : 200,
                contentType: "application/json",
                body: "{}",
            });
        });
        await page.goto("/");
        await bootReady(page);
        await page.evaluate(
            async ({ baseUrl }) => {
                let n = 0;
                // getToken rotates the value each call so the retry uses a fresh token.
                await (window as SpecWindow).GeoLeaf.Connector.configure({
                    baseUrl,
                    getToken: () => "tok." + ++n,
                });
            },
            { baseUrl: BASE }
        );

        const status = await page.evaluate((u) => fetch(u).then((r) => r.status), BASE + "/g.json");
        expect(status).toBe(200);
        expect(seen.length).toBe(2);
        expect(seen[0]).not.toBe(seen[1]); // token rotated on retry
    });

    test("token mode: 401 + refused renewal clears token and emits geoleaf:connector:auth-error (CDC §15/§24)", async ({
        page,
    }) => {
        await mockAuth(page);
        await page.route(BASE + "/p.json", (route) => route.fulfill({ status: 401, body: "" }));
        // ⚠️ THE RENEWAL MUST BE REFUSED, EXPLICITLY. This test used to leave `${AUTH}/refresh`
        // unrouted: the renewal then failed on DNS — a network failure — and the clearing it
        // asserted was the defect of a session destroyed by an outage. Only a refusal ends a
        // session now; an unreachable renewal keeps it (`47-connector-refresh-outage.spec.ts`).
        await page.route(AUTH + "/refresh*", (route) => route.fulfill({ status: 401, body: "" }));
        await page.goto("/");
        await bootReady(page);
        await page.evaluate(() => {
            const w = window as SpecWindow;
            w.__authErr = null;
            document.addEventListener("geoleaf:connector:auth-error", (e) => {
                w.__authErr = (e as CustomEvent<BackendDetail>).detail;
            });
        });
        await configureAndLogin(page);

        const status = await page.evaluate((u) => fetch(u).then((r) => r.status), BASE + "/p.json");
        expect(status).toBe(401);
        await page.waitForFunction(() => (window as SpecWindow).__authErr !== null, null, {
            timeout: 30000,
        });
        const detail = await page.evaluate(() => (window as SpecWindow).__authErr);
        expect(detail?.baseUrl).toBe(BASE);
        // The title promised the clearing; nothing checked it.
        expect(await readConnectorToken(page, BASE)).toBeNull();
    });

    test("[a11y] login modal passes WCAG 2.2 AA (CDC §6)", async ({ page }) => {
        await mockAuth(page);
        await page.goto("/");
        await bootReady(page);
        // Open the modal via the configure() auth.ui path (do not log in).
        await page.evaluate(
            ({ baseUrl, endpoint }) => {
                void (window as SpecWindow).GeoLeaf.Connector.configure({
                    baseUrl,
                    auth: { endpoint, ui: true },
                }).catch(() => {});
            },
            { baseUrl: BASE, endpoint: AUTH }
        );
        await expect(page.locator(".gc-overlay")).toBeVisible({ timeout: 5000 });
        const results = await scanComponent(page, ".gc-overlay");
        expect(results.violations).toEqual([]);
    });
});
