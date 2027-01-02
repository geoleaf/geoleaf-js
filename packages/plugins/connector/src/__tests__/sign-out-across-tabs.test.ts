/**
 * sign-out-across-tabs.test.ts — a sign-out under the `"token"` contract, seen by TWO tabs.
 *
 * 🛑 **ONE DATABASE, AND EACH TAB ITS OWN MEMORY.** A sign-out erased the database and the memory
 * of the tab that made it. The other tab kept the token in memory, was told nothing — and the
 * first renewal it made stored a fresh token: the session the user had ended was back on the
 * device. Two things are judged here: the sign-out reaches the other tabs, and a renewed token is
 * written only if the DATABASE still holds the one it renews.
 *
 * Real store, API and channel; `fetch` and IndexedDB are doubled. A tab is a module graph of its
 * own (`vi.resetModules`) over the one database, as two tabs of an origin are.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { BroadcastChannel as NodeBroadcastChannel } from "node:worker_threads";
import { makeIDBDouble } from "./helpers/idb-double.js";
import type { ConnectorConfig } from "../config.js";

const BASE = "https://api.example.com";
const AUTH = `${BASE}/auth`;
const STORED = "eyJzdG9yZWQ.payload.sig";
const RENEWED = "eyJyZW5ld2Vk.payload.sig";
const HOUR = 3_600_000;

const CONFIG: ConnectorConfig = {
    baseUrl: BASE,
    auth: { endpoint: AUTH, requireSession: false },
};

interface Tab {
    api: typeof import("../connector-api.js");
    store: (typeof import("../token-store.js"))["TokenStore"];
    channel: typeof import("../sign-out-channel.js");
}

const settle = (ms = 30) => new Promise<void>((resolve) => setTimeout(resolve, ms));

let idb: ReturnType<typeof makeIDBDouble>;
/** Opens the answer of the renewal route — held back until called. */
let answerRenewal: () => void;
let renewals: number;
let signedOut: number;
let refreshed: number;
const tabs: Tab[] = [];
const onSignedOut = (): void => void (signedOut += 1);
const onRefreshed = (): void => void (refreshed += 1);

/** Opens a tab and configures it: its own module graph, over the shared database. */
async function tab(config: ConnectorConfig = CONFIG): Promise<Tab> {
    vi.resetModules();
    const api = await import("../connector-api.js");
    const store = (await import("../token-store.js")).TokenStore;
    const channel = await import("../sign-out-channel.js");
    await api.configure(config);
    const opened = { api, store, channel };
    tabs.push(opened);
    await settle();
    return opened;
}

beforeEach(() => {
    idb = makeIDBDouble();
    renewals = 0;
    signedOut = 0;
    refreshed = 0;
    let gate: Promise<void> = Promise.resolve();
    answerRenewal = () => undefined;
    const raw = vi.fn(async (input: RequestInfo | URL) => {
        if (String(input) !== `${AUTH}/refresh`) return new Response("{}", { status: 200 });
        renewals += 1;
        gate = new Promise<void>((resolve) => (answerRenewal = resolve));
        await gate;
        return new Response(JSON.stringify({ token: RENEWED, expiresIn: 3600 }), { status: 200 });
    });
    vi.stubGlobal("fetch", raw);
    vi.stubGlobal("indexedDB", idb);
    vi.stubGlobal("BroadcastChannel", NodeBroadcastChannel);
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    document.addEventListener("geoleaf:connector:signed-out", onSignedOut);
    document.addEventListener("geoleaf:connector:token-refreshed", onRefreshed);
    idb._db.set(BASE, { baseUrl: BASE, token: STORED, expiresAt: Date.now() + HOUR });
});

afterEach(async () => {
    document.removeEventListener("geoleaf:connector:signed-out", onSignedOut);
    document.removeEventListener("geoleaf:connector:token-refreshed", onRefreshed);
    for (const opened of tabs.splice(0)) opened.channel.disarmSignOutChannel();
    (await import("../fetch-interceptor.js")).uninstall();
    (await import("../session-resume.js")).disarmSessionResume();
    (await import("../renewal-retry.js")).disarmRenewalRetry();
    (await import("../account-pane.js")).withdrawAccount();
    delete (globalThis as Record<string, unknown>)["__GEOLEAF_WORKER_HEADERS_HOOK__"];
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe("« oublier cet appareil » — la part du connector", () => {
    it("🛑 le connector inscrit son étape, et elle met fin à la session", async () => {
        const steps = new Map<string, () => unknown>();
        vi.stubGlobal("GeoLeaf", {
            Storage: {
                registerForgetStep: (id: string, step: (() => unknown) | null) => {
                    if (step) steps.set(id, step);
                    else steps.delete(id);
                },
            },
        });
        const a = await tab();
        (await import("../forget-sessions.js")).registerForgetSessions();
        const b = await tab();
        const OTHER = "https://other.example.com";
        const c = await tab({
            ...CONFIG,
            baseUrl: OTHER,
            auth: { endpoint: `${OTHER}/auth`, requireSession: false },
        });
        await c.store.save(OTHER, "other-token", Date.now() + HOUR);

        const step = steps.get("connector");
        expect(step, "no step registered").toBeTypeOf("function");
        await step?.();
        await settle();

        expect(idb._db.has(BASE)).toBe(false);
        expect(a.store.getTokenSync(BASE)).toBeNull();
        expect(b.store.getTokenSync(BASE)).toBeNull();
        // A tab serving ANOTHER API of the device holds a session too.
        expect(idb._db.size).toBe(0);
        expect(c.store.getTokenSync(OTHER)).toBeNull();
    });
});

describe("une déconnexion sous le contrat « token », vue de deux onglets", () => {
    it("🛑 l'autre onglet ne garde pas le jeton, et le dit", async () => {
        const a = await tab();
        const b = await tab();
        expect(b.store.getTokenSync(BASE)).toBe(STORED);

        await a.api.logout();
        await settle();

        expect(idb._db.has(BASE)).toBe(false);
        expect(b.store.getTokenSync(BASE)).toBeNull();
        // Once by the tab that signed out, once by the one that was told.
        expect(signedOut).toBe(2);
        expect(await b.api.getSession()).toMatchObject({ state: "absent" });
    });

    it("🛑 un renouvellement en vol dans l'autre onglet ne ramène pas la session", async () => {
        // Without a channel — a tab frozen, or an old browser: the database alone must hold.
        vi.stubGlobal("BroadcastChannel", undefined);
        const a = await tab();
        const b = await tab();

        const flight = b.store.forceRefresh(BASE);
        await settle();
        expect(renewals).toBe(1);
        await a.api.logout();
        answerRenewal();

        expect(await flight).toEqual({ verdict: "superseded" });
        await settle();
        expect(idb._db.has(BASE)).toBe(false);
        expect(b.store.getTokenSync(BASE)).toBeNull();
        expect(refreshed).toBe(0);
    });

    it("un renouvellement que rien n'a contredit est écrit, et annoncé", async () => {
        const b = await tab();
        const flight = b.store.forceRefresh(BASE);
        await settle();
        answerRenewal();
        expect(await flight).toEqual({ verdict: "renewed", token: RENEWED });
        expect(idb._db.get(BASE)?.token).toBe(RENEWED);
        expect(b.store.getTokenSync(BASE)).toBe(RENEWED);
        expect(refreshed).toBe(1);
    });

    it("mode getToken : aucun canal n'est ouvert, l'hôte tient le jeton", async () => {
        const opened = vi.fn();
        vi.stubGlobal(
            "BroadcastChannel",
            class extends NodeBroadcastChannel {
                constructor(name: string) {
                    super(name);
                    opened(name);
                }
            }
        );
        const host = await tab({ baseUrl: BASE, getToken: () => "host-token" });
        await host.api.logout();
        expect(opened).not.toHaveBeenCalled();
        expect(signedOut).toBe(0);
    });
});

describe("saveIfCurrent — la base décide, pas la mémoire de l'onglet", () => {
    /** Two stores over the one database, both holding `STORED` in memory. */
    async function twoStores() {
        vi.resetModules();
        const a = (await import("../token-store.js")).TokenStore;
        vi.resetModules();
        const b = (await import("../token-store.js")).TokenStore;
        await a.load(BASE);
        await b.load(BASE);
        return { a, b };
    }

    it("🛑 effacée ailleurs : rien n'est écrit, la mémoire de l'onglet est vidée", async () => {
        const { a, b } = await twoStores();
        expect(await a.clear(BASE)).toBe(true);

        expect(await b.saveIfCurrent(BASE, STORED, RENEWED, Date.now() + HOUR)).toBe(false);
        expect(idb._db.has(BASE)).toBe(false);
        expect(b.getTokenSync(BASE)).toBeNull();
    });

    it("🛑 renouvelée ailleurs : le jeton de la base reste, et l'onglet le prend", async () => {
        const { a, b } = await twoStores();
        const theirs = "eyJ0aGVpcnM.payload.sig";
        expect(await a.saveIfCurrent(BASE, STORED, theirs, Date.now() + HOUR)).toBe(true);

        expect(await b.saveIfCurrent(BASE, STORED, RENEWED, Date.now() + HOUR)).toBe(false);
        expect(idb._db.get(BASE)?.token).toBe(theirs);
        expect(b.getTokenSync(BASE)).toBe(theirs);
    });

    it("une base illisible ne dit rien : la mémoire de l'onglet juge, comme avant", async () => {
        const { b } = await twoStores();
        idb._faults.transactionThrows = true;
        expect(await b.saveIfCurrent(BASE, STORED, RENEWED, Date.now() + HOUR)).toBe(true);
        expect(b.getTokenSync(BASE)).toBe(RENEWED);
    });
});
