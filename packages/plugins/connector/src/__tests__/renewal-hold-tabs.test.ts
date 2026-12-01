/**
 * renewal-hold-tabs.test.ts — a server that renews and refuses every token, seen by TWO tabs.
 *
 * 🛑 **THE HOLD BOUNDED ONE TAB, AND TWO TABS LIFTED EACH OTHER'S.** A renewed token the server
 * refuses at once holds the renewals for one exchange window. The pair each tab renews is shared,
 * though, and taking one in lifted that hold as it lifts an outage: it was read as a server back to
 * health, when all it proves is that the server ISSUES — which a hold never doubted. Five rounds of
 * two tabs made ten renewals; and since a pair taken in resumes the queue, two tabs nobody touched
 * renewed for ever.
 *
 * Real store, pair sessions, interceptor and channel; `fetch`, IndexedDB and the lock are doubled.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { BroadcastChannel as NodeBroadcastChannel } from "node:worker_threads";
import { makeIDBDouble } from "./helpers/idb-double.js";
import { makeLocksDouble } from "./helpers/locks-double.js";
import { makePairServer } from "./helpers/pair-server.js";
import { EXCHANGE_TIMEOUT_MS } from "../auth-client.js";
import type { ConnectorConfig } from "../config.js";

const BASE = "https://api.example.com";
const LOGIN = `${BASE}/auth/token`;
const REFRESH = `${BASE}/auth/refresh`;
const REVOKE = `${BASE}/auth/revoke`;
const DATA = `${BASE}/data`;

const CONFIG: ConnectorConfig = {
    baseUrl: BASE,
    auth: {
        contract: "pair",
        endpoint: LOGIN,
        refreshEndpoint: REFRESH,
        revokeEndpoint: REVOKE,
        requireSession: false,
    },
};

interface Tab {
    store: (typeof import("../token-store.js"))["TokenStore"];
    sessions: (typeof import("../pair-session.js"))["PairSessions"];
    /** One protected request through this tab's own patch — its status. */
    call: () => Promise<number>;
    channel: BroadcastChannel | undefined;
}

type ChannelHost = { __GEOLEAF_CONNECTOR_PAIR_CHANNEL__?: BroadcastChannel };

const settle = (ms = 20) => new Promise<void>((resolve) => setTimeout(resolve, ms));

let idb: ReturnType<typeof makeIDBDouble>;
let server: ReturnType<typeof makePairServer>;
let raw: ReturnType<typeof vi.fn>;
/** The data routes refuse every token, the one just issued included. */
let refusesAll: boolean;
const tabs: Tab[] = [];

/** Opens a tab and configures it: its own module graph, its own patched `fetch`. */
async function tab(): Promise<Tab> {
    vi.resetModules();
    vi.stubGlobal("fetch", raw);
    const api = await import("../connector-api.js");
    const store = (await import("../token-store.js")).TokenStore;
    const sessions = (await import("../pair-session.js")).PairSessions;
    await api.configure(CONFIG);
    const host = globalThis as ChannelHost;
    const channel = host.__GEOLEAF_CONNECTOR_PAIR_CHANNEL__;
    delete host.__GEOLEAF_CONNECTOR_PAIR_CHANNEL__;
    const patched = globalThis.fetch;
    const call = async () => {
        const { status } = await patched(DATA);
        // The pair it renewed, if any, reaches the other tab before the next request.
        await settle();
        return status;
    };
    const opened = { store, sessions, call, channel };
    tabs.push(opened);
    await settle();
    return opened;
}

/** Two tabs signed in on a device, the server healthy. */
async function twoTabs(): Promise<[Tab, Tab]> {
    idb._db.set(BASE, { baseUrl: BASE, refreshToken: server.seed().refresh_token });
    return [await tab(), await tab()];
}

/** The renewals `run` made. */
async function renewalsOf(run: () => Promise<unknown>): Promise<number> {
    const before = server.renewals;
    await run();
    return server.renewals - before;
}

beforeEach(() => {
    idb = makeIDBDouble();
    server = makePairServer({
        loginUrl: LOGIN,
        refreshUrl: REFRESH,
        revokeUrl: REVOKE,
        dataUrl: DATA,
        delayMs: 1,
    });
    refusesAll = false;
    raw = vi.fn(async (url: string, init?: RequestInit) =>
        url === DATA && refusesAll
            ? new Response("", { status: 401 })
            : server.fetch(url, init as Parameters<typeof server.fetch>[1])
    );
    vi.stubGlobal("indexedDB", idb);
    vi.stubGlobal("BroadcastChannel", NodeBroadcastChannel);
    Object.defineProperty(globalThis.navigator, "locks", {
        value: makeLocksDouble(),
        configurable: true,
    });
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
});

afterEach(async () => {
    for (const opened of tabs.splice(0)) opened.channel?.close();
    (await import("../session-resume.js")).disarmSessionResume();
    (await import("../renewal-retry.js")).disarmRenewalRetry();
    delete (globalThis.navigator as { locks?: unknown }).locks;
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.useRealTimers();
    expect(server.replays).toBe(0);
});

describe("un serveur qui renouvelle et refuse tout jeton, vu de deux onglets", () => {
    it("🛑 chaque onglet renouvelle une fois par fenêtre, si souvent qu'ils demandent", async () => {
        const [a, b] = await twoTabs();
        refusesAll = true;
        const made = await renewalsOf(async () => {
            for (let round = 0; round < 5; round++) {
                expect(await a.call()).toBe(401);
                expect(await b.call()).toBe(401);
            }
        });
        expect(made).toBe(2);
    });

    it("témoin : un onglet seul renouvelle une fois", async () => {
        const [a] = await twoTabs();
        refusesAll = true;
        const made = await renewalsOf(async () => {
            for (let round = 0; round < 5; round++) await a.call();
        });
        expect(made).toBe(1);
    });

    it("la session est gardée, et l'onglet suspendu sert la paire de l'autre dès que le serveur se répare", async () => {
        const [a, b] = await twoTabs();
        refusesAll = true;
        await a.call();
        await b.call();
        refusesAll = false;
        // Held, A renews nothing: what it presents is the pair B renewed after it.
        expect(await renewalsOf(async () => expect(await a.call()).toBe(200))).toBe(0);
        expect(idb._db.get(BASE)?.refreshToken).toBe(server.lastIssued());
    });

    it("🛑 la suspension passe avec sa fenêtre, paire reçue ou pas", async () => {
        const [a, b] = await twoTabs();
        refusesAll = true;
        await a.call();
        await b.call();
        expect(await renewalsOf(a.call)).toBe(0);
        const now = Date.now();
        vi.spyOn(Date, "now").mockImplementation(() => now + EXCHANGE_TIMEOUT_MS + 1);
        expect(await renewalsOf(a.call)).toBe(1);
    });

    it("contre-épreuve : une paire reçue lève bien la pause d'une PANNE", async () => {
        const [a, b] = await twoTabs();
        server.overrides.set(REFRESH, { status: 503 });
        expect(await renewalsOf(() => a.store.forceRefresh(BASE))).toBe(1);
        // The pause holds: nothing is asked.
        expect(await renewalsOf(() => a.store.forceRefresh(BASE))).toBe(0);
        server.overrides.delete(REFRESH);
        expect(await b.store.forceRefresh(BASE)).toMatchObject({ verdict: "renewed" });
        await settle();
        expect(await renewalsOf(() => a.store.forceRefresh(BASE))).toBe(1);
    });

    it("🛑 une connexion faite dans l'autre onglet lève la suspension : c'est une autre session", async () => {
        const [a, b] = await twoTabs();
        refusesAll = true;
        await a.call();
        expect(await renewalsOf(a.call)).toBe(0);
        const fresh = server.seed();
        await b.sessions.establish(BASE, {
            accessToken: fresh.access_token,
            expiresIn: fresh.expires_in,
            refreshToken: fresh.refresh_token,
        });
        await settle();
        expect(a.store.getTokenSync(BASE)).toBe(fresh.access_token);
        expect(await renewalsOf(a.call)).toBe(1);
    });

    it.each([
        ["une connexion dans CET onglet", "establish"],
        ["une déconnexion puis une connexion dans l'autre", "reopen"],
    ] as const)("contre-épreuve : %s lève la suspension", async (_label, how) => {
        const [a, b] = await twoTabs();
        refusesAll = true;
        await a.call();
        expect(await renewalsOf(a.call)).toBe(0);
        if (how === "reopen") await b.sessions.end(BASE, undefined, () => undefined);
        await settle();
        const fresh = server.seed();
        await (how === "establish" ? a : b).sessions.establish(BASE, {
            accessToken: fresh.access_token,
            expiresIn: fresh.expires_in,
            refreshToken: fresh.refresh_token,
        });
        await settle();
        expect(await renewalsOf(a.call)).toBe(1);
    });
});
