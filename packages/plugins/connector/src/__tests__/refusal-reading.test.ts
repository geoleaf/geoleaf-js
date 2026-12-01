/**
 * `auth.readRefusal` — the host reads a refusal its server does not write as RFC 9457 problem
 * details. What it gives is shown and handed over like a problem's; what it does wrong costs the
 * refusal nothing.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { AuthClient, AuthError } from "../auth-client.js";
import { PairAuthClient } from "../auth-pair-client.js";
import { showLoginModal } from "../login-ui.js";
import { validateConfig, ConfigError } from "../config.js";
import type { ConnectorConfig, ReadRefusal } from "../config.js";

const BASE = "https://api.example.com";
const LOGIN = `${BASE}/auth/token`;

const respond = (status: number, body: string, contentType: string | null = "application/json") =>
    vi.stubGlobal(
        "fetch",
        vi.fn(
            async () =>
                new Response(body, {
                    status,
                    ...(contentType && { headers: { "Content-Type": contentType } }),
                })
        )
    );

/** What a JSON-RPC-like server answers: nothing a problem reader knows. */
const ODD = JSON.stringify({ error_code: "locked", error_message: "Compte bloqué." });
const readOdd: ReadRefusal = ({ body }) => {
    const b = body as { error_code?: string; error_message?: string };
    return { code: b.error_code, message: b.error_message };
};

const failure = (promise: Promise<unknown>): Promise<AuthError> =>
    promise.then(
        () => {
            throw new Error("the sign-in should have failed");
        },
        (e: AuthError) => e
    );

afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    document.body.replaceChildren();
});

describe.each([
    ["token", (read?: ReadRefusal) => AuthClient.login(LOGIN, "u", "p", read)],
    ["pair", (read?: ReadRefusal) => PairAuthClient.login(LOGIN, "u", "p", read)],
] as const)("une connexion refusée — contrat %s", (_contract, login) => {
    it("🛑 le code et le message que l'hôte lit sont portés par l'erreur", async () => {
        respond(403, ODD);
        const error = await failure(login(readOdd));
        expect(error).toMatchObject({
            status: 403,
            code: "locked",
            serverMessage: "Compte bloqué.",
        });
        // The plugin's own wording, never the server's text, is the message.
        expect(error.message).not.toContain("Compte");
    });

    it("🛑 il reçoit le statut, le type et le corps — un JSON lu, sinon le texte", async () => {
        const read = vi.fn<ReadRefusal>(() => null);
        respond(422, ODD);
        await failure(login(read));
        expect(read).toHaveBeenCalledWith({
            status: 422,
            contentType: "application/json",
            body: JSON.parse(ODD),
        });
        read.mockClear();
        respond(403, "Compte bloqué", "text/plain");
        await failure(login(read));
        expect(read).toHaveBeenCalledWith({
            status: 403,
            contentType: "text/plain",
            body: "Compte bloqué",
        });
    });

    it("🛑 un problem+json est lu d'abord, sans lui", async () => {
        const read = vi.fn<ReadRefusal>(() => ({ code: "host" }));
        // A body that can be read twice: a spent one would keep the callback out by accident.
        vi.stubGlobal(
            "fetch",
            vi.fn(async () => ({
                ok: false,
                status: 403,
                headers: new Headers({ "Content-Type": "application/problem+json" }),
                text: async () => JSON.stringify({ detail: "Second facteur", code: "mfa" }),
            }))
        );
        expect(await failure(login(read))).toMatchObject({ code: "mfa" });
        expect(read).not.toHaveBeenCalled();
    });

    const USELESS: [string, () => unknown][] = [
        ["rend null", () => null],
        ["rend undefined", () => undefined],
        ["rend un objet vide", () => ({})],
        ["rend des membres qui ne sont pas des chaînes", () => ({ code: 12, message: {} })],
        ["rend des chaînes vides", () => ({ code: "", message: "" })],
        [
            "jette",
            () => {
                throw new Error("the host's own bug");
            },
        ],
    ];

    it.each(USELESS)("🛑 un rappel qui %s ne change rien au refus", async (_label, read) => {
        vi.spyOn(console, "warn").mockImplementation(() => undefined);
        respond(401, ODD);
        const error = await failure(login(read as unknown as ReadRefusal));
        expect(error.message).toBe("Invalid credentials");
        expect(error.status).toBe(401);
        expect(error.code).toBeUndefined();
        expect(error.serverMessage).toBeUndefined();
    });

    it("🛑 un corps démesuré n'est pas lu", async () => {
        const read = vi.fn<ReadRefusal>(() => ({ code: "x" }));
        respond(403, "x".repeat(16_385), "text/plain");
        await failure(login(read));
        expect(read).not.toHaveBeenCalled();
    });

    it("sans rappel, le corps n'est pas lu du tout", async () => {
        const text = vi.fn(async () => ODD);
        vi.stubGlobal(
            "fetch",
            vi.fn(async () => ({ ok: false, status: 403, headers: new Headers(), text }))
        );
        await failure(login());
        expect(text).not.toHaveBeenCalled();
    });
});

describe("un renouvellement refusé", () => {
    it.each([
        ["token", () => AuthClient.refresh(`${BASE}/auth`, "t", readOdd)],
        ["pair", () => PairAuthClient.refresh(`${BASE}/auth/refresh`, "rt", readOdd)],
    ] as const)("🛑 contrat %s : le code de l'hôte accompagne le verdict", async (_c, refresh) => {
        respond(401, ODD);
        expect(await refresh()).toMatchObject({ verdict: "refused", status: 401, code: "locked" });
    });
});

describe("la fenêtre de connexion", () => {
    let failures: unknown[];
    const onFailed = (e: Event): void => void failures.push((e as CustomEvent).detail);

    beforeEach(() => {
        failures = [];
        document.addEventListener("geoleaf:connector:login-failed", onFailed);
    });
    afterEach(() => {
        document.removeEventListener("geoleaf:connector:login-failed", onFailed);
    });

    function submit(config: ConnectorConfig): void {
        showLoginModal(config).catch(() => undefined);
        (document.getElementById("gc-login") as HTMLInputElement).value = "u";
        (document.getElementById("gc-password") as HTMLInputElement).value = "p";
        document
            .getElementById("gc-login-form")
            ?.dispatchEvent(new Event("submit", { cancelable: true }));
    }

    const config = (readRefusal?: ReadRefusal): ConnectorConfig => ({
        baseUrl: BASE,
        auth: { endpoint: LOGIN, ui: true, ...(readRefusal && { readRefusal }) },
    });

    it("🛑 montre le message lu, en texte, et le rend à l'hôte avec le code", async () => {
        respond(403, JSON.stringify({ error_code: "locked", error_message: "<b>Bloqué</b>" }));
        submit(config(readOdd));
        await vi.waitFor(() => expect(failures).toHaveLength(1));
        const reason = document.querySelector(".gc-error-reason");
        expect(reason?.textContent).toBe("<b>Bloqué</b>");
        expect(reason?.querySelector("b")).toBeNull();
        expect(failures[0]).toMatchObject({
            status: 403,
            code: "locked",
            serverMessage: "<b>Bloqué</b>",
        });
    });

    it("un message démesuré est coupé à la taille que la fenêtre tient", async () => {
        respond(403, JSON.stringify({ error_message: "x".repeat(500) }));
        submit(config(readOdd));
        await vi.waitFor(() => expect(failures).toHaveLength(1));
        expect(document.querySelector(".gc-error-reason")?.textContent).toHaveLength(301);
    });

    it("le code d'un problem+json est rendu lui aussi", async () => {
        respond(403, JSON.stringify({ title: "Bloqué", code: "mfa" }), "application/problem+json");
        submit(config());
        await vi.waitFor(() => expect(failures).toHaveLength(1));
        expect(failures[0]).toMatchObject({ code: "mfa" });
        expect(Object.keys(failures[0] as object)).not.toContain("serverMessage");
    });
});

describe("la validation", () => {
    it("🛑 refuse ce qui n'est pas une fonction", () => {
        const bad = { baseUrl: BASE, auth: { endpoint: LOGIN, readRefusal: "code" } };
        expect(() => validateConfig(bad as unknown as ConnectorConfig)).toThrow(ConfigError);
        expect(() =>
            validateConfig({ baseUrl: BASE, auth: { endpoint: LOGIN, readRefusal: () => null } })
        ).not.toThrow();
    });
});
