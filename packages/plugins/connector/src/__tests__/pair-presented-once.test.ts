/**
 * The `"pair"` contract's promise — a refresh token is presented ONCE — against everything that
 * used to break it: an answer lost, a page reloaded in flight, two tabs without a lock.
 *
 * 🛑 **EVERY CASE ENDS ON `replays === 0`.** A server of this contract may revoke the whole family
 * of a token presented twice, and the user is then signed out everywhere. What the suite states in
 * exchange is WHEN a session ends: a token that may have been consumed is never presented again, and
 * the host is told why.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { BroadcastChannel as NodeBroadcastChannel } from "node:worker_threads";
import { makeIDBDouble } from "./helpers/idb-double.js";
import { makeLocksDouble } from "./helpers/locks-double.js";
import { makePairServer } from "./helpers/pair-server.js";
import type { PairServerOptions } from "./helpers/pair-server.js";

type Store = (typeof import("../token-store.js"))["TokenStore"];
type Sessions = (typeof import("../pair-session.js"))["PairSessions"];
type Options = Parameters<Sessions["renewal"]>[0];

const BASE = "https://api.example.com";
const LOGIN = `${BASE}/auth/token`;
const REFRESH = `${BASE}/auth/refresh`;
const REVOKE = `${BASE}/auth/revoke`;
const PROBE = `${BASE}/health`;

interface Tab {
    store: Store;
    sessions: Sessions;
    channel: BroadcastChannel | undefined;
}

type ChannelHost = { __GEOLEAF_CONNECTOR_PAIR_CHANNEL__?: BroadcastChannel };

const settle = (ms = 20) => new Promise<void>((resolve) => setTimeout(resolve, ms));

let idb: ReturnType<typeof makeIDBDouble>;
let locks: ReturnType<typeof makeLocksDouble>;
let server: ReturnType<typeof makePairServer>;
let died: Record<string, unknown>[];
let signedOut: number;
const tabs: Tab[] = [];

/**
 * The device's wall clock, FROZEN for every case — time passes only where a case moves it.
 *
 * Every verdict here hangs on the age of a trace, `Date.now() - presentedAt`, and a host clock
 * may step back in the middle of an exchange (an NTP or virtual-machine time sync): the age turns
 * negative, which counts as « interval exceeded », and a case inside the tolerance saw its session
 * end. Read from the host, that age was a property of the machine, not of the case.
 */
let wallClock: number;

function install(value: unknown): void {
    Object.defineProperty(globalThis.navigator, "locks", { value, configurable: true });
}

function serve(options: Partial<PairServerOptions> = {}): void {
    server = makePairServer({
        loginUrl: LOGIN,
        refreshUrl: REFRESH,
        revokeUrl: REVOKE,
        probeUrl: PROBE,
        ...options,
    });
    vi.stubGlobal("fetch", vi.fn(server.fetch));
}

/** Opens a tab: its own module graph, over the device's database. */
async function tab(options: Partial<Options> = {}): Promise<Tab> {
    vi.resetModules();
    const store = (await import("../token-store.js")).TokenStore;
    const sessions = (await import("../pair-session.js")).PairSessions;
    store._setRefreshFn(sessions.renewal({ refreshUrl: REFRESH, ...options }));
    sessions.armChannel(BASE);
    const host = globalThis as ChannelHost;
    const channel = host.__GEOLEAF_CONNECTOR_PAIR_CHANNEL__;
    delete host.__GEOLEAF_CONNECTOR_PAIR_CHANNEL__;
    const opened = { store, sessions, channel };
    tabs.push(opened);
    return opened;
}

/** A device that signed in before this page loaded. */
function seedDevice(): string {
    const token = server.seed().refresh_token;
    idb._db.set(BASE, { baseUrl: BASE, refreshToken: token });
    return token;
}

const onDied = (e: Event): void => void died.push((e as CustomEvent).detail);
const onSignedOut = (): void => void (signedOut += 1);

beforeEach(() => {
    wallClock = Date.now();
    vi.spyOn(Date, "now").mockImplementation(() => wallClock);
    idb = makeIDBDouble();
    locks = makeLocksDouble();
    died = [];
    signedOut = 0;
    vi.stubGlobal("indexedDB", idb);
    vi.stubGlobal("BroadcastChannel", NodeBroadcastChannel);
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    install(locks);
    serve();
    document.addEventListener("geoleaf:connector:auth-error", onDied);
    document.addEventListener("geoleaf:connector:signed-out", onSignedOut);
});

afterEach(() => {
    document.removeEventListener("geoleaf:connector:auth-error", onDied);
    document.removeEventListener("geoleaf:connector:signed-out", onSignedOut);
    for (const opened of tabs.splice(0)) opened.channel?.close();
    delete (globalThis.navigator as { locks?: unknown }).locks;
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    expect(server.replays, "un jeton consommé a été représenté").toBe(0);
});

describe("une réponse perdue", () => {
    it.each([
        ["connexion coupée avant la réponse", "lose"],
        ["corps coupé après les en-têtes", "cut"],
        ["502 d'un intermédiaire", 502],
        ["504 d'un intermédiaire", 504],
    ] as const)("🛑 %s : fin de session, motif « responseLost »", async (_label, fate) => {
        seedDevice();
        const { store } = await tab();
        server.fates.push(fate);

        expect(await store.resolveSession(BASE)).toMatchObject({ token: null, verdict: "refused" });

        expect(died).toEqual([expect.objectContaining({ baseUrl: BASE, cause: "responseLost" })]);
        expect(idb._db.has(BASE)).toBe(false);
        expect(await store.forceRefresh(BASE, { bypassPause: true })).toEqual({
            verdict: "absent",
        });
    });

    it("🛑 une page qui part ne conclut rien : la trace reste, la page suivante dira la fin", async () => {
        // Under WebKit, a renewal in flight is aborted when the page unloads, and the leaving
        // page still ran its handler: it ended the session — erased from the database — and
        // announced it to nobody. The next page found no session, and said nothing.
        seedDevice();
        const { store } = await tab();
        server.fates.push("lose");
        window.dispatchEvent(new Event("pagehide"));

        expect(await store.resolveSession(BASE)).toEqual({ token: null, verdict: "unavailable" });

        expect(died).toEqual([]);
        expect(idb._db.get(BASE)?.presentedAt).toBeTypeOf("number");
        const next = await tab();
        expect(await next.store.forceRefresh(BASE, { bypassPause: true })).toMatchObject({
            verdict: "refused",
            cause: "responseLost",
        });
        expect(died).toEqual([expect.objectContaining({ cause: "responseLost" })]);
    });

    it("🛑 un délai dépassé de même — le serveur a pu consommer le jeton", async () => {
        vi.useFakeTimers();
        seedDevice();
        const { store } = await tab();
        server.fates.push("hang");
        const pending = store.resolveSession(BASE);
        await vi.advanceTimersByTimeAsync(16_000);
        expect(await pending).toMatchObject({ verdict: "refused" });
        expect(died).toMatchObject([{ cause: "responseLost" }]);
    });

    it("🛑 un rechargement pendant l'échange : la page suivante ne représente pas le jeton", async () => {
        seedDevice();
        const first = await tab();
        server.fates.push("hang");
        void first.store.resolveSession(BASE);
        await vi.waitFor(() => expect(server.renewals).toBe(1));
        // The page is gone: its lock with it, and whatever it was waiting for.
        first.channel?.close();
        install(makeLocksDouble());

        const next = await tab();
        expect(await next.store.resolveSession(BASE)).toMatchObject({ verdict: "refused" });
        expect(server.renewals).toBe(1);
        expect(died).toMatchObject([{ cause: "responseLost" }]);
        expect(idb._db.has(BASE)).toBe(false);
    });

    it("🛑 la trace est en base AVANT que la requête ne parte", async () => {
        seedDevice();
        const { store } = await tab();
        let marked: unknown = "never observed";
        server.onRenewal = () => (marked = idb._db.get(BASE)?.presentedAt);
        await store.resolveSession(BASE);
        expect(marked).toBeTypeOf("number");
        // And the pair that comes back carries none.
        expect(idb._db.get(BASE)).not.toHaveProperty("presentedAt");
    });

    it("🛑 une trace qui ne s'écrit pas : rien n'est envoyé, la session est gardée", async () => {
        seedDevice();
        const { store } = await tab();
        const put = vi.spyOn(idb._db, "set").mockImplementation(() => {
            throw new Error("QuotaExceededError");
        });
        expect(await store.resolveSession(BASE)).toEqual({ token: null, verdict: "unavailable" });
        put.mockRestore();
        expect(server.renewals).toBe(0);
        expect(idb._db.get(BASE)?.refreshToken).toBe("rt-1");
        expect(died).toEqual([]);
    });
});

describe("une base illisible n'est pas une session fermée", () => {
    it("🛑 base illisible pendant un renouvellement : ni signed-out, ni session perdue", async () => {
        // `idbGet` answers `null` for « no session » and for « cannot read » alike: the renewal
        // read the second as a sign-out by another tab, emitted `signed-out` and dropped the
        // session it held in memory. `signed-out` means closed on purpose.
        seedDevice();
        const { store } = await tab();
        expect((await store.resolveSession(BASE)).token).toBeTruthy();
        const held = store.getTokenSync(BASE);
        expect(held).not.toBeNull();

        idb._faults.requestFails = true;
        const outcome = await store.forceRefresh(BASE, { bypassPause: true });
        idb._faults.requestFails = false;

        expect(outcome).toMatchObject({ verdict: "unavailable" });
        expect(signedOut).toBe(0);
        expect(died).toEqual([]);
        expect(store.getTokenSync(BASE)).toBe(held);
    });
});

describe("ce qui n'est pas parti garde la session", () => {
    it.each([408, 429, 500, 503])(
        "un %i : le serveur a répondu sans prendre le jeton — trace levée, session gardée",
        async (status) => {
            seedDevice();
            const { store } = await tab();
            server.fates.push(status);
            expect(await store.resolveSession(BASE)).toEqual({
                token: null,
                verdict: "unavailable",
            });
            expect(idb._db.get(BASE)).toEqual({ baseUrl: BASE, refreshToken: "rt-1" });
            expect(died).toEqual([]);
            expect(await store.forceRefresh(BASE, { bypassPause: true })).toMatchObject({
                verdict: "renewed",
            });
        }
    );

    it("🛑 hors ligne : aucun envoi, aucune trace, session gardée", async () => {
        seedDevice();
        const { store } = await tab();
        vi.spyOn(globalThis.navigator, "onLine", "get").mockReturnValue(false);
        expect(await store.resolveSession(BASE)).toEqual({ token: null, verdict: "unavailable" });
        expect(server.renewals).toBe(0);
        expect(idb._db.get(BASE)).not.toHaveProperty("presentedAt");
        expect(died).toEqual([]);
    });

    it.each(["down", 502, 503, 504] as const)(
        "🛑 une sonde qui rend %s : rien n'est parti, session gardée",
        async (probe) => {
            seedDevice();
            const { store } = await tab({ probeUrl: PROBE });
            server.probe = probe;
            expect(await store.resolveSession(BASE)).toEqual({
                token: null,
                verdict: "unavailable",
            });
            expect(server.renewals).toBe(0);
            expect(idb._db.get(BASE)).not.toHaveProperty("presentedAt");
            server.probe = "ok";
            expect(await store.forceRefresh(BASE, { bypassPause: true })).toMatchObject({
                verdict: "renewed",
            });
        }
    );

    it.each(["ok", 401, 404, 405] as const)(
        "une sonde qui rend %s a atteint le serveur : le renouvellement part",
        async (probe) => {
            seedDevice();
            const { store } = await tab({ probeUrl: PROBE });
            server.probe = probe;
            expect(await store.resolveSession(BASE)).toEqual({ token: "at-2" });
        }
    );

    it("🛑 la sonde ne porte ni jeton ni corps, et précède le verrou", async () => {
        seedDevice();
        const { store } = await tab({ probeUrl: PROBE });
        server.probe = "down";
        await store.resolveSession(BASE);
        expect(server.probes).toEqual([{ method: "GET", bearer: null, body: null }]);
        expect(locks._requests).toBe(0);
    });

    it("sans session stockée, aucune sonde", async () => {
        const { store } = await tab({ probeUrl: PROBE });
        expect(await store.forceRefresh(BASE)).toEqual({ verdict: "absent" });
        expect(server.probes).toEqual([]);
    });
});

describe("la tolérance de rejeu déclarée — auth.reuseInterval", () => {
    const REUSE = { reuseMs: 10_000 };

    it("🛑 dans l'intervalle, une seule représentation immédiate sauve la session", async () => {
        serve({ graceMs: 10_000 });
        seedDevice();
        const { store } = await tab(REUSE);
        server.fates.push("lose");
        expect(await store.resolveSession(BASE)).toEqual({ token: "at-3" });
        expect(server.renewals).toBe(2);
        expect(died).toEqual([]);
        expect(idb._db.get(BASE)).toMatchObject({ refreshToken: "rt-3" });
        expect(idb._db.get(BASE)).not.toHaveProperty("presentedAt");
    });

    it("🛑 deux pertes : la session attend, puis finit sans rien envoyer passé l'intervalle", async () => {
        serve({ graceMs: 10_000 });
        seedDevice();
        const { store } = await tab(REUSE);
        server.fates.push("lose", "lose");
        expect(await store.resolveSession(BASE)).toEqual({ token: null, verdict: "unavailable" });
        expect(server.renewals).toBe(2);
        expect(died).toEqual([]);

        wallClock += 10_001;
        expect(await store.forceRefresh(BASE, { bypassPause: true })).toMatchObject({
            verdict: "refused",
            cause: "responseLost",
        });
        expect(server.renewals).toBe(2);
        expect(died).toMatchObject([{ cause: "responseLost" }]);
    });

    it("🛑 un 503 sur la REPRÉSENTATION ne lève pas la trace de la première", async () => {
        serve({ graceMs: 10_000 });
        seedDevice();
        const { store } = await tab(REUSE);
        server.fates.push("lose", 503);
        expect(await store.resolveSession(BASE)).toEqual({ token: null, verdict: "unavailable" });
        expect(idb._db.get(BASE)?.presentedAt).toBeTypeOf("number");

        wallClock += 10_001;
        expect(await store.forceRefresh(BASE, { bypassPause: true })).toMatchObject({
            cause: "responseLost",
        });
        expect(server.renewals).toBe(2);
    });

    it("🛑 sans navigator.locks, la trace d'un autre onglet en vol n'est pas représentée", async () => {
        // Without the device lock, a fresh trace may be another tab's renewal still in flight.
        // Within the tolerance, this tab presented the same token again — the double
        // presentation the contract forbids (« never present the same token »).
        install(undefined);
        serve({ graceMs: 10_000 });
        seedDevice();
        idb._db.set(BASE, { ...idb._db.get(BASE)!, presentedAt: Date.now() });
        const { store } = await tab(REUSE);

        expect(await store.forceRefresh(BASE, { bypassPause: true })).toEqual({
            verdict: "unavailable",
        });
        expect(server.renewals).toBe(0);
        expect(died).toEqual([]);
    });

    it("🛑 une horloge reculée vaut intervalle dépassé", async () => {
        seedDevice();
        idb._db.set(BASE, {
            baseUrl: BASE,
            refreshToken: "rt-1",
            presentedAt: Date.now() + 60_000,
        });
        const { store } = await tab(REUSE);
        expect(await store.resolveSession(BASE)).toMatchObject({ verdict: "refused" });
        expect(server.renewals).toBe(0);
    });

    it("un rechargement dans l'intervalle reprend la session", async () => {
        serve({ graceMs: 10_000 });
        seedDevice();
        const first = await tab(REUSE);
        server.fates.push("hang");
        void first.store.resolveSession(BASE);
        await vi.waitFor(() => expect(server.renewals).toBe(1));
        first.channel?.close();
        install(makeLocksDouble());
        const next = await tab(REUSE);
        expect(await next.store.resolveSession(BASE)).toEqual({ token: "at-3" });
        expect(died).toEqual([]);
    });
});

describe("sans navigator.locks — la transaction exclut seule la double présentation", () => {
    beforeEach(() => install(undefined));

    it("🛑 deux onglets qui renouvellent à la fois : un seul présente", async () => {
        seedDevice();
        const a = await tab();
        const b = await tab();
        a.channel?.close();
        b.channel?.close();
        await Promise.all([a.store.resolveSession(BASE), b.store.resolveSession(BASE)]);
        expect(server.renewals).toBe(1);
        expect(died).toEqual([]);
        expect(idb._db.get(BASE)?.refreshToken).toBe("rt-2");
    });

    it("🛑 une trace fraîche d'un autre onglet se lit « en vol », pas « perdue »", async () => {
        seedDevice();
        idb._db.set(BASE, { baseUrl: BASE, refreshToken: "rt-1", presentedAt: Date.now() - 2000 });
        const { store } = await tab();
        expect(await store.resolveSession(BASE)).toEqual({ token: null, verdict: "unavailable" });
        expect(died).toEqual([]);
        expect(idb._db.has(BASE)).toBe(true);
    });

    it("une trace plus vieille qu'un échange est une réponse perdue", async () => {
        seedDevice();
        idb._db.set(BASE, {
            baseUrl: BASE,
            refreshToken: "rt-1",
            presentedAt: Date.now() - 60_000,
        });
        const { store } = await tab();
        expect(await store.resolveSession(BASE)).toMatchObject({ verdict: "refused" });
        expect(server.renewals).toBe(0);
    });

    it("🛑 une connexion faite pendant le vol l'emporte sur un renouvellement qui aboutit", async () => {
        serve({ delayMs: 60 });
        seedDevice();
        const { store, sessions } = await tab();
        const pending = store.forceRefresh(BASE);
        await vi.waitFor(() => expect(server.renewals).toBe(1));
        await sessions.establish(BASE, {
            accessToken: "at-new",
            expiresIn: 3600,
            refreshToken: "rt-new",
        });
        expect(await pending).toEqual({ verdict: "superseded" });
        expect(idb._db.get(BASE)?.refreshToken).toBe("rt-new");
        expect(store.getTokenSync(BASE)).toBe("at-new");
    });

    it("🛑 une déconnexion faite pendant le vol ne laisse pas la session ressusciter", async () => {
        serve({ delayMs: 60 });
        seedDevice();
        const { store, sessions } = await tab();
        const pending = store.forceRefresh(BASE);
        await vi.waitFor(() => expect(server.renewals).toBe(1));
        await sessions.end(BASE, undefined, () => undefined);
        expect(await pending).toEqual({ verdict: "superseded" });
        expect(idb._db.has(BASE)).toBe(false);
        expect(store.getTokenSync(BASE)).toBeNull();
        expect(died).toEqual([]);
    });

    it("🛑 une connexion faite pendant le vol l'emporte sur la réponse perdue", async () => {
        seedDevice();
        const { store, sessions } = await tab();
        server.fates.push("hang");
        vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
        const pending = store.forceRefresh(BASE);
        await vi.advanceTimersByTimeAsync(50);
        await sessions.establish(BASE, {
            accessToken: "at-new",
            expiresIn: 3600,
            refreshToken: "rt-new",
        });
        await vi.advanceTimersByTimeAsync(16_000);
        expect(await pending).toEqual({ verdict: "superseded" });
        expect(idb._db.get(BASE)?.refreshToken).toBe("rt-new");
        expect(died).toEqual([]);
    });
});

describe("la fin d'une session, dite à tous les onglets", () => {
    it("🛑 un refus du serveur : effacée, annoncée une fois, avec son statut", async () => {
        idb._db.set(BASE, { baseUrl: BASE, refreshToken: "rt-unknown" });
        const { store } = await tab();
        const outcome = await store.forceRefresh(BASE);
        expect(outcome).toMatchObject({ verdict: "refused", cause: "refused", status: 401 });
        expect(died).toEqual([
            expect.objectContaining({ baseUrl: BASE, cause: "refused", status: 401 }),
        ]);
        expect(idb._db.has(BASE)).toBe(false);
        // The callers that still declare it dead find nothing left to declare.
        expect(await store.declareSessionDead(BASE, { presented: "rt-unknown" }, "again")).toBe(
            false
        );
        expect(died).toHaveLength(1);
    });

    it("🛑 le code que l'hôte lit dans le refus accompagne la fin de session", async () => {
        idb._db.set(BASE, { baseUrl: BASE, refreshToken: "rt-unknown" });
        const { store } = await tab({
            readRefusal: ({ body }) => ({ code: (body as { code?: string }).code }),
        });
        await store.forceRefresh(BASE);
        expect(died).toMatchObject([{ cause: "refused", status: 401, code: "token_unknown" }]);
    });

    it("🛑 l'autre onglet oublie sa mémoire et l'annonce, sans rien renouveler", async () => {
        seedDevice();
        const a = await tab();
        const b = await tab();
        await a.store.resolveSession(BASE);
        await settle();
        expect(b.store.getTokenSync(BASE)).toBe("at-2");
        server.fates.push("lose");
        await a.store.forceRefresh(BASE);
        await settle();
        expect(b.store.getTokenSync(BASE)).toBeNull();
        // One announce in each tab.
        expect(died).toHaveLength(2);
        expect(died.map((d) => d["cause"])).toEqual(["responseLost", "responseLost"]);
        expect(await b.store.forceRefresh(BASE)).toEqual({ verdict: "absent" });
        expect(died).toHaveLength(2);
        expect(signedOut).toBe(0);
    });

    it("🛑 un « renouvelé » arrivé après la déconnexion ne ressuscite rien", async () => {
        seedDevice();
        const { store, sessions, channel } = await tab();
        await store.resolveSession(BASE);
        const sid = idb._db.get(BASE)?.sessionId;
        await sessions.end(BASE, undefined, () => undefined);
        channel?.onmessage?.({
            data: {
                type: "renewed",
                baseUrl: BASE,
                sid,
                token: "at-late",
                expiresAt: Date.now() + 3_600_000,
                renewAt: Date.now() + 3_000_000,
            },
        } as MessageEvent);
        expect(store.getTokenSync(BASE)).toBeNull();
    });

    it("🛑 un « terminé » de l'ancienne session n'efface pas la nouvelle", async () => {
        seedDevice();
        const { store, sessions, channel } = await tab();
        await store.resolveSession(BASE);
        const old = idb._db.get(BASE)?.sessionId;
        await sessions.establish(BASE, {
            accessToken: "at-new",
            expiresIn: 3600,
            refreshToken: "rt-new",
        });
        for (const type of ["ended", "signed-out"]) {
            channel?.onmessage?.({
                data: { type, baseUrl: BASE, sid: old, cause: "refused", error: "x" },
            } as MessageEvent);
        }
        expect(store.getTokenSync(BASE)).toBe("at-new");
        expect(died).toEqual([]);
        expect(signedOut).toBe(0);
    });

    it("l'identifiant de session traverse les rotations, et change à la connexion", async () => {
        seedDevice();
        const { store, sessions } = await tab();
        await store.resolveSession(BASE);
        const first = idb._db.get(BASE)?.sessionId;
        expect(first).toBeTypeOf("string");
        await store.forceRefresh(BASE);
        expect(idb._db.get(BASE)?.sessionId).toBe(first);
        await sessions.establish(BASE, {
            accessToken: "a",
            expiresIn: 60,
            refreshToken: "r",
        });
        expect(idb._db.get(BASE)?.sessionId).not.toBe(first);
    });

    it("🛑 un onglet qui n'a pas entendu la fin l'apprend à sa lecture suivante — une fois", async () => {
        seedDevice();
        const { store } = await tab();
        await store.resolveSession(BASE);
        // Another tab ended the session; this one was frozen and heard nothing.
        idb._db.delete(BASE);
        expect(await store.forceRefresh(BASE)).toEqual({ verdict: "absent" });
        expect(store.getTokenSync(BASE)).toBeNull();
        expect(signedOut).toBe(1);
        await store.forceRefresh(BASE);
        expect(signedOut).toBe(1);
    });
});
