/**
 * A sign-out ends the session in every tab of the device.
 *
 * ## The defect
 *
 * Under the default contract each tab keeps the token in its own memory, over one database. A
 * sign-out erased the database and the memory of the tab that made it. Another tab went on
 * presenting the token it held, nothing told its host the session was over — and at its next
 * refused request it renewed the token and WROTE THE SESSION BACK: the device was signed in
 * again, by a tab nobody was looking at, after its user had signed out.
 *
 * ## What the spec demands
 *
 * Two pages of one browser context, over the shipped bundle, sharing a fake server:
 *
 * 1. the tab that did not sign out hears it — `geoleaf:connector:signed-out` — and neither tab
 *    finds a session afterwards;
 * 2. a tab that CANNOT hear it (no `BroadcastChannel`, which is also what a frozen tab amounts
 *    to) renews at its next refused request, and the renewed token is not stored: the database
 *    stays empty. The message between tabs is a courtesy; this is what holds.
 *
 * ⚠️ `context.route`, with the service worker blocked: both pages share the fake server.
 *
 * Run after the deploy is rebuilt (`npm run build:deploy`).
 */
import type { BrowserContext, Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { askForConnector } from "./helpers/reference-profile.js";
import {
    bootWithoutServiceWorker,
    readConnectorToken,
    seedConnectorToken,
} from "./helpers/connector.js";

test.use({ baseURL: baseURL("core"), serviceWorkers: "block" });

const HOST = "https://api.geoleaf-e2e.test";
const AUTH = `${HOST}/auth/session`;
/** The token a previous visit left on the device. */
const STORED = "stored.token.sig";
const HOUR = 3_600_000;

/** The members of `GeoLeaf` this spec calls. */
interface ProbedApi {
    Connector: {
        configure(config: {
            baseUrl: string;
            auth: { endpoint: string; ui: boolean };
        }): Promise<unknown>;
        logout(): Promise<void>;
        getSession(): Promise<{ state: string } | null>;
    };
}

/** What the fake server saw, and what it accepts. */
interface ServerState {
    /** The only token the protected routes accept. */
    accepts: string;
    /** Tokens issued by the renewal route. */
    renewals: number;
    /** Authorization of every protected request, in order. */
    bearers: (string | null)[];
}

/** A server of the default contract: one renewal route, one protected resource. */
async function fakeServer(context: BrowserContext): Promise<ServerState> {
    const state: ServerState = { accepts: STORED, renewals: 0, bearers: [] };
    // Whatever lies on the workstation must not configure the connector before the test does.
    await askForConnector(context);
    await context.route("**/connector.local.js*", (route) =>
        route.fulfill({ status: 200, contentType: "application/javascript", body: "" })
    );
    await context.route(`${AUTH}**`, async (route) => {
        state.renewals += 1;
        state.accepts = `renewed.${state.renewals}.sig`;
        await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify({ token: state.accepts, expiresIn: 3600 }),
        });
    });
    await context.route(`${HOST}/data/**`, async (route) => {
        const bearer = route.request().headers()["authorization"] ?? null;
        state.bearers.push(bearer);
        await route.fulfill({
            status: bearer === `Bearer ${state.accepts}` ? 200 : 401,
            contentType: "application/json",
            body: "{}",
        });
    });
    return state;
}

/** Boots a tab, configures its connector over the stored session, and proves it presents it. */
async function openSignedInTab(page: Page, state: ServerState): Promise<void> {
    await bootWithoutServiceWorker(page);
    if ((await readConnectorToken(page, HOST)) === null) {
        await seedConnectorToken(page, {
            baseUrl: HOST,
            token: STORED,
            expiresAt: Date.now() + HOUR,
        });
    }
    const settled = await page.evaluate(
        ({ baseUrl, endpoint }) =>
            Promise.race([
                (window as unknown as { GeoLeaf: ProbedApi }).GeoLeaf.Connector.configure({
                    baseUrl,
                    auth: { endpoint, ui: false },
                }).then(
                    () => "resolved",
                    (e: unknown) => `rejected: ${String(e)}`
                ),
                new Promise<string>((resolve) => setTimeout(() => resolve("pending"), 10_000)),
            ]),
        { baseUrl: HOST, endpoint: AUTH }
    );
    expect(settled, "configure() n'a pas repris la session stockée").toBe("resolved");
    const before = state.bearers.length;
    expect(await callApi(page, "probe")).toBe(200);
    expect(state.bearers[before], "l'onglet ne présente pas le jeton stocké").toBe(
        `Bearer ${STORED}`
    );
}

/** One protected request through the page's patched `fetch` — its status, or why it failed. */
function callApi(page: Page, name: string): Promise<number | string> {
    return page.evaluate(
        (url) =>
            fetch(url).then(
                (r) => r.status,
                (e: unknown) => `rejected: ${String(e)}`
            ),
        `${HOST}/data/${name}`
    );
}

/** Counts `geoleaf:connector:signed-out` on `window.__signedOut`, for the life of the page. */
async function countSignOuts(page: Page): Promise<void> {
    await page.evaluate(() => {
        const w = window as unknown as { __signedOut: number };
        w.__signedOut = 0;
        document.addEventListener("geoleaf:connector:signed-out", () => {
            w.__signedOut += 1;
        });
    });
}

/** The state `getSession()` gives in this tab. */
function sessionState(page: Page): Promise<string | null> {
    return page.evaluate(async () => {
        const session = await (
            window as unknown as { GeoLeaf: ProbedApi }
        ).GeoLeaf.Connector.getSession();
        return session?.state ?? null;
    });
}

/** Signs out from this tab. */
function signOut(page: Page): Promise<void> {
    return page.evaluate(() =>
        (window as unknown as { GeoLeaf: ProbedApi }).GeoLeaf.Connector.logout()
    );
}

test.describe("153-connector-sign-out-two-tabs", () => {
    test("la déconnexion d'un onglet est entendue par l'autre, et aucun ne retrouve de session", async ({
        context,
    }) => {
        const state = await fakeServer(context);
        const first = await context.newPage();
        const second = await context.newPage();
        await openSignedInTab(first, state);
        await openSignedInTab(second, state);
        await countSignOuts(second);

        await signOut(first);

        await expect
            .poll(
                () =>
                    second.evaluate(
                        () => (window as unknown as { __signedOut: number }).__signedOut
                    ),
                {
                    message: "le second onglet n'a pas su que la session était terminée",
                    timeout: 10_000,
                }
            )
            .toBe(1);
        expect(await readConnectorToken(first, HOST)).toBeNull();
        expect(await readConnectorToken(second, HOST)).toBeNull();
        expect(await sessionState(first)).toBe("absent");
        expect(await sessionState(second)).toBe("absent");
    });

    test("un onglet qui n'entend rien renouvelle son jeton sans réécrire la session", async ({
        context,
    }) => {
        const state = await fakeServer(context);
        const first = await context.newPage();
        const deaf = await context.newPage();
        // No channel in this tab: it hears no sign-out, as a frozen tab would not.
        await deaf.addInitScript(() => {
            Reflect.deleteProperty(window, "BroadcastChannel");
        });
        await openSignedInTab(first, state);
        await openSignedInTab(deaf, state);
        expect(
            await deaf.evaluate(() => typeof BroadcastChannel),
            "le canal n'a pas été retiré de l'onglet sourd"
        ).toBe("undefined");

        await signOut(first);
        expect(await readConnectorToken(first, HOST)).toBeNull();

        // The server has retired the token: the deaf tab presents it, is refused, and renews.
        state.accepts = "retired";
        await callApi(deaf, "after-sign-out");
        expect(state.renewals, "l'onglet sourd n'a pas tenté de renouveler").toBeGreaterThan(0);

        // The renewed token is not the device's session: nobody signed in.
        expect(
            await readConnectorToken(first, HOST),
            "la session a été réécrite après la déconnexion"
        ).toBeNull();
        expect(await sessionState(first)).toBe("absent");
    });
});
