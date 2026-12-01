/**
 * A `"pair"` session played THROUGH the plugin's own `fetch` patch — store, client, lock and
 * interceptor for real, against a fake server that rotates refresh tokens and counts replays.
 *
 * 🛑 **THE SUITES OF THIS CONTRACT RAN WITHOUT THE PATCH, AND THAT IS WHERE IT FAILED.** A renewal
 * route under `baseUrl` is a request under `baseUrl`: the patch resolved a token for it, i.e. awaited
 * the renewal in flight — the one this very request was meant to settle. Nothing timed out: the
 * exchange's `AbortController` is handed to the request the patch had not sent yet. And the renewal
 * holds the device-wide lock, so every other tab, and `logout()`, waited with it.
 *
 * Every await below is bounded: a deadlock must be NAMED, not left to the suite's timeout.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { makeIDBDouble } from "./helpers/idb-double.js";
import { makeLocksDouble } from "./helpers/locks-double.js";
import { makePairServer } from "./helpers/pair-server.js";
import type { ConnectorConfig } from "../config.js";

const BASE = "https://api.example.com";
const LOGIN = `${BASE}/auth/token`;
const REFRESH = `${BASE}/auth/refresh`;
const REVOKE = `${BASE}/auth/revoke`;
const DATA = `${BASE}/data/layers`;

const CONFIG: ConnectorConfig = {
    baseUrl: BASE,
    auth: {
        contract: "pair",
        endpoint: LOGIN,
        refreshEndpoint: REFRESH,
        revokeEndpoint: REVOKE,
    },
};

/** The outcome of `promise`, or `"stuck"` — what an exchange that awaits itself looks like. */
function settled<T>(promise: Promise<T>, ms = 1500): Promise<T | "stuck"> {
    return Promise.race([
        promise,
        new Promise<"stuck">((resolve) => setTimeout(() => resolve("stuck"), ms)),
    ]);
}

let idb: ReturnType<typeof makeIDBDouble>;
let server: ReturnType<typeof makePairServer>;
let raw: ReturnType<typeof vi.fn>;
let interceptor: typeof import("../fetch-interceptor.js");
let store: (typeof import("../token-store.js"))["TokenStore"];
let sessions: (typeof import("../pair-session.js"))["PairSessions"];
let api: typeof import("../connector-api.js");

/** Loads the module graph over `fetch`, and installs the patch for `config`. */
async function mount(config: ConnectorConfig = CONFIG, options: { expiresIn?: number } = {}) {
    server = makePairServer({
        loginUrl: LOGIN,
        refreshUrl: REFRESH,
        revokeUrl: REVOKE,
        dataUrl: DATA,
        ...options,
    });
    raw = vi.fn(server.fetch);
    vi.stubGlobal("fetch", raw);
    vi.resetModules();
    store = (await import("../token-store.js")).TokenStore;
    sessions = (await import("../pair-session.js")).PairSessions;
    interceptor = await import("../fetch-interceptor.js");
    api = await import("../connector-api.js");
    store._setRefreshFn(sessions.renewal({ refreshUrl: config.auth?.refreshEndpoint ?? "" }));
    interceptor.install(config);
}

/** The refresh token of a device that signed in before this page loaded. */
function seedDevice(): void {
    idb._db.set(BASE, { baseUrl: BASE, refreshToken: server.seed().refresh_token });
}

beforeEach(() => {
    idb = makeIDBDouble();
    vi.stubGlobal("indexedDB", idb);
    Object.defineProperty(globalThis.navigator, "locks", {
        value: makeLocksDouble(),
        configurable: true,
    });
});

afterEach(() => {
    interceptor.uninstall();
    delete (globalThis.navigator as { locks?: unknown }).locks;
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe("une session « pair » à travers l'intercepteur — les routes sont sous baseUrl", () => {
    it("🛑 un jeton d'accès absent se renouvelle, et la requête part avec le neuf", async () => {
        await mount();
        seedDevice();
        const response = await settled(globalThis.fetch(DATA));
        expect(response).not.toBe("stuck");
        expect((response as Response).status).toBe(200);
        expect(server).toMatchObject({ renewals: 1, replays: 0 });
    });

    it("🛑 l'échange part sans Bearer, jeton d'accès en mémoire ou pas", async () => {
        await mount();
        seedDevice();
        await settled(globalThis.fetch(DATA));
        await settled(store.forceRefresh(BASE));
        expect(server.renewals).toBe(2);
        expect(server.authBearers).toEqual([]);
    });

    it("🛑 un renouvellement refusé en 401 rend son verdict — il ne se renouvelle pas lui-même", async () => {
        await mount();
        idb._db.set(BASE, { baseUrl: BASE, refreshToken: "rt-unknown" });
        const response = await settled(globalThis.fetch(DATA));
        expect(response).not.toBe("stuck");
        expect((response as Response).status).toBe(401);
    });

    it("🛑 logout() conclut quand la révocation répond 401 — elle tient le verrou", async () => {
        await mount();
        seedDevice();
        await settled(globalThis.fetch(DATA));
        server.overrides.set(REVOKE, { status: 401 });
        const ended = await settled(sessions.end(BASE, REVOKE, () => undefined));
        expect(ended).toBe(false);
        expect(idb._db.has(BASE)).toBe(false);
    });

    it("🛑 une instance createConnector() de même baseUrl, dont les routes ne sont pas celles du singleton", async () => {
        const other = `${BASE}/other/refresh`;
        await mount();
        server.alsoRefreshAt(other);
        seedDevice();
        const instance = api.createConnector({
            baseUrl: BASE,
            auth: { contract: "pair", endpoint: LOGIN, refreshEndpoint: other },
        });
        expect(await settled(instance.getTokenAsync())).toBe("at-2");
        expect(server.authBearers).toEqual([]);
    });
});

describe("ce que l'exclusion ne prend pas", () => {
    it("🛑 une route de données au même chemin que le renouvellement, autre requête, garde son jeton", async () => {
        // An API served by one script tells its routes apart by the query. Excluding the PATH of
        // the renewal would strip every data route of its token.
        const script = `${BASE}/index.php`;
        await mount({
            baseUrl: BASE,
            auth: {
                contract: "pair",
                endpoint: `${script}?r=login`,
                refreshEndpoint: `${script}?r=refresh`,
                revokeEndpoint: `${script}?r=revoke`,
            },
        });
        await sessions.establish(BASE, {
            accessToken: "at-x",
            expiresIn: 3600,
            refreshToken: "rt-x",
        });
        raw.mockClear();
        await globalThis.fetch(`${script}?r=layers`);
        const headers = new Headers((raw.mock.calls[0]?.[1] as RequestInit | undefined)?.headers);
        expect(headers.get("Authorization")).toBe("Bearer at-x");
    });

    it("🛑 la révocation et le renouvellement demandés par l'hôte lui-même partent tels quels", async () => {
        await mount();
        await sessions.establish(BASE, {
            accessToken: "at-x",
            expiresIn: 3600,
            refreshToken: "rt-x",
        });
        for (const url of [REFRESH, REVOKE]) {
            raw.mockClear();
            await globalThis.fetch(url, { method: "POST", body: "{}" });
            const headers = new Headers(
                (raw.mock.calls[0]?.[1] as RequestInit | undefined)?.headers
            );
            expect(headers.get("Authorization"), url).toBeNull();
        }
    });
});
