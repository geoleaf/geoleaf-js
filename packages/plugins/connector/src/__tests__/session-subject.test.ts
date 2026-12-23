/**
 * session-subject.test.ts — WHO holds the session, told as an opaque identifier.
 *
 * A device may be shared: the captures one user queued must not leave under the next one's token.
 * Whoever queues them has to know whose session it is, and this plugin is the only one that saw
 * the identifier typed at sign-in. What is judged here: the session reader says a `subject` — a
 * digest, 🛑 never the identifier itself, in memory, in the database or in what the host reads —
 * that survives a reload and a renewal, ends with the session, and is `null` for a session stored
 * before it existed.
 *
 * Real store, sign-in, pair sessions and API; `fetch`, IndexedDB and the lock are doubled.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { BroadcastChannel as NodeBroadcastChannel } from "node:worker_threads";
import { makeIDBDouble } from "./helpers/idb-double.js";
import { makeLocksDouble } from "./helpers/locks-double.js";
import { subjectOf } from "../session-subject.js";
import type { ConnectorConfig } from "../config.js";

const BASE = "https://api.example.com";
const SIGN_IN = `${BASE}/auth`;
const REFRESH = `${BASE}/auth/renew`;
const LOGIN = "Alice.Martin@example.org";
const HOUR = 3_600_000;

const TOKEN: ConnectorConfig = {
    baseUrl: BASE,
    auth: { endpoint: SIGN_IN, requireSession: false },
};
const PAIR: ConnectorConfig = {
    baseUrl: BASE,
    auth: {
        contract: "pair",
        endpoint: SIGN_IN,
        refreshEndpoint: REFRESH,
        requireSession: false,
        secondFactor: { refusalCode: "second_factor_required" },
    },
};

type Api = typeof import("../connector-api.js");

const json = (status: number, body: unknown): Response =>
    new Response(JSON.stringify(body), {
        status,
        headers: { "Content-Type": "application/json" },
    });

let idb: ReturnType<typeof makeIDBDouble>;
let issued: number;
/** Whether the sign-in route asks for a second step first. */
let asksSecondStep: boolean;
const channels: BroadcastChannel[] = [];

/** Opens a page and configures it: its own module graph, over the device's database. */
async function page(config: ConnectorConfig): Promise<Api> {
    vi.resetModules();
    const api = await import("../connector-api.js");
    await api.configure(config);
    return api;
}

/** Everything the device holds of the session, as text. */
const stored = (): string => JSON.stringify([...idb._db.values()]);

beforeEach(() => {
    idb = makeIDBDouble();
    issued = 0;
    asksSecondStep = false;
    vi.stubGlobal("indexedDB", idb);
    vi.stubGlobal(
        "BroadcastChannel",
        class extends NodeBroadcastChannel {
            constructor(name: string) {
                super(name);
                channels.push(this as unknown as BroadcastChannel);
            }
        }
    );
    vi.stubGlobal(
        "fetch",
        vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
            const url = String(input);
            issued += 1;
            // "token" contract: sign-in and renewal.
            if (url === `${SIGN_IN}/refresh`) {
                return json(200, { token: `token-${issued}`, expiresIn: 3600 });
            }
            // "pair" contract: renewal, then sign-in in one step or two.
            const pair = {
                access_token: `at-${issued}`,
                refresh_token: `rt-${issued}`,
                expires_in: 900,
            };
            if (url === REFRESH) return json(200, pair);
            if (url !== SIGN_IN) return json(200, {});
            const body = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
            if ("challenge" in body) return json(200, pair);
            if (asksSecondStep) {
                return json(403, { code: "second_factor_required", challenge: "chal-0paque" });
            }
            return json(200, { ...pair, token: `token-${issued}`, expiresIn: 3600 });
        })
    );
    Object.defineProperty(globalThis.navigator, "locks", {
        value: makeLocksDouble(),
        configurable: true,
    });
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
});

afterEach(async () => {
    for (const channel of channels.splice(0)) channel.close();
    (await import("../fetch-interceptor.js")).uninstall();
    (await import("../session-resume.js")).disarmSessionResume();
    (await import("../renewal-retry.js")).disarmRenewalRetry();
    (await import("../session-warning.js")).disarmSessionWarning();
    (await import("../credential-button.js")).uninstallCredentialButton();
    delete (globalThis.navigator as { locks?: unknown }).locks;
    delete (globalThis as Record<string, unknown>)["__GEOLEAF_WORKER_HEADERS_HOOK__"];
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe("l'empreinte", () => {
    it("un condensé SHA-256 en hexadécimal, sans l'identifiant", async () => {
        const subject = await subjectOf(LOGIN, BASE);
        expect(subject).toMatch(/^[0-9a-f]{64}$/);
        expect(subject).not.toContain("alice");
    });

    it("la même personne, écrite autrement, est la même", async () => {
        expect(await subjectOf(`  ${LOGIN.toUpperCase()} `, BASE)).toBe(
            await subjectOf(LOGIN, BASE)
        );
    });

    it("une autre personne, ou la même sur une autre API, est une autre", async () => {
        const subject = await subjectOf(LOGIN, BASE);
        expect(await subjectOf("bob@example.org", BASE)).not.toBe(subject);
        expect(await subjectOf(LOGIN, "https://other.example.com")).not.toBe(subject);
    });

    it("sans identifiant, pas d'empreinte", async () => {
        expect(await subjectOf("   ", BASE)).toBeUndefined();
    });
});

describe.each([
    ["token", TOKEN],
    ["pair", PAIR],
] as const)("contrat « %s » — le sujet de la session", (_name, config) => {
    it("🛑 dit après la connexion, et jamais l'identifiant en clair", async () => {
        const api = await page(config);
        expect(await api.getSession()).toEqual({ state: "absent", expiresAt: null, subject: null });

        await api.signIn(LOGIN, "pw");

        const session = await api.getSession();
        expect(session?.state).toBe("valid");
        expect(session?.subject).toBe(await subjectOf(LOGIN, BASE));
        expect(stored().toLowerCase()).not.toContain("alice");
    });

    it("🛑 survit à un rechargement", async () => {
        await (await page(config)).signIn(LOGIN, "pw");
        const reloaded = await page(config);
        expect((await reloaded.getSession())?.subject).toBe(await subjectOf(LOGIN, BASE));
    });

    it("🛑 un renouvellement le conserve", async () => {
        const api = await page(config);
        await api.signIn(LOGIN, "pw");
        const store = (await import("../token-store.js")).TokenStore;
        const before = stored();

        expect((await store.forceRefresh(BASE, { bypassPause: true })).verdict).toBe("renewed");

        expect(stored()).not.toBe(before);
        expect(idb._db.get(BASE)?.subject).toBe(await subjectOf(LOGIN, BASE));
        expect((await api.getSession())?.subject).toBe(await subjectOf(LOGIN, BASE));
    });

    it("s'efface avec la session", async () => {
        const api = await page(config);
        await api.signIn(LOGIN, "pw");
        await api.logout();
        expect(await api.getSession()).toEqual({ state: "absent", expiresAt: null, subject: null });
        expect(idb._db.has(BASE)).toBe(false);
    });

    it("une autre personne qui se connecte prend la place", async () => {
        const api = await page(config);
        await api.signIn(LOGIN, "pw");
        await api.signIn("bob@example.org", "pw");
        expect((await api.getSession())?.subject).toBe(await subjectOf("bob@example.org", BASE));
    });
});

describe("ce que le sujet ne dit pas", () => {
    it("une session enregistrée avant lui : null, et rien d'autre ne change", async () => {
        const expiresAt = Date.now() + HOUR;
        idb._db.set(BASE, { baseUrl: BASE, token: "eyJvbGQ.payload.sig", expiresAt });
        const api = await page(TOKEN);
        expect(await api.getSession()).toEqual({ state: "valid", expiresAt, subject: null });
    });

    it("une session « pair » enregistrée avant lui : null", async () => {
        idb._db.set(BASE, { baseUrl: BASE, refreshToken: "rt-old", sessionId: "sid-old" });
        const api = await page(PAIR);
        expect((await api.getSession())?.subject).toBeNull();
    });

    it("🛑 second temps : le sujet est celui de la première étape", async () => {
        asksSecondStep = true;
        const api = await page(PAIR);
        const step = await api.signIn(LOGIN, "pw");
        expect(step.status).toBe("second-factor");
        expect((await api.getSession())?.subject ?? null).toBeNull();

        await api.confirmSecondFactor("chal-0paque", "123456");

        expect((await api.getSession())?.subject).toBe(await subjectOf(LOGIN, BASE));
    });

    it("un défi qui n'est pas celui de la première étape n'en reçoit pas", async () => {
        asksSecondStep = true;
        const api = await page(PAIR);
        await api.signIn(LOGIN, "pw");
        await api.confirmSecondFactor("another-challenge", "123456");
        expect((await api.getSession())?.subject).toBeNull();
    });

    it("mode getToken : rien n'est dit, l'hôte seul sait", async () => {
        const api = await page({ baseUrl: BASE, getToken: () => "host-token" });
        expect(await api.getSession()).toBeNull();
    });
});
