/**
 * What the host is TOLD of the session: why it ended, what it is now — and that it may start
 * without one. The real modules run; only the edges are doubled.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { makeIDBDouble } from "./helpers/idb-double.js";
import { makeLocksDouble } from "./helpers/locks-double.js";
import type { ConnectorConfig } from "../config.js";

const BASE = "https://api.example.com";
const DAY = 86_400_000;

type Auth = Partial<NonNullable<ConnectorConfig["auth"]>>;
const token = (auth: Auth = {}): ConnectorConfig => ({
    baseUrl: BASE,
    auth: { endpoint: `${BASE}/auth`, ...auth },
});
const pair = (auth: Auth = {}): ConnectorConfig =>
    token({
        contract: "pair",
        endpoint: `${BASE}/auth/token`,
        refreshEndpoint: `${BASE}/auth/refresh`,
        ...auth,
    });

let api: typeof import("../connector-api.js");
let store: (typeof import("../token-store.js"))["TokenStore"];
let idb: ReturnType<typeof makeIDBDouble>;
let refreshes: number;
/** What the renewal route answers. */
let renewal: () => Response;
let died: Record<string, unknown>[];
const onDied = (e: Event): void => void died.push((e as CustomEvent).detail);

const overlay = () => document.querySelector(".gc-overlay, .gc-mount");
const problem = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), {
        status,
        headers: { "Content-Type": "application/problem+json" },
    });
const tick = (ms = 20) => new Promise((resolve) => setTimeout(resolve, ms));

beforeEach(async () => {
    vi.resetModules();
    idb = makeIDBDouble();
    refreshes = 0;
    died = [];
    renewal = () => new Response("", { status: 401 });
    vi.stubGlobal("indexedDB", idb);
    vi.stubGlobal(
        "fetch",
        vi.fn(async (input: RequestInfo | URL) => {
            if (String(input).endsWith("/refresh")) {
                refreshes += 1;
                return renewal();
            }
            return new Response("{}", { status: 401 });
        })
    );
    Object.defineProperty(globalThis.navigator, "locks", {
        value: makeLocksDouble(),
        configurable: true,
    });
    document.addEventListener("geoleaf:connector:auth-error", onDied);
    store = (await import("../token-store.js")).TokenStore;
    api = await import("../connector-api.js");
});

afterEach(async () => {
    document.removeEventListener("geoleaf:connector:auth-error", onDied);
    (await import("../fetch-interceptor.js")).uninstall();
    (await import("../session-resume.js")).disarmSessionResume();
    (await import("../renewal-retry.js")).disarmRenewalRetry();
    (await import("../account-pane.js")).withdrawAccount();
    (await import("../pair-session.js")).PairSessions.disarmChannel();
    const host = globalThis as { __GEOLEAF_CONNECTOR_AUTH_LISTENER__?: EventListener };
    const listener = host.__GEOLEAF_CONNECTOR_AUTH_LISTENER__;
    if (listener) document.removeEventListener("geoleaf:connector:auth-error", listener);
    delete host.__GEOLEAF_CONNECTOR_AUTH_LISTENER__;
    delete (globalThis.navigator as { locks?: unknown }).locks;
    document.body.replaceChildren();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe("un refus au démarrage — effacé, et dit", () => {
    const seedToken = () =>
        idb._db.set(BASE, { baseUrl: BASE, token: "old.x.y", expiresAt: Date.now() - 1000 });
    const seedPair = () => idb._db.set(BASE, { baseUrl: BASE, refreshToken: "rt-old" });

    it.each([
        ["token", seedToken, token],
        ["pair", seedPair, pair],
    ] as const)(
        "🛑 contrat %s : la session stockée est effacée, et auth-error dit pourquoi",
        async (_contract, seed, config) => {
            seed();
            renewal = () => problem(403, { code: "account_locked" });
            await expect(api.configure(config())).rejects.toThrow(/No valid token/);
            expect(idb._db.has(BASE)).toBe(false);
            expect(died).toEqual([
                {
                    baseUrl: BASE,
                    error: expect.any(String),
                    cause: "refused",
                    status: 403,
                    code: "account_locked",
                },
            ]);
            expect(refreshes).toBe(1);
        }
    );

    it.each([
        ["token", seedToken, token],
        ["pair", seedPair, pair],
    ] as const)(
        "🛑 contrat %s, avec fenêtre : une seule s'ouvre",
        async (_contract, seed, config) => {
            seed();
            const pending = api.configure(config({ ui: true }));
            pending.catch(() => undefined);
            await vi.waitFor(() => expect(overlay()).not.toBeNull());
            await tick();
            expect(document.querySelectorAll(".gc-overlay")).toHaveLength(1);
            expect(died).toHaveLength(1);
        }
    );

    it("🛑 un 401 en cours de route porte le statut et le code du refus", async () => {
        await store.save(BASE, "tok.x.y", Date.now() + DAY);
        await api.configure(token());
        renewal = () => problem(401, { error: "invalid_grant" });
        await globalThis.fetch(`${BASE}/data`);
        expect(died).toMatchObject([{ cause: "refused", status: 401, code: "invalid_grant" }]);
    });

    it("en mode getToken, le motif est celui de l'hôte", async () => {
        let given: string | null = "host.x.y";
        await api.configure({ baseUrl: BASE, getToken: () => given });
        given = null;
        await globalThis.fetch(`${BASE}/data`);
        expect(died).toMatchObject([{ cause: "hostToken", status: 401 }]);
    });
});

describe("getSession()", () => {
    it("null avant configure(), et en mode getToken : l'hôte seul le sait", async () => {
        expect(await api.getSession()).toBeNull();
        await api.configure({ baseUrl: BASE, getToken: () => "a.b.c" });
        expect(await api.getSession()).toBeNull();
    });

    it("🛑 dit l'état et l'échéance — jamais le jeton — sans rien renouveler", async () => {
        const expiresAt = Date.now() + DAY;
        await store.save(BASE, "tok.x.y", expiresAt);
        await api.configure(token());
        const session = await api.getSession();
        expect(session).toEqual({ state: "valid", expiresAt, subject: null });
        expect(JSON.stringify(session)).not.toContain("tok.x.y");
        expect(refreshes).toBe(0);
    });

    it("🛑 une session stockée injoignable n'est pas « absent » — l'hôte public s'en sert", async () => {
        const refreshExpiresAt = Date.now() + DAY;
        idb._db.set(BASE, { baseUrl: BASE, refreshToken: "rt", refreshExpiresAt });
        vi.spyOn(globalThis.navigator, "onLine", "get").mockReturnValue(false);
        vi.spyOn(console, "warn").mockImplementation(() => undefined);
        await api.configure(pair({ requireSession: false }));
        expect(await api.getSession()).toEqual({
            state: "valid",
            expiresAt: refreshExpiresAt,
            subject: null,
        });
    });

    it("absent une fois déconnecté", async () => {
        await store.save(BASE, "tok.x.y", Date.now() + DAY);
        await api.configure(token());
        await api.logout();
        expect(await api.getSession()).toEqual({ state: "absent", expiresAt: null, subject: null });
    });

    it("🛑 est monté sur GeoLeaf.Connector", async () => {
        const { buildPublicApi } = await import("../public-api.js");
        expect(buildPublicApi().getSession).toBe(api.getSession);
    });
});

describe("le démarrage public — auth.requireSession: false", () => {
    it.each([
        ["sans interface", undefined],
        ["avec interface", true],
    ] as const)("🛑 %s : ni fenêtre ni ConfigError", async (_label, ui) => {
        await api.configure(token({ requireSession: false, ...(ui && { ui }) }));
        await tick();
        expect(overlay()).toBeNull();
        expect(api.isConfigured()).toBe(true);
        expect(died).toEqual([]);
    });

    it("🛑 tout est installé : un jeton obtenu ensuite est injecté", async () => {
        await api.configure(token({ requireSession: false }));
        await store.save(BASE, "later.x.y", Date.now() + DAY);
        const { getWorkerHeaders } = await import("../fetch-interceptor.js");
        expect(getWorkerHeaders(`${BASE}/t`, token())).toEqual({
            Authorization: "Bearer later.x.y",
        });
        expect(
            (globalThis as { __GEOLEAF_WORKER_HEADERS_HOOK__?: unknown })
                .__GEOLEAF_WORKER_HEADERS_HOOK__
        ).toBeTypeOf("function");
    });

    it("🛑 openLoginModal() garde mount et notice", async () => {
        const panel = document.createElement("div");
        document.body.appendChild(panel);
        await api.configure(
            token({ requireSession: false, ui: { mount: () => panel, notice: "Appareil partagé" } })
        );
        expect(overlay()).toBeNull();
        api.openLoginModal().catch(() => undefined);
        await vi.waitFor(() =>
            expect(panel.querySelector(".gc-mount .gc-notice")?.textContent).toBe(
                "Appareil partagé"
            )
        );
        panel.querySelector<HTMLButtonElement>(".gc-close")?.click();
    });

    it("🛑 un refus au démarrage est effacé et dit — sans ouvrir de fenêtre", async () => {
        idb._db.set(BASE, { baseUrl: BASE, token: "old.x.y", expiresAt: Date.now() - 1000 });
        await api.configure(token({ requireSession: false, ui: true }));
        await tick();
        expect(died).toHaveLength(1);
        expect(idb._db.has(BASE)).toBe(false);
        expect(overlay()).toBeNull();
    });

    it("🛑 de même sous « pair »", async () => {
        idb._db.set(BASE, { baseUrl: BASE, refreshToken: "rt-old" });
        await api.configure(pair({ requireSession: false, ui: true }));
        await tick();
        expect(died).toHaveLength(1);
        expect(overlay()).toBeNull();
    });

    it("une session ÉTABLIE qui finit plus tard rouvre la fenêtre, comme ailleurs", async () => {
        await store.save(BASE, "tok.x.y", Date.now() + DAY);
        await api.configure(token({ requireSession: false, ui: true }));
        await globalThis.fetch(`${BASE}/data`);
        await vi.waitFor(() => expect(overlay()).not.toBeNull());
    });

    it("sans le réglage, rien ne change : ConfigError, ou la fenêtre", async () => {
        await expect(api.configure(token())).rejects.toThrow(/No valid token/);
        await expect(api.configure(token({ requireSession: true }))).rejects.toThrow(
            /No valid token/
        );
    });

    it("🛑 une valeur qui n'est pas un booléen est refusée", async () => {
        const { validateConfig, ConfigError } = await import("../config.js");
        expect(() => validateConfig(token({ requireSession: "no" as never }))).toThrow(ConfigError);
    });
});
