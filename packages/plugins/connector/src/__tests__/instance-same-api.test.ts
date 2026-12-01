/**
 * instance-same-api.test.ts — an instance of `createConnector()` on the API `configure()` serves.
 *
 * 🛑 **A SESSION IS A `baseUrl`'S, AND THE INSTANCE BROUGHT ITS OWN SERVER TO IT.** Declared with
 * other routes than the page's, it presented the PAGE's token to them. A refusal ended the page's
 * session, which its own server had not refused; an outage paused the page's renewals; under
 * `"pair"` an answer lost ended it too — and in every case the token had gone to a route the page
 * never declared. Both contracts, whichever of the two was called first.
 *
 * Real store, client, pair sessions and interceptor; `fetch`, IndexedDB and the lock are doubled.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { makeIDBDouble } from "./helpers/idb-double.js";
import { makeLocksDouble } from "./helpers/locks-double.js";
import type { ConnectorConfig } from "../config.js";

type ConnectorApi = typeof import("../connector-api.js");
type Store = (typeof import("../token-store.js"))["TokenStore"];
type Contract = "token" | "pair";

const BASE = "https://api.example.com";
const OTHER_BASE = "https://other.example.org";
/** The page's authentication server, and the one the instance declares. */
const PAGE = `${BASE}/auth`;
const ELSEWHERE = `${BASE}/elsewhere`;
const HOUR = 3_600_000;
// Dotted values, so the connector's "static token" heuristic stays quiet.
const STORED = "eyJzdG9yZWQ.payload.sig";
const RENEWED = "eyJyZW5ld2Vk.payload.sig";
const FOREIGN = "eyJmb3JlaWdu.payload.sig";
const HOST_TOKEN = "eyJob3N0.payload.sig";

const config = (contract: Contract, root: string, baseUrl = BASE): ConnectorConfig => ({
    baseUrl,
    auth:
        contract === "pair"
            ? { contract, endpoint: `${root}/token`, refreshEndpoint: `${root}/refresh` }
            : { endpoint: root },
});

/** What the instance's own route answers. */
type Answer = number | "down";

let idb: ReturnType<typeof makeIDBDouble>;
let api: ConnectorApi;
let store: Store;
let elsewhere: Answer;
/** Renewals each authentication server received. */
let received: { page: number; elsewhere: number };
let died: number;
let warn: ReturnType<typeof vi.spyOn>;
const onDied = (): void => void (died += 1);

/** A renewal's answer, readable under both contracts. */
const renewal = (token: string) =>
    new Response(
        JSON.stringify({
            token,
            expiresIn: 3600,
            access_token: token,
            refresh_token: `rt-of-${token}`,
            expires_in: 3600,
        }),
        { status: 200 }
    );

async function serve(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (url.startsWith(ELSEWHERE)) {
        received.elsewhere += 1;
        if (elsewhere === "down") throw new TypeError("Failed to fetch");
        return elsewhere === 200 ? renewal(FOREIGN) : new Response("{}", { status: elsewhere });
    }
    if (url.startsWith(PAGE)) {
        received.page += 1;
        return renewal(RENEWED);
    }
    const bearer = new Headers(init?.headers).get("authorization");
    return new Response("{}", { status: bearer === `Bearer ${RENEWED}` ? 200 : 401 });
}

/** A session stored on the device — its access token past its expiry when `expired`. */
function seed(contract: Contract, expired: boolean, baseUrl = BASE): void {
    const record =
        contract === "pair"
            ? { baseUrl, refreshToken: "rt-stored" }
            : { baseUrl, token: STORED, expiresAt: Date.now() + (expired ? -1000 : HOUR) };
    idb._db.set(baseUrl, record);
}

/** The page's session expires while it runs. */
function expire(contract: Contract): void {
    store.forgetMemory(BASE);
    seed(contract, true);
}

/** The warnings about an instance whose routes are not the page's. */
const routeWarnings = (): unknown[] =>
    warn.mock.calls.filter(([said]: unknown[]) => String(said).includes("createConnector()"));

beforeEach(async () => {
    vi.resetModules();
    idb = makeIDBDouble();
    vi.stubGlobal("indexedDB", idb);
    Object.defineProperty(globalThis.navigator, "locks", {
        value: makeLocksDouble(),
        configurable: true,
    });
    received = { page: 0, elsewhere: 0 };
    elsewhere = 404;
    // ⚠️ BEFORE the import: the interceptor captures `fetch`.
    vi.stubGlobal("fetch", vi.fn(serve));
    warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    died = 0;
    document.addEventListener("geoleaf:connector:auth-error", onDied);
    store = (await import("../token-store.js")).TokenStore;
    api = await import("../connector-api.js");
});

afterEach(async () => {
    document.removeEventListener("geoleaf:connector:auth-error", onDied);
    (await import("../session-resume.js")).disarmSessionResume();
    (await import("../renewal-retry.js")).disarmRenewalRetry();
    (await import("../pair-session.js")).PairSessions.disarmChannel();
    delete (globalThis.navigator as { locks?: unknown }).locks;
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

const CONTRACTS: Contract[] = ["token", "pair"];

describe.each(CONTRACTS)("une instance sur l'API de la page, contrat « %s »", (contract) => {
    describe.each<[string, Answer]>([
        ["refuse", 404],
        ["est indisponible", 503],
        ["ne répond pas", "down"],
        ["renouvellerait", 200],
    ])("dont la route %s", (_label, answer) => {
        it.each(["après", "avant"])(
            "🛑 créée %s configure() : la page renouvelle, et garde sa session",
            async (order) => {
                elsewhere = answer;
                const build = () => api.createConnector(config(contract, ELSEWHERE));
                const early = order === "avant" ? build() : null;
                seed(contract, false);
                await api.configure(config(contract, PAGE));
                expire(contract);
                received = { page: 0, elsewhere: 0 };

                expect(await (early ?? build()).getTokenAsync()).toBe(RENEWED);

                // The page's token went to the page's route, and to no other.
                expect(received).toEqual({ page: 1, elsewhere: 0 });
                expect((await fetch(`${BASE}/data`)).status).toBe(200);
                expect(received).toEqual({ page: 1, elsewhere: 0 });
                expect(died).toBe(0);
                expect(await api.getSession()).toMatchObject({ state: "valid" });
            }
        );
    });

    it("🛑 un configure() appelé pendant la lecture : c'est déjà la page qui renouvelle", async () => {
        seed(contract, true);
        const reading = api.createConnector(config(contract, ELSEWHERE)).getTokenAsync();
        const configured = api.configure(config(contract, PAGE));
        expect(await reading).toBe(RENEWED);
        await configured;
        expect(received).toEqual({ page: 1, elsewhere: 0 });
        expect(died).toBe(0);
    });

    it("l'instance dit une fois que ses routes ne servent pas", async () => {
        seed(contract, false);
        await api.configure(config(contract, PAGE));
        const instance = api.createConnector(config(contract, ELSEWHERE));
        for (let i = 0; i < 2; i++) {
            expire(contract);
            expect(await instance.getTokenAsync()).toBe(RENEWED);
        }
        expect(routeWarnings()).toHaveLength(1);
    });

    it("contre-épreuve : aux mêmes routes que la page, rien à dire — le singleton non plus", async () => {
        seed(contract, false);
        await api.configure(config(contract, PAGE));
        expire(contract);
        const instance = api.createConnector(config(contract, PAGE));
        expect(await instance.getTokenAsync()).toBe(RENEWED);
        expect(received.page).toBeGreaterThan(0);
        expect(routeWarnings()).toEqual([]);
    });

    it("contre-épreuve : sans configure(), l'instance renouvelle par SA route", async () => {
        elsewhere = 200;
        seed(contract, true);
        const instance = api.createConnector(config(contract, ELSEWHERE));
        expect(await instance.getTokenAsync()).toBe(FOREIGN);
        expect(received).toEqual({ page: 0, elsewhere: 1 });
    });

    it("contre-épreuve : la page en getToken ne tient pas cette session — l'instance la renouvelle", async () => {
        elsewhere = 200;
        await api.configure({ baseUrl: BASE, getToken: () => HOST_TOKEN });
        seed(contract, true);
        const instance = api.createConnector(config(contract, ELSEWHERE));
        expect(await instance.getTokenAsync()).toBe(FOREIGN);
        expect(received.elsewhere).toBe(1);
    });

    it("contre-épreuve : la page passée sur une autre API rend la sienne à l'instance", async () => {
        elsewhere = 200;
        seed(contract, false);
        await api.configure(config(contract, PAGE));
        seed(contract, false, OTHER_BASE);
        await api.configure({
            ...config(contract, `${OTHER_BASE}/auth`, OTHER_BASE),
            ...(contract === "pair" && {
                auth: {
                    contract,
                    endpoint: `${PAGE}/token`,
                    refreshEndpoint: `${PAGE}/refresh`,
                },
            }),
        });
        expire(contract);
        received = { page: 0, elsewhere: 0 };
        const instance = api.createConnector(config(contract, ELSEWHERE));
        expect(await instance.getTokenAsync()).toBe(FOREIGN);
        expect(received).toEqual({ page: 0, elsewhere: 1 });
    });
});

describe("deux contrats différents sur la même API", () => {
    it("🛑 une instance « token » ne présente pas la session « pair » de la page", async () => {
        seed("pair", false);
        await api.configure(config("pair", PAGE));
        expire("pair");
        received = { page: 0, elsewhere: 0 };
        const instance = api.createConnector(config("token", ELSEWHERE));
        expect(await instance.getTokenAsync()).toBe(RENEWED);
        expect(received).toEqual({ page: 1, elsewhere: 0 });
        expect(routeWarnings()).toHaveLength(1);
    });

    it("🛑 une instance « pair » ne renouvelle pas la session « token » de la page", async () => {
        seed("token", false);
        await api.configure(config("token", PAGE));
        expire("token");
        received = { page: 0, elsewhere: 0 };
        const instance = api.createConnector(config("pair", ELSEWHERE));
        expect(await instance.getTokenAsync()).toBe(RENEWED);
        expect(received).toEqual({ page: 1, elsewhere: 0 });
        expect(routeWarnings()).toHaveLength(1);
    });
});

describe("ce qui compte comme la même route", () => {
    const LOGIN = `${PAGE}/token`;
    const REFRESH = `${PAGE}/refresh`;

    it.each<[string, ConnectorConfig["auth"], number]>([
        [
            "une autre route de renouvellement, la même connexion",
            { contract: "pair", endpoint: LOGIN, refreshEndpoint: `${ELSEWHERE}/refresh` },
            1,
        ],
        [
            "une autre route de connexion, le même renouvellement",
            { contract: "pair", endpoint: `${ELSEWHERE}/token`, refreshEndpoint: REFRESH },
            0,
        ],
        ["l'autre contrat, à la même route de connexion", { endpoint: LOGIN }, 1],
    ])("page « pair » — %s", async (_label, auth, expected) => {
        seed("pair", false);
        await api.configure(config("pair", PAGE));
        expire("pair");
        if (!auth) throw new Error("an instance without auth renews nothing");
        const instance = api.createConnector({ baseUrl: BASE, auth });
        expect(await instance.getTokenAsync()).toBe(RENEWED);
        expect(routeWarnings()).toHaveLength(expected);
    });
});
