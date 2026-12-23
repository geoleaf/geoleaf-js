/**
 * `auth.sharedSession: "notify"` — a signed-out tab is TOLD that another tab signed in, and takes
 * nothing: neither the token on the channel, nor the session in the database.
 *
 * 🛑 **BOTH, OR NEITHER MEANS ANYTHING.** Refusing the channel alone left the database: the first
 * request of the public tab read the refresh token the other tab had stored, renewed with it, and
 * held a token all the same. The motive is a page that runs a third-party script while signed out:
 * that page must not hold a token until it is reloaded.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { BroadcastChannel as NodeBroadcastChannel } from "node:worker_threads";
import { makeIDBDouble } from "./helpers/idb-double.js";
import { makeLocksDouble } from "./helpers/locks-double.js";
import { makePairServer } from "./helpers/pair-server.js";
import type { ConnectorConfig } from "../config.js";

const BASE = "https://api.example.com";
const LOGIN = `${BASE}/auth/token`;
const REFRESH = `${BASE}/auth/refresh`;
const REVOKE = `${BASE}/auth/revoke`;
const DATA = `${BASE}/data`;
const PROBE = `${BASE}/health`;

type Auth = Partial<NonNullable<ConnectorConfig["auth"]>>;
const config = (auth: Auth = {}): ConnectorConfig => ({
    baseUrl: BASE,
    auth: {
        contract: "pair",
        endpoint: LOGIN,
        refreshEndpoint: REFRESH,
        revokeEndpoint: REVOKE,
        requireSession: false,
        ...auth,
    },
});
const NOTIFY: Auth = { sharedSession: "notify" };
const PAIR = { accessToken: "at-in", expiresIn: 3600, refreshToken: "rt-in" };

interface Tab {
    api: typeof import("../connector-api.js");
    store: (typeof import("../token-store.js"))["TokenStore"];
    sessions: (typeof import("../pair-session.js"))["PairSessions"];
    fetch: typeof fetch;
    channel: BroadcastChannel | undefined;
}

type ChannelHost = { __GEOLEAF_CONNECTOR_PAIR_CHANNEL__?: BroadcastChannel };

/** The pair another tab shares, as its message carries it. */
const shared = (sid: string) => ({
    type: "renewed",
    baseUrl: BASE,
    sid,
    token: "at-early",
    expiresAt: Date.now() + 3_600_000,
    renewAt: Date.now() + 3_000_000,
});

const settle = (ms = 20) => new Promise<void>((resolve) => setTimeout(resolve, ms));

let idb: ReturnType<typeof makeIDBDouble>;
let server: ReturnType<typeof makePairServer>;
let raw: ReturnType<typeof vi.fn>;
let available: number;
let died: unknown[];
let signedOut: number;
const tabs: Tab[] = [];
const onAvailable = (): void => void (available += 1);
const onDied = (e: Event): void => void died.push((e as CustomEvent).detail);
const onSignedOut = (): void => void (signedOut += 1);

/** Opens a tab and configures it: its own module graph, its own patched `fetch`. */
async function tab(auth: Auth = {}): Promise<Tab> {
    vi.resetModules();
    vi.stubGlobal("fetch", raw);
    const api = await import("../connector-api.js");
    const store = (await import("../token-store.js")).TokenStore;
    const sessions = (await import("../pair-session.js")).PairSessions;
    await api.configure(config(auth));
    const host = globalThis as ChannelHost;
    const channel = host.__GEOLEAF_CONNECTOR_PAIR_CHANNEL__;
    delete host.__GEOLEAF_CONNECTOR_PAIR_CHANNEL__;
    const opened = { api, store, sessions, fetch: globalThis.fetch, channel };
    tabs.push(opened);
    return opened;
}

/** The `Authorization` a request of `opened` left with. */
async function sentBearer(opened: Tab): Promise<string | null> {
    raw.mockClear();
    await opened.fetch(DATA);
    const call = raw.mock.calls.find(([url]) => url === DATA) as [string, RequestInit] | undefined;
    return new Headers(call?.[1]?.headers).get("Authorization");
}

beforeEach(() => {
    idb = makeIDBDouble();
    server = makePairServer({
        loginUrl: LOGIN,
        refreshUrl: REFRESH,
        revokeUrl: REVOKE,
        dataUrl: DATA,
        probeUrl: PROBE,
    });
    raw = vi.fn(server.fetch);
    available = 0;
    died = [];
    signedOut = 0;
    vi.stubGlobal("indexedDB", idb);
    vi.stubGlobal("BroadcastChannel", NodeBroadcastChannel);
    Object.defineProperty(globalThis.navigator, "locks", {
        value: makeLocksDouble(),
        configurable: true,
    });
    document.addEventListener("geoleaf:connector:session-available", onAvailable);
    document.addEventListener("geoleaf:connector:auth-error", onDied);
    document.addEventListener("geoleaf:connector:signed-out", onSignedOut);
});

afterEach(async () => {
    document.removeEventListener("geoleaf:connector:session-available", onAvailable);
    document.removeEventListener("geoleaf:connector:auth-error", onDied);
    document.removeEventListener("geoleaf:connector:signed-out", onSignedOut);
    for (const opened of tabs.splice(0)) opened.channel?.close();
    (await import("../session-resume.js")).disarmSessionResume();
    delete (globalThis.navigator as { locks?: unknown }).locks;
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    expect(server.replays).toBe(0);
});

describe("un onglet public, et une connexion dans un autre", () => {
    it("🛑 prévenu une fois, il ne prend rien — ni du canal, ni de la base", async () => {
        const pub = await tab(NOTIFY);
        const other = await tab();
        await other.sessions.establish(BASE, PAIR);
        server.adopt("rt-in");
        await settle();
        expect(await other.store.forceRefresh(BASE)).toMatchObject({ verdict: "renewed" });
        await settle();
        expect(available).toBe(1);
        expect(pub.store.getTokenSync(BASE)).toBeNull();
        const renewals = server.renewals;
        expect(await sentBearer(pub)).toBeNull();
        expect(await pub.store.forceRefresh(BASE, { bypassPause: true })).toEqual({
            verdict: "absent",
        });
        expect(await pub.store.resolveSession(BASE)).toEqual({ token: null, verdict: "absent" });
        expect(server.renewals).toBe(renewals);
    });

    it("témoin : par défaut, l'onglet public adopte", async () => {
        const pub = await tab();
        const other = await tab();
        await other.sessions.establish(BASE, PAIR);
        await settle();
        expect(pub.store.getTokenSync(BASE)).toBe("at-in");
        expect(available).toBe(0);
    });

    it("🛑 une instance createConnector() de la page ne contourne pas la mise à l'écart", async () => {
        const pub = await tab(NOTIFY);
        const other = await tab();
        await other.sessions.establish(BASE, PAIR);
        await settle();
        const instance = pub.api.createConnector(config());
        expect(await instance.getTokenAsync()).toBeNull();
        expect(instance.getTokenSync()).toBeNull();
    });

    it("🛑 getSession() et le pré-vol disent absent", async () => {
        const pub = await tab(NOTIFY);
        const other = await tab();
        await other.sessions.establish(BASE, PAIR);
        await settle();
        expect(await pub.api.getSession()).toEqual({
            state: "absent",
            expiresAt: null,
            subject: null,
        });
        expect(await other.api.getSession()).toMatchObject({ state: "valid" });
    });

    it("🛑 un rechargement rejoint la session", async () => {
        const pub = await tab(NOTIFY);
        const other = await tab();
        await other.sessions.establish(BASE, PAIR);
        server.adopt("rt-in");
        await settle();
        pub.channel?.close();
        const reloaded = await tab(NOTIFY);
        expect(await reloaded.api.getSession()).toMatchObject({ state: "valid" });
        expect(await sentBearer(reloaded)).toMatch(/^Bearer /);
    });

    it("🛑 un message arrivé PENDANT le démarrage n'est pas adopté, et est annoncé ensuite", async () => {
        vi.resetModules();
        vi.stubGlobal("fetch", raw);
        const api = await import("../connector-api.js");
        const store = (await import("../token-store.js")).TokenStore;
        const pending = api.configure(config(NOTIFY));
        const host = globalThis as ChannelHost;
        host.__GEOLEAF_CONNECTOR_PAIR_CHANNEL__?.onmessage?.({
            data: shared("s"),
        } as MessageEvent);
        expect(store.getTokenSync(BASE)).toBeNull();
        await pending;
        expect(store.getTokenSync(BASE)).toBeNull();
        expect(available).toBe(1);
        host.__GEOLEAF_CONNECTOR_PAIR_CHANNEL__?.close();
        delete host.__GEOLEAF_CONNECTOR_PAIR_CHANNEL__;
    });

    it("🛑 la fin de la session de l'autre n'annonce rien ici : il n'en avait pas", async () => {
        const pub = await tab(NOTIFY);
        const other = await tab();
        await other.sessions.establish(BASE, PAIR);
        await settle();
        died = [];
        await other.store.forceRefresh(BASE);
        await settle();
        // One announce: the tab whose session ended.
        expect(died).toHaveLength(1);
        expect(pub.store.getTokenSync(BASE)).toBeNull();
        // A later sign-in is a new episode, and is announced again.
        const before = available;
        await other.sessions.establish(BASE, { ...PAIR, refreshToken: "rt-again" });
        await settle();
        expect(available).toBe(before + 1);
    });
});

describe("un onglet connecté reste un onglet comme les autres", () => {
    it("🛑 il se connecte lui-même : la mise à l'écart est levée, les paires des autres l'atteignent", async () => {
        const pub = await tab(NOTIFY);
        const other = await tab();
        await pub.sessions.establish(BASE, PAIR);
        server.adopt("rt-in");
        expect(pub.store.getTokenSync(BASE)).toBe("at-in");
        await settle();
        await other.store.forceRefresh(BASE);
        await settle();
        expect(pub.store.getTokenSync(BASE)).toBe(other.store.getTokenSync(BASE));
        expect(available).toBe(0);
    });

    it("🛑 une session stockée au démarrage : il est dedans", async () => {
        idb._db.set(BASE, { baseUrl: BASE, refreshToken: server.seed().refresh_token });
        const opened = await tab(NOTIFY);
        expect(await sentBearer(opened)).toMatch(/^Bearer /);
        expect(available).toBe(0);
    });

    it("🛑 stockée mais injoignable : il est dedans, et le renouvellement qui revient sert", async () => {
        vi.spyOn(console, "warn").mockImplementation(() => undefined);
        idb._db.set(BASE, { baseUrl: BASE, refreshToken: server.seed().refresh_token });
        server.fates.push(503);
        const opened = await tab(NOTIFY);
        expect(await opened.store.forceRefresh(BASE, { bypassPause: true })).toMatchObject({
            verdict: "renewed",
        });
    });

    it.each([
        ["sa déconnexion", async (t: Tab) => t.api.logout()],
        [
            "la fin de sa session",
            async (t: Tab) => {
                server.fates.push("lose");
                await t.store.forceRefresh(BASE);
            },
        ],
    ] as const)("🛑 %s le remet à l'écart", async (_label, leave) => {
        const pub = await tab(NOTIFY);
        const other = await tab();
        await pub.sessions.establish(BASE, PAIR);
        server.adopt("rt-in");
        await settle();
        await leave(pub);
        await settle();
        await other.sessions.establish(BASE, { ...PAIR, refreshToken: "rt-other" });
        await settle();
        expect(pub.store.getTokenSync(BASE)).toBeNull();
        expect(await sentBearer(pub)).toBeNull();
        expect(available).toBe(1);
    });

    it("🛑 la déconnexion d'un AUTRE onglet le remet à l'écart, et l'annonce", async () => {
        const pub = await tab(NOTIFY);
        const other = await tab();
        await pub.sessions.establish(BASE, PAIR);
        await settle();
        await other.api.logout();
        await settle();
        expect(signedOut).toBe(2);
        await other.sessions.establish(BASE, { ...PAIR, refreshToken: "rt-other" });
        await settle();
        expect(await sentBearer(pub)).toBeNull();
        expect(available).toBe(1);
    });
});

describe("les bords", () => {
    it("🛑 un second configure() dans la même page reste à l'écart", async () => {
        const pub = await tab(NOTIFY);
        const other = await tab();
        await other.sessions.establish(BASE, PAIR);
        server.adopt("rt-in");
        await settle();
        vi.stubGlobal("fetch", pub.fetch);
        await pub.api.configure(config(NOTIFY));
        expect(await pub.api.getSession()).toEqual({
            state: "absent",
            expiresAt: null,
            subject: null,
        });
        expect(server.renewals).toBe(0);
        expect(available).toBe(1);
    });

    it("🛑 une connexion faite PENDANT le démarrage tient, quoi que la lecture ait trouvé", async () => {
        vi.resetModules();
        vi.stubGlobal("fetch", raw);
        const api = await import("../connector-api.js");
        const { PairSessions } = await import("../pair-session.js");
        const { isAside, concludeStanding, startStanding } = await import("../session-aside.js");
        startStanding(BASE, true);
        await PairSessions.establish(BASE, PAIR);
        concludeStanding(BASE, false);
        expect(isAside(BASE)).toBe(false);
        expect(api.isConfigured()).toBe(false);
    });

    it("🛑 un renouvellement EN VOL pendant la déconnexion : c'est le jeton neuf qui est révoqué, et l'onglet ne le tient pas", async () => {
        const pub = await tab(NOTIFY);
        await pub.sessions.establish(BASE, PAIR);
        server.adopt("rt-in");
        server.hold();
        const renewal = pub.store.forceRefresh(BASE);
        await settle();
        const out = pub.api.logout();
        await settle();
        expect(await pub.store.resolveSession(BASE)).toEqual({ token: null, verdict: "absent" });
        server.release();
        expect(await renewal).toEqual({ verdict: "superseded" });
        await out;
        expect(pub.store.getTokenSync(BASE)).toBeNull();
        expect(idb._db.has(BASE)).toBe(false);
        expect(server.revoked).toEqual([server.lastIssued()]);
        expect(available).toBe(0);
    });

    it("🛑 un renouvellement EN FILE derrière le verrou, déconnecté entre-temps, n'est pas envoyé", async () => {
        const pub = await tab(NOTIFY);
        const other = await tab();
        await pub.sessions.establish(BASE, PAIR);
        server.adopt("rt-in");
        await settle();
        server.hold();
        const first = other.store.forceRefresh(BASE);
        await settle();
        const queued = pub.store.forceRefresh(BASE);
        await settle();
        const out = pub.api.logout();
        server.release();
        await first;
        expect(await queued).toEqual({ verdict: "absent" });
        await out;
        expect(server.renewals).toBe(1);
        // The pair the other tab shared is the session this one was leaving: not news.
        expect(available).toBe(0);
        expect(pub.store.getTokenSync(BASE)).toBeNull();
    });

    it("🛑 à l'écart, forcer un renouvellement n'atteint ni la base ni le réseau", async () => {
        server.probe = "ok";
        const pub = await tab({ ...NOTIFY, probeEndpoint: PROBE });
        const other = await tab();
        await other.sessions.establish(BASE, PAIR);
        await settle();
        await pub.store.forceRefresh(BASE, { bypassPause: true });
        expect(server.probes).toHaveLength(0);
    });

    it("🛑 la paire de la session QU'IL QUITTE, reçue pendant qu'il attend le verrou, n'est pas une nouvelle", async () => {
        const pub = await tab(NOTIFY);
        await pub.sessions.establish(BASE, PAIR);
        server.adopt("rt-in");
        const sid = (idb._db.get(BASE) as { sessionId: string }).sessionId;
        server.hold();
        void pub.store.forceRefresh(BASE);
        await settle();
        const out = pub.api.logout();
        pub.channel?.onmessage?.({ data: shared(sid) } as MessageEvent);
        expect(available).toBe(0);
        server.release();
        await out;
        expect(pub.store.getTokenSync(BASE)).toBeNull();
    });

    it.each([
        ["trouvée", []],
        ["stockée mais injoignable", [503]],
    ] as const)(
        "🛑 une session %s au démarrage n'est pas « ouverte ailleurs », même annoncée pendant",
        async (_label, fates) => {
            vi.spyOn(console, "warn").mockImplementation(() => undefined);
            server.fates.push(...fates);
            idb._db.set(BASE, { baseUrl: BASE, refreshToken: server.seed().refresh_token });
            vi.resetModules();
            vi.stubGlobal("fetch", raw);
            const api = await import("../connector-api.js");
            const pending = api.configure(config(NOTIFY));
            const host = globalThis as ChannelHost;
            host.__GEOLEAF_CONNECTOR_PAIR_CHANNEL__?.onmessage?.({
                data: shared("s"),
            } as MessageEvent);
            await pending;
            expect(await api.getSession()).toMatchObject({ state: "valid" });
            expect(available).toBe(0);
            host.__GEOLEAF_CONNECTOR_PAIR_CHANNEL__?.close();
            delete host.__GEOLEAF_CONNECTOR_PAIR_CHANNEL__;
        }
    );

    it("🛑 un message malformé n'annonce rien", async () => {
        const pub = await tab(NOTIFY);
        pub.channel?.onmessage?.({ data: { type: "renewed", baseUrl: BASE } } as MessageEvent);
        expect(available).toBe(0);
    });
});

describe("la configuration", () => {
    it("🛑 un configure() sans le réglage lève la mise à l'écart", async () => {
        const pub = await tab(NOTIFY);
        const other = await tab();
        await other.sessions.establish(BASE, PAIR);
        server.adopt("rt-in");
        await settle();
        vi.stubGlobal("fetch", pub.fetch);
        await pub.api.configure(config());
        expect(await pub.api.getSession()).toMatchObject({ state: "valid" });
    });

    it("🛑 est refusée sous le contrat token, et hors de ses deux valeurs", async () => {
        const { validateConfig, ConfigError } = await import("../config.js");
        const token = { baseUrl: BASE, auth: { endpoint: LOGIN, sharedSession: "notify" } };
        expect(() => validateConfig(token as ConnectorConfig)).toThrow(ConfigError);
        expect(() => validateConfig(config({ sharedSession: "no" as never }))).toThrow(ConfigError);
        expect(() => validateConfig(config({ sharedSession: "adopt" }))).not.toThrow();
    });
});
