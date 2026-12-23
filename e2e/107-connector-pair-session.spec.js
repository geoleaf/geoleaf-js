// @ts-check
/**
 * 107 — THE "PAIR" CONTRACT, ON THE SHIPPED BUNDLE: A REFRESH TOKEN IS PRESENTED ONCE
 *
 * A server of this contract may revoke the whole family of a refresh token presented twice: the
 * user is then signed out on every device. The fake server below ROTATES, counts every replay,
 * and consumes a token the moment it receives it — whatever becomes of its answer. Nothing of
 * this contract had ever run in a browser.
 *
 * ## The defects this spec was written against, each seen red on connector 1.5.1
 *
 * 1. A renewal route under `baseUrl` went through the plugin's own `fetch` patch, which awaited
 *    the renewal in flight — itself. The request never came back, and the device-wide lock it
 *    held froze every other tab.
 * 2. A renewal whose answer was lost presented the SAME token at the next attempt; and a page
 *    reloaded while the renewal flew presented it again at boot.
 * 3. `configure()` without a session opened a window or threw: no host could start signed out
 *    and open the form later.
 * 4. A signed-out tab took the token of the tab that signed in — from the channel, then from the
 *    database at its first request.
 *
 * And one seen red on connector 1.6.0: facing a server that renews and refuses every token, two
 * tabs lifted each other's hold. Each renewal was shared, taking it in lifted the hold, and the
 * queue's resume asked for the next one: 47 renewals in three seconds, nobody touching either tab.
 *
 * ⚠️ `context.route`, with the service worker blocked: two pages share the fake server.
 */

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import {
    bootWithoutServiceWorker,
    readConnectorToken,
    seedConnectorToken,
} from "./helpers/connector.js";

test.use({ baseURL: baseURL("core"), serviceWorkers: "block" });

const HOST = "https://api.geoleaf-e2e.test";
/** Long enough for a renewal that should conclude, short enough to name one that never does. */
const STUCK_MS = 12_000;

/** The configuration under test — the routes are under `baseUrl` unless told otherwise. */
const pairConfig = (overrides = {}, auth = {}) => ({
    baseUrl: HOST,
    auth: {
        contract: "pair",
        endpoint: `${HOST}/auth/token`,
        refreshEndpoint: `${HOST}/auth/refresh`,
        revokeEndpoint: `${HOST}/auth/revoke`,
        ...auth,
    },
    ...overrides,
});

/**
 * A server of the contract: rotation, replays counted, and a protected resource that accepts the
 * last access token issued only.
 *
 * @param {import("@playwright/test").BrowserContext} context
 */
async function pairServer(context) {
    const live = new Set();
    const spent = new Set();
    let issued = 0;
    const state = {
        /** What the next renewal does once the token is consumed. */
        renewal: /** @type {"ok" | "lose" | "hold"} */ ("ok"),
        replays: 0,
        renewals: 0,
        /** Authorization of every protected request, in order. */
        bearers: /** @type {(string | null)[]} */ ([]),
        /** Authorization carried by the authentication routes — must stay empty. */
        authBearers: /** @type {string[]} */ ([]),
        accepts: "",
        /** The data routes refuse every token, the one just issued included. */
        refusesAll: false,
        /** Lifetime of the access tokens issued. Under 30 s, every read of the session renews. */
        expiresIn: 3600,
        revokeStatus: 200,
    };
    /** @returns {{ access_token: string, refresh_token: string, expires_in: number, refresh_expires_in: number }} */
    const issue = () => {
        issued += 1;
        live.add(`rt-${issued}`);
        state.accepts = `at.${issued}.sig`;
        return {
            access_token: state.accepts,
            refresh_token: `rt-${issued}`,
            expires_in: state.expiresIn,
            refresh_expires_in: 86400,
        };
    };
    const json = (/** @type {number} */ status, /** @type {unknown} */ body) => ({
        status,
        contentType: "application/json",
        body: JSON.stringify(body),
    });
    await context.route(`${HOST}/auth/**`, async (route) => {
        const request = route.request();
        const bearer = request.headers()["authorization"];
        if (bearer) state.authBearers.push(bearer);
        const path = new URL(request.url()).pathname;
        if (path.endsWith("/token")) return route.fulfill(json(200, issue()));
        if (path.endsWith("/revoke")) return route.fulfill(json(state.revokeStatus, {}));
        state.renewals += 1;
        const presented = String(request.postDataJSON()?.refresh_token);
        if (spent.has(presented)) {
            state.replays += 1;
            return route.fulfill(json(401, {}));
        }
        if (!live.delete(presented)) return route.fulfill(json(401, {}));
        spent.add(presented);
        const answer = issue();
        if (state.renewal === "lose") {
            state.renewal = "ok";
            return route.abort("connectionreset");
        }
        if (state.renewal === "hold") {
            state.renewal = "ok";
            // Never answered: the page is gone before. The token is consumed all the same.
            return undefined;
        }
        return route.fulfill(json(200, answer));
    });
    await context.route(`${HOST}/data/**`, async (route) => {
        const bearer = route.request().headers()["authorization"] ?? null;
        state.bearers.push(bearer);
        const ok = !state.refusesAll && bearer === `Bearer ${state.accepts}`;
        await route.fulfill(json(ok ? 200 : 401, {}));
    });
    return { state, issue };
}

/** Records every connector event with its detail, for the life of the page. */
async function recordEvents(page) {
    await page.evaluate(() => {
        const w = /** @type {any} */ (window);
        w.__connector = [];
        for (const name of [
            "auth-error",
            "token-refreshed",
            "authenticated",
            "signed-out",
            "session-available",
        ]) {
            document.addEventListener(`geoleaf:connector:${name}`, (e) =>
                w.__connector.push({ name, .../** @type {CustomEvent} */ (e).detail })
            );
        }
    });
}

/** The events recorded under `name`. */
function events(page, name) {
    return page.evaluate(
        (n) =>
            /** @type {any} */ (window).__connector.filter((/** @type {any} */ e) => e.name === n),
        name
    );
}

/** `configure()`, settled or named pending — a renewal that awaits itself never settles. */
function configure(page, config) {
    return page.evaluate(
        ({ config, ms }) =>
            Promise.race([
                /** @type {any} */ (window).GeoLeaf.Connector.configure(config).then(
                    () => "resolved",
                    (/** @type {any} */ e) => `rejected: ${e?.name ?? e}`
                ),
                new Promise((resolve) => setTimeout(() => resolve("pending"), ms)),
            ]),
        { config, ms: STUCK_MS }
    );
}

/** One protected request through the page's patched `fetch` — its status, or `"pending"`. */
function call(page, name) {
    return page.evaluate(
        ({ url, ms }) =>
            Promise.race([
                fetch(url).then(
                    (r) => r.status,
                    (e) => `rejected: ${e.message}`
                ),
                new Promise((resolve) => setTimeout(() => resolve("pending"), ms)),
            ]),
        { url: `${HOST}/data/${name}`, ms: STUCK_MS }
    );
}

/** Fills the login form wherever it is rendered, and submits it. */
async function signIn(page) {
    await page.fill("#gc-login", "demo-user");
    await page.fill("#gc-password", "demo-pass"); // test fixture, not a real secret
    await page.locator("#gc-login-form button[type=submit]").click();
}

test.describe("107-connector-pair-session", () => {
    test.beforeEach(async ({ context }) => {
        // Whatever lies on the workstation must not configure the connector before the test does.
        await context.route("**/connector.local.js*", (route) =>
            route.fulfill({ status: 200, contentType: "application/javascript", body: "" })
        );
    });

    test("témoin : au chargement, la session stockée se renouvelle et sert", async ({
        page,
        context,
    }) => {
        const server = await pairServer(context);
        await bootWithoutServiceWorker(page);
        await seedConnectorToken(page, {
            baseUrl: HOST,
            refreshToken: server.issue().refresh_token,
        });
        expect(await configure(page, pairConfig())).toBe("resolved");
        expect(await call(page, "a")).toBe(200);
        expect(server.state).toMatchObject({ replays: 0, renewals: 1 });
    });

    test("🛑 un 401 renouvelle À TRAVERS l'intercepteur, puis rejoue — routes sous baseUrl", async ({
        page,
        context,
    }) => {
        const server = await pairServer(context);
        await bootWithoutServiceWorker(page);
        await seedConnectorToken(page, {
            baseUrl: HOST,
            refreshToken: server.issue().refresh_token,
        });
        expect(await configure(page, pairConfig())).toBe("resolved");
        // The server rejects the token it issued: a 401 the page must recover from.
        server.state.accepts = "at.revoked.sig";
        expect(await call(page, "b")).toBe(200);
        expect(server.state.replays).toBe(0);
        // The exchange carries its token in the body, never as Bearer.
        expect(server.state.authBearers).toEqual([]);
    });

    test("🛑 un jeton d'accès échu se renouvelle à travers l'intercepteur, sans s'attendre lui-même", async ({
        page,
        context,
    }) => {
        const server = await pairServer(context);
        server.state.expiresIn = 20;
        await bootWithoutServiceWorker(page);
        await seedConnectorToken(page, {
            baseUrl: HOST,
            refreshToken: server.issue().refresh_token,
        });
        expect(await configure(page, pairConfig())).toBe("resolved");
        expect(await call(page, "expired")).toBe(200);
        expect(server.state).toMatchObject({ replays: 0, renewals: 2, authBearers: [] });
    });

    test("🛑 logout() conclut quand la révocation est refusée en 401", async ({
        page,
        context,
    }) => {
        const server = await pairServer(context);
        server.state.revokeStatus = 401;
        await bootWithoutServiceWorker(page);
        await seedConnectorToken(page, {
            baseUrl: HOST,
            refreshToken: server.issue().refresh_token,
        });
        expect(await configure(page, pairConfig())).toBe("resolved");
        const out = await page.evaluate(
            (ms) =>
                Promise.race([
                    /** @type {any} */ (window).GeoLeaf.Connector.logout().then(() => "done"),
                    new Promise((resolve) => setTimeout(() => resolve("pending"), ms)),
                ]),
            STUCK_MS
        );
        // The revocation holds the device-wide lock: renewing on its 401 would wait for itself.
        expect(out).toBe("done");
        expect(await readConnectorToken(page, HOST)).toBeNull();
    });

    test("🛑 une réponse perdue met fin à la session — le jeton n'est jamais représenté", async ({
        page,
        context,
    }) => {
        const server = await pairServer(context);
        await bootWithoutServiceWorker(page);
        await seedConnectorToken(page, {
            baseUrl: `${HOST}/data`,
            refreshToken: server.issue().refresh_token,
        });
        // The authentication routes are OUT of `baseUrl` here: the patch does not see them, and
        // what is measured is the replay alone.
        expect(await configure(page, pairConfig({ baseUrl: `${HOST}/data` }))).toBe("resolved");
        await recordEvents(page);
        server.state.accepts = "at.revoked.sig";
        server.state.renewal = "lose";
        expect(await call(page, "c")).toBe(401);
        // A moment the plugin retries at: it must have nothing left to present.
        await page.evaluate(() => window.dispatchEvent(new Event("online")));
        await page.waitForTimeout(1500);
        expect(server.state.replays, "le jeton consommé a été représenté").toBe(0);
        expect(await events(page, "auth-error")).toMatchObject([{ cause: "responseLost" }]);
        expect(await readConnectorToken(page, `${HOST}/data`)).toBeNull();
    });

    test("🛑 un rechargement pendant le renouvellement ne représente pas le jeton", async ({
        page,
        context,
    }) => {
        const server = await pairServer(context);
        await bootWithoutServiceWorker(page);
        await seedConnectorToken(page, {
            baseUrl: `${HOST}/data`,
            refreshToken: server.issue().refresh_token,
        });
        server.state.renewal = "hold";
        const config = pairConfig({ baseUrl: `${HOST}/data` }, { requireSession: false });
        await page.evaluate((c) => {
            void (/** @type {any} */ (window).GeoLeaf.Connector.configure(c).catch(() => {}));
        }, config);
        await expect.poll(() => server.state.renewals, { timeout: 10_000 }).toBe(1);

        await bootWithoutServiceWorker(page);
        await recordEvents(page);
        await configure(page, config);
        expect(server.state.replays, "le jeton consommé a été représenté au chargement").toBe(0);
        expect(await events(page, "auth-error")).toMatchObject([{ cause: "responseLost" }]);
        expect(await readConnectorToken(page, `${HOST}/data`)).toBeNull();
    });

    test("🛑 démarrage public : ni fenêtre ni erreur ; openLoginModal() garde mount, notice et reloadOnSuccess", async ({
        page,
        context,
    }) => {
        await pairServer(context);
        await bootWithoutServiceWorker(page);
        const outcome = await page.evaluate(
            ({ config, ms }) => {
                const w = /** @type {any} */ (window);
                w.__marker = "before the reload";
                const panel = document.createElement("div");
                panel.id = "host-panel";
                document.body.appendChild(panel);
                Object.assign(config.auth, {
                    ui: {
                        mount: () => panel,
                        notice: "Appareil partagé : ne pas se connecter.",
                        reloadOnSuccess: true,
                    },
                });
                return Promise.race([
                    w.GeoLeaf.Connector.configure(config).then(
                        () => "resolved",
                        (/** @type {any} */ e) => `rejected: ${e?.name ?? e}`
                    ),
                    new Promise((resolve) => setTimeout(() => resolve("pending"), ms)),
                ]);
            },
            { config: pairConfig({}, { requireSession: false }), ms: 5000 }
        );
        expect(outcome).toBe("resolved");
        await expect(page.locator(".gc-overlay, .gc-mount")).toHaveCount(0);
        expect(
            await page.evaluate(() => /** @type {any} */ (window).GeoLeaf.Connector.getSession())
        ).toEqual({ state: "absent", expiresAt: null, subject: null });
        // A public page still talks to its API, without a token.
        expect(await call(page, "public")).toBe(401);

        await page.evaluate(() => {
            void (/** @type {any} */ (window).GeoLeaf.Connector.openLoginModal().catch(() => {}));
        });
        await expect(page.locator("#host-panel .gc-mount")).toBeVisible();
        await expect(page.locator("#host-panel .gc-notice")).toHaveText(
            "Appareil partagé : ne pas se connecter."
        );
        await signIn(page);
        await page.waitForFunction(() => /** @type {any} */ (window).__marker === undefined, null, {
            timeout: 15_000,
        });
        expect((await readConnectorToken(page, HOST))?.refreshToken).toBe("rt-1");
    });

    test("🛑 sharedSession notify : l'onglet public est prévenu, et ne prend pas le jeton", async ({
        page,
        context,
    }) => {
        const server = await pairServer(context);
        await bootWithoutServiceWorker(page);
        await recordEvents(page);
        const config = pairConfig({}, { requireSession: false, sharedSession: "notify" });
        await configure(page, config);

        const other = await context.newPage();
        await bootWithoutServiceWorker(other);
        await other.evaluate(
            (c) => {
                void (/** @type {any} */ (window).GeoLeaf.Connector.configure(c).catch(() => {}));
            },
            pairConfig({}, { ui: true })
        );
        await expect(other.locator(".gc-overlay")).toBeVisible();
        await signIn(other);
        await expect(other.locator(".gc-overlay")).toHaveCount(0);
        expect(await call(other, "other")).toBe(200);

        // The public tab: told, and still without a token — memory AND database.
        // Soft, so a red run names every half that is missing.
        await page.waitForTimeout(1000);
        server.state.bearers.length = 0;
        await call(page, "public");
        expect.soft(server.state.bearers, "l'onglet public a pris le jeton").toEqual([null]);
        expect
            .soft(await events(page, "session-available"), "l'onglet n'a pas été prévenu")
            .toHaveLength(1);
        expect(
            await page.evaluate(() => /** @type {any} */ (window).GeoLeaf.Connector.getSession())
        ).toEqual({ state: "absent", expiresAt: null, subject: null });

        // A reload is how it joins the session.
        await bootWithoutServiceWorker(page);
        expect(await configure(page, config)).toBe("resolved");
        expect(await call(page, "joined")).toBe(200);
        expect(server.state.replays).toBe(0);
    });

    test("🛑 un serveur qui renouvelle et refuse : deux onglets n'entretiennent pas la boucle", async ({
        page,
        context,
    }) => {
        const server = await pairServer(context);
        const other = await context.newPage();
        await bootWithoutServiceWorker(page);
        await seedConnectorToken(page, {
            baseUrl: HOST,
            refreshToken: server.issue().refresh_token,
        });
        await bootWithoutServiceWorker(other);
        for (const tab of [page, other]) {
            expect(await configure(tab, pairConfig())).toBe("resolved");
            // The queue's resume, reduced to what closes the circuit: one protected request per
            // session that comes back. It is the tabs' only traffic once the window opens.
            await tab.evaluate((url) => {
                const storage = /** @type {any} */ (window).GeoLeaf.Storage;
                storage.requeueAll = () =>
                    new Promise((resolve) => setTimeout(() => resolve({ requeued: 1 }), 50));
                storage.pushOutbox = async () => {
                    await fetch(url);
                    return { pushed: 0 };
                };
            }, `${HOST}/data/outbox`);
        }
        await page.waitForTimeout(500);
        // From here on the server renews, and refuses every token it issues.
        server.state.refusesAll = true;
        const before = server.state.renewals;

        expect(await call(page, "kick")).toBe(401);
        await page.waitForTimeout(3000);

        // One per tab at most: each learns by itself that the server refuses what it issues.
        expect(server.state.renewals - before).toBeLessThanOrEqual(2);
        expect(server.state.replays).toBe(0);
        // Kept, and said so: nothing refused the session itself.
        expect(
            await page.evaluate(() => /** @type {any} */ (window).GeoLeaf.Connector.getSession())
        ).toMatchObject({ state: "valid" });
    });
});
