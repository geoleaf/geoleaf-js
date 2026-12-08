/**
 * `auth.secondFactor`: the setting, the two exchanges, and the session they open.
 *
 * 🛑 Neither the password, the challenge nor the code may appear in an error a host receives:
 * the last describe reads every failure of the second step.
 */

import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { BroadcastChannel as NodeBroadcastChannel } from "node:worker_threads";
import { PairAuthClient } from "../auth-pair-client.js";
import type { AuthError } from "../auth-client.js";
import { validateConfig } from "../config.js";
import type { ConnectorConfig } from "../config.js";
import { challengeOf, secondStepRefusal } from "../second-factor.js";
import { makeIDBDouble } from "./helpers/idb-double.js";
import { makeLocksDouble } from "./helpers/locks-double.js";
import { makePairServer } from "./helpers/pair-server.js";

const BASE = "https://api.example.com";
const URL_LOGIN = `${BASE}/auth/token`;
const URL_REFRESH = `${BASE}/auth/refresh`;
const PAIR = { access_token: "at-1", refresh_token: "rt-1", expires_in: 900 };
const SECRET_PASSWORD = "s3cret-pw";
const CHALLENGE = "chal-0paque";
const CODE = "123456";
const SF = { refusalCode: "second_factor_required" } as const;

interface Answer {
    status: number;
    body: unknown;
    headers?: Record<string, string>;
}

/** A `fetch` double that gives `answers` in turn. */
function respondInTurn(...answers: Answer[]) {
    const fetchFn = vi.fn();
    for (const a of answers) {
        const lower = Object.fromEntries(
            Object.entries(a.headers ?? {}).map(([k, v]) => [k.toLowerCase(), v])
        );
        fetchFn.mockResolvedValueOnce({
            ok: a.status >= 200 && a.status < 300,
            status: a.status,
            headers: { get: (name: string) => lower[name.toLowerCase()] ?? null },
            text: () =>
                Promise.resolve(typeof a.body === "string" ? a.body : JSON.stringify(a.body)),
        });
    }
    vi.stubGlobal("fetch", fetchFn);
    return fetchFn;
}

const required = (extra: Record<string, unknown> = {}): Answer => ({
    status: 403,
    body: { code: "second_factor_required", challenge: CHALLENGE, expires_in: 300, ...extra },
    headers: { "content-type": "application/json" },
});

async function rejection<T>(promise: Promise<T>): Promise<AuthError> {
    return promise.then(
        () => {
            throw new Error("should have been refused");
        },
        (err: AuthError) => err
    );
}

afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe("réglage auth.secondFactor", () => {
    const pair = (secondFactor: unknown): ConnectorConfig =>
        ({
            baseUrl: BASE,
            auth: {
                endpoint: URL_LOGIN,
                contract: "pair",
                refreshEndpoint: URL_REFRESH,
                secondFactor,
            },
        }) as ConnectorConfig;

    it("accepte le réglage minimal et le réglage complet sous le contrat pair", () => {
        expect(() => validateConfig(pair(SF))).not.toThrow();
        expect(() =>
            validateConfig(
                pair({
                    ...SF,
                    challengePath: "data.challenge",
                    expiresInPath: "data.ttl",
                    challengeField: "challenge_id",
                    codeField: "otp",
                    invalidCodeRefusal: "invalid_code",
                    expiredRefusal: "challenge_expired",
                })
            )
        ).not.toThrow();
    });

    it("le refuse sous le contrat token, où il ne serait pas lu", () => {
        expect(() =>
            validateConfig({
                baseUrl: BASE,
                auth: { endpoint: URL_LOGIN, secondFactor: SF },
            })
        ).toThrow(/secondFactor belongs to contract "pair"/);
    });

    it.each([
        ["pas un objet", "oui", /must be an object/],
        ["sans refusalCode", {}, /refusalCode must be a non-empty string/],
        ["un membre vide", { ...SF, codeField: " " }, /codeField must be a non-empty string/],
        ["un membre non texte", { ...SF, expiredRefusal: 3 }, /expiredRefusal must be/],
    ])("refuse un réglage %s", (_label, value, message) => {
        expect(() => validateConfig(pair(value))).toThrow(message);
    });
});

describe("lecture du défi", () => {
    it("lit un chemin pointé, et la durée quand elle est un nombre positif", () => {
        const body = { data: { c: "x", ttl: 60 } };
        expect(
            challengeOf(body, { ...SF, challengePath: "data.c", expiresInPath: "data.ttl" })
        ).toEqual({ challenge: "x", expiresIn: 60 });
        expect(challengeOf({ challenge: "x", expires_in: -1 }, SF)).toEqual({ challenge: "x" });
    });

    it("ne lit rien d'autre qu'une chaîne non vide", () => {
        expect(challengeOf({ challenge: "" }, SF)).toBeNull();
        expect(challengeOf({ challenge: 12 }, SF)).toBeNull();
        expect(challengeOf("texte", SF)).toBeNull();
        expect(challengeOf({ data: ["challenge"] }, { ...SF, challengePath: "data.0" })).toBeNull();
    });

    it("classe un refus du second temps : code faux, défi expiré, autre", () => {
        const options = { ...SF, invalidCodeRefusal: "bad", expiredRefusal: "gone" };
        expect(secondStepRefusal(401, "bad", options)).toBe("wrongCode");
        expect(secondStepRefusal(401, "gone", options)).toBe("expired");
        expect(secondStepRefusal(401, "inconnu", options)).toBe("expired");
        expect(secondStepRefusal(400, undefined, SF)).toBe("expired");
        expect(secondStepRefusal(429, undefined, options)).toBe("other");
        expect(secondStepRefusal(500, "bad-gateway", options)).toBe("other");
    });
});

describe("premier temps — PairAuthClient.login", () => {
    it("sans le réglage, un 403 qui porte un défi finit la connexion comme avant", async () => {
        respondInTurn({ ...required(), headers: { "content-type": "application/problem+json" } });
        const err = await rejection(PairAuthClient.login(URL_LOGIN, "user", SECRET_PASSWORD));
        expect(err.status).toBe(403);
        expect(err.code).toBe("second_factor_required");
    });

    it("avec le réglage, rend le défi et sa durée au lieu de jeter", async () => {
        respondInTurn(required());
        const step = await PairAuthClient.login(URL_LOGIN, "user", SECRET_PASSWORD, undefined, SF);
        expect(step).toEqual({ kind: "second-factor", challenge: CHALLENGE, expiresIn: 300 });
    });

    it("lit le défi d'un corps problem+json", async () => {
        respondInTurn({
            status: 403,
            body: { type: "about:blank", error: "second_factor_required", challenge: CHALLENGE },
            headers: { "content-type": "application/problem+json" },
        });
        const step = await PairAuthClient.login(URL_LOGIN, "u", SECRET_PASSWORD, undefined, SF);
        expect(step).toEqual({ kind: "second-factor", challenge: CHALLENGE });
    });

    it("reconnaît le code lu par auth.readRefusal", async () => {
        respondInTurn({ status: 403, body: { err: { id: "2fa" }, challenge: CHALLENGE } });
        const readRefusal = ({ body }: { body: unknown }) => ({
            code: (body as { err: { id: string } }).err.id,
        });
        const step = await PairAuthClient.login(URL_LOGIN, "u", SECRET_PASSWORD, readRefusal, {
            refusalCode: "2fa",
        });
        expect(step).toMatchObject({ kind: "second-factor", challenge: CHALLENGE });
    });

    it("réglage actif mais refus sans défi : la connexion finit comme aujourd'hui", async () => {
        respondInTurn(required({ challenge: undefined }));
        const err = await rejection(
            PairAuthClient.login(URL_LOGIN, "u", SECRET_PASSWORD, undefined, SF)
        );
        expect(err.message).toBe("Authentication failed (403)");
        expect(err.status).toBe(403);
    });

    it("un 403 d'un autre code, ou un 401 portant le code, n'ouvre pas le second temps", async () => {
        respondInTurn(required({ code: "account_locked" }));
        expect(
            (await rejection(PairAuthClient.login(URL_LOGIN, "u", SECRET_PASSWORD, undefined, SF)))
                .message
        ).toBe("Authentication failed (403)");
        respondInTurn({ ...required(), status: 401 });
        expect(
            (await rejection(PairAuthClient.login(URL_LOGIN, "u", SECRET_PASSWORD, undefined, SF)))
                .message
        ).toBe("Invalid credentials");
    });

    it("une connexion en un temps passe inchangée sous le réglage", async () => {
        respondInTurn({ status: 200, body: PAIR });
        const step = await PairAuthClient.login(URL_LOGIN, "u", SECRET_PASSWORD, undefined, SF);
        expect(step).toEqual({
            kind: "signed-in",
            session: { accessToken: "at-1", refreshToken: "rt-1", expiresIn: 900 },
        });
    });
});

describe("second temps — PairAuthClient.confirm", () => {
    it("poste { challenge, code } au même endpoint, sans le mot de passe, et rend la paire", async () => {
        const fetchFn = respondInTurn({ status: 200, body: PAIR });
        const session = await PairAuthClient.confirm(URL_LOGIN, CHALLENGE, CODE, SF);
        expect(session).toEqual({ accessToken: "at-1", refreshToken: "rt-1", expiresIn: 900 });
        const [url, init] = fetchFn.mock.calls[0] as [string, RequestInit];
        expect(url).toBe(URL_LOGIN);
        expect(JSON.parse(String(init.body))).toEqual({ challenge: CHALLENGE, code: CODE });
        expect(String(init.body)).not.toContain(SECRET_PASSWORD);
    });

    it("nomme les champs comme le serveur les lit", async () => {
        const fetchFn = respondInTurn({ status: 200, body: PAIR });
        await PairAuthClient.confirm(URL_LOGIN, CHALLENGE, CODE, {
            ...SF,
            challengeField: "challenge_id",
            codeField: "otp",
        });
        const init = fetchFn.mock.calls[0]?.[1] as RequestInit;
        expect(JSON.parse(String(init.body))).toEqual({ challenge_id: CHALLENGE, otp: CODE });
    });

    it("lit le code d'un corps JSON simple, sans problem+json ni auth.readRefusal", async () => {
        respondInTurn({ status: 401, body: { error: "invalid_code" } });
        const err = await rejection(PairAuthClient.confirm(URL_LOGIN, CHALLENGE, CODE, SF));
        expect(err.code).toBe("invalid_code");
    });

    it("un code faux rend le statut et le code du serveur, et ses mots", async () => {
        respondInTurn({
            status: 401,
            body: { code: "invalid_code", detail: "Code invalide", challenge: CHALLENGE },
            headers: { "content-type": "application/problem+json" },
        });
        const err = await rejection(PairAuthClient.confirm(URL_LOGIN, CHALLENGE, CODE, SF));
        expect(err.status).toBe(401);
        expect(err.code).toBe("invalid_code");
        expect(err.serverMessage).toBe("Code invalide");
    });

    it("un réseau absent dit « Network unavailable »", async () => {
        vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
        const err = await rejection(PairAuthClient.confirm(URL_LOGIN, CHALLENGE, CODE, SF));
        expect(err.message).toBe("Network unavailable");
        expect(err.status).toBeUndefined();
    });
});

describe("🛑 rien de secret dans une erreur du second temps", () => {
    it("ni défi, ni code, ni corps du refus — même quand le serveur les renvoie", async () => {
        const echoed = { code: "challenge_expired", challenge: CHALLENGE, typed: CODE };
        const failures: AuthError[] = [];
        for (const contentType of ["application/problem+json", "application/json"]) {
            respondInTurn({ status: 401, body: echoed, headers: { "content-type": contentType } });
            failures.push(await rejection(PairAuthClient.confirm(URL_LOGIN, CHALLENGE, CODE, SF)));
        }
        respondInTurn({ status: 200, body: "<html>" });
        failures.push(await rejection(PairAuthClient.confirm(URL_LOGIN, CHALLENGE, CODE, SF)));
        for (const err of failures) {
            expect(err.problem).toBeUndefined();
            const all = JSON.stringify({ ...err, message: err.message });
            expect(all).not.toContain(CHALLENGE);
            expect(all).not.toContain(CODE);
        }
    });
});

describe("la session ouverte en deux temps se renouvelle comme une autre", () => {
    let server: ReturnType<typeof makePairServer>;

    beforeEach(() => {
        server = makePairServer({
            loginUrl: URL_LOGIN,
            refreshUrl: URL_REFRESH,
            revokeUrl: `${BASE}/auth/revoke`,
        });
        vi.stubGlobal("indexedDB", makeIDBDouble());
        vi.stubGlobal("BroadcastChannel", NodeBroadcastChannel);
        Object.defineProperty(globalThis.navigator, "locks", {
            value: makeLocksDouble(),
            configurable: true,
        });
        // The first step is refused with a challenge; anything else reaches the rotating server.
        vi.stubGlobal(
            "fetch",
            vi.fn(async (url: string, init: { body?: string } = {}) => {
                const body = JSON.parse(init.body ?? "{}") as Record<string, unknown>;
                if (url === URL_LOGIN && "password" in body) {
                    return {
                        ok: false,
                        status: 403,
                        headers: { get: () => "application/json" },
                        text: () =>
                            Promise.resolve(
                                JSON.stringify({ code: SF.refusalCode, challenge: CHALLENGE })
                            ),
                    };
                }
                return server.fetch(url, init);
            })
        );
    });

    afterEach(() => {
        const host = globalThis as { __GEOLEAF_CONNECTOR_PAIR_CHANNEL__?: BroadcastChannel };
        host.__GEOLEAF_CONNECTOR_PAIR_CHANNEL__?.close();
        delete host.__GEOLEAF_CONNECTOR_PAIR_CHANNEL__;
        delete (globalThis.navigator as { locks?: unknown }).locks;
    });

    it("signInWith rend le défi, confirmSignIn stocke la paire, le renouvellement la fait tourner", async () => {
        vi.resetModules();
        const { TokenStore } = await import("../token-store.js");
        const { PairSessions } = await import("../pair-session.js");
        const { signInWith, confirmSignIn } = await import("../sign-in.js");
        TokenStore._setRefreshFn(PairSessions.renewal({ refreshUrl: URL_REFRESH }));
        PairSessions.armChannel(BASE);
        const config: ConnectorConfig = {
            baseUrl: BASE,
            auth: {
                endpoint: URL_LOGIN,
                contract: "pair",
                refreshEndpoint: URL_REFRESH,
                secondFactor: SF,
            },
        };

        const first = await signInWith(config, "user", SECRET_PASSWORD);
        expect(first).toEqual({ status: "second-factor", challenge: CHALLENGE });
        expect(TokenStore.getTokenSync(BASE)).toBeNull();

        await confirmSignIn(config, CHALLENGE, CODE);
        expect(TokenStore.getTokenSync(BASE)).toBe("at-1");

        await TokenStore.forceRefresh(BASE);
        expect(TokenStore.getTokenSync(BASE)).toBe("at-2");
        const renewal = server.requests.find((r) => r.url === URL_REFRESH);
        expect(renewal?.body).toEqual({ refresh_token: "rt-1" });
        expect(server.replays).toBe(0);
        expect(JSON.stringify(server.requests)).not.toContain(SECRET_PASSWORD);
    });

    it("confirmSignIn sans réglage refuse de partir", async () => {
        const { confirmSignIn } = await import("../sign-in.js");
        const fetchSpy = vi.mocked(globalThis.fetch);
        fetchSpy.mockClear();
        await expect(
            confirmSignIn(
                { baseUrl: BASE, auth: { endpoint: URL_LOGIN, contract: "pair" } },
                CHALLENGE,
                CODE
            )
        ).rejects.toThrow("Second factor not configured");
        expect(fetchSpy).not.toHaveBeenCalled();
    });
});
