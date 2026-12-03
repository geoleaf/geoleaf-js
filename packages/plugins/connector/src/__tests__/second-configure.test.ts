/**
 * A second `configure()` — after one that threw, after a dismissed window, while the first still
 * waits — with the REAL modules: interceptor, store, window, button.
 *
 * 🛑 **`configure()` TORE DOWN WHAT A PREVIOUS CALL HAD FINISHED, AND ONLY THAT.** A call that threw
 * (no session and no window) or whose window was dismissed had installed everything and finished
 * nothing: the next call found no instance to destroy, and made its first renewal with the previous
 * interceptor still in place. The page's renewal was bound to no API either, so a request of the
 * first one, still in flight, presented its token to the server of the second.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { makeIDBDouble } from "./helpers/idb-double.js";
import type { ConnectorConfig } from "../config.js";

const A = "https://api-a.example.com";
const B = "https://api-b.example.com";
const HOUR = 3_600_000;

const configFor = (
    base: string,
    auth: Partial<NonNullable<ConnectorConfig["auth"]>> = {}
): ConnectorConfig => ({ baseUrl: base, auth: { endpoint: `${base}/auth`, ...auth } });

let api: typeof import("../connector-api.js");
let store: (typeof import("../token-store.js"))["TokenStore"];
let raw: ReturnType<typeof vi.fn>;
/** Every request that reached the network, with the `fetch` the page held at that moment. */
let sent: { url: string; patched: boolean; bearer: string | null }[];
/** Answers by URL prefix; a function may wait before answering. */
let answers: Map<string, () => Response | Promise<Response>>;

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const tick = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));

beforeEach(async () => {
    vi.resetModules();
    sent = [];
    answers = new Map();
    raw = vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
        const url = String(input instanceof Request ? input.url : input);
        sent.push({
            url,
            patched: globalThis.fetch !== raw,
            bearer: new Headers(init.headers).get("Authorization"),
        });
        for (const [prefix, answer] of answers) if (url.startsWith(prefix)) return answer();
        return json({}, 401);
    });
    vi.stubGlobal("fetch", raw);
    vi.stubGlobal("indexedDB", makeIDBDouble());
    store = (await import("../token-store.js")).TokenStore;
    api = await import("../connector-api.js");
});

afterEach(async () => {
    (await import("../fetch-interceptor.js")).uninstall();
    (await import("../session-resume.js")).disarmSessionResume();
    (await import("../renewal-retry.js")).disarmRenewalRetry();
    (await import("../credential-button.js")).uninstallCredentialButton();
    const host = globalThis as { __GEOLEAF_CONNECTOR_AUTH_LISTENER__?: EventListener };
    const listener = host.__GEOLEAF_CONNECTOR_AUTH_LISTENER__;
    if (listener) document.removeEventListener("geoleaf:connector:auth-error", listener);
    delete host.__GEOLEAF_CONNECTOR_AUTH_LISTENER__;
    document.body.replaceChildren();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe("ce qu'un configure() inachevé laisse derrière lui", () => {
    it("🛑 après un ConfigError, le suivant fait son premier renouvellement sans l'ancien intercepteur", async () => {
        await expect(api.configure(configFor(A))).rejects.toThrow(/No valid token/);
        await store.save(B, "old-b.x.y", Date.now() - 1000);
        answers.set(`${B}/auth/refresh`, () => json({ token: "new-b.x.y", expiresIn: 3600 }));

        await api.configure(configFor(B));

        expect(sent.find((r) => r.url === `${B}/auth/refresh`)?.patched).toBe(false);
        sent = [];
        await globalThis.fetch(`${A}/data`);
        expect(sent[0]?.bearer).toBeNull();
    });

    it("🛑 après une fenêtre fermée, de même", async () => {
        const first = api.configure(configFor(A, { ui: true }));
        await vi.waitFor(() => expect(document.querySelector(".gc-overlay")).not.toBeNull());
        document.querySelector<HTMLButtonElement>(".gc-close")?.click();
        await expect(first).rejects.toThrow("Modal closed by user");
        await store.save(B, "old-b.x.y", Date.now() - 1000);
        answers.set(`${B}/auth/refresh`, () => json({ token: "new-b.x.y", expiresIn: 3600 }));

        await api.configure(configFor(B));

        expect(sent.find((r) => r.url === `${B}/auth/refresh`)?.patched).toBe(false);
    });

    it("🛑 pendant la fenêtre du premier, le second ouvre la sienne — vers SON serveur", async () => {
        // The first call's window stayed on screen, and the second JOINED it: the sign-in typed
        // there went to A's endpoint, for a page that had just configured B.
        const first = api.configure(configFor(A, { ui: true }));
        first.catch(() => undefined);
        await vi.waitFor(() => expect(document.querySelector(".gc-overlay")).not.toBeNull());
        const firstWindow = document.querySelector(".gc-overlay");

        const second = api.configure(configFor(B, { ui: true }));
        second.catch(() => undefined);
        await vi.waitFor(() => {
            const shown = document.querySelectorAll(".gc-overlay");
            expect(shown).toHaveLength(1);
            expect(shown[0]).not.toBe(firstWindow);
        });
        expect(firstWindow?.isConnected).toBe(false);

        answers.set(`${B}/auth`, () => json({ token: "b.x.y", expiresIn: 3600 }));
        document.querySelector<HTMLInputElement>(
            ".gc-overlay input[type='text'], .gc-overlay input:not([type='password'])"
        )!.value = "u";
        document.querySelector<HTMLInputElement>(".gc-overlay input[type='password']")!.value = "p";
        document
            .querySelector<HTMLFormElement>(".gc-overlay form")!
            .dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
        await vi.waitFor(() => expect(sent.some((r) => r.url.startsWith(`${B}/auth`))).toBe(true));
        expect(sent.some((r) => r.url.startsWith(`${A}/auth`))).toBe(false);
    });

    it("fetch n'est jamais emballé deux fois : un 401 n'est renouvelé qu'une", async () => {
        await api.configure(configFor(A)).catch(() => undefined);
        await store.save(A, "tok.x.y", Date.now() + HOUR);
        await api.configure(configFor(A));
        sent = [];
        await globalThis.fetch(`${A}/data`);
        expect(sent.filter((r) => r.url === `${A}/data`)).toHaveLength(1);
        expect(sent.filter((r) => r.url === `${A}/auth/refresh`)).toHaveLength(1);
    });
});

describe("le bouton d'identification", () => {
    function bars(): void {
        const tabs = document.createElement("div");
        tabs.className = "gl-rp-tabs";
        document.body.appendChild(tabs);
    }
    const buttons = () => document.querySelectorAll(".gl-rp-tabs .gc-credential-btn");

    it("🛑 le bouton « UI seule » est remplacé par celui du premier configure()", async () => {
        bars();
        const { installCredentialButton } = await import("../credential-button.js");
        installCredentialButton({
            baseUrl: location.origin,
            auth: { endpoint: "", credentialButton: { enabled: true } },
        });
        expect(buttons()).toHaveLength(1);
        await store.save(A, "tok.x.y", Date.now() + HOUR);
        await api.configure(configFor(A, { credentialButton: { enabled: true } }));

        expect(buttons()).toHaveLength(1);
        const clicked = vi.fn();
        document.addEventListener("geoleaf:connector:credential-button-clicked", (e) =>
            clicked((e as CustomEvent).detail)
        );
        (buttons()[0] as HTMLButtonElement).click();
        await vi.waitFor(() =>
            expect(clicked).toHaveBeenCalledWith({ baseUrl: A, authenticated: true })
        );
    });

    it("🛑 une fenêtre fermée ne coûte pas le bouton qui la rouvre", async () => {
        bars();
        const first = api.configure(
            configFor(A, { ui: true, credentialButton: { enabled: true } })
        );
        await vi.waitFor(() => expect(document.querySelector(".gc-overlay")).not.toBeNull());
        document.querySelector<HTMLButtonElement>(".gc-close")?.click();
        await expect(first).rejects.toThrow("Modal closed by user");
        expect(buttons()).toHaveLength(1);
        (buttons()[0] as HTMLButtonElement).click();
        await vi.waitFor(() => expect(document.querySelector(".gc-overlay")).not.toBeNull());
    });

    it("🛑 il revient avec l'application suivante, même après une fenêtre fermée", async () => {
        bars();
        const first = api.configure(
            configFor(A, { ui: true, credentialButton: { enabled: true } })
        );
        await vi.waitFor(() => expect(document.querySelector(".gc-overlay")).not.toBeNull());
        document.querySelector<HTMLButtonElement>(".gc-close")?.click();
        await first.catch(() => undefined);
        (await import("../credential-button.js")).uninstallCredentialButton();
        document.body.replaceChildren();
        bars();
        expect(api.reinstallCredentialButton()).toBe(true);
        expect(buttons()).toHaveLength(1);
    });
});

describe("deux API sur une même page", () => {
    it("🛑 le renouvellement de la page ne sert que SA session : le jeton de A n'atteint pas B", async () => {
        await store.save(B, "b.x.y", Date.now() + HOUR);
        await api.configure(configFor(B));
        await store.save(A, "a.x.y", Date.now() - 1000);
        sent = [];
        expect(await store.forceRefresh(A)).toEqual({ verdict: "unavailable" });
        expect(sent).toEqual([]);
        expect((await store.load(A))?.token).toBe("a.x.y");
    });

    it("🛑 un 401 de A dont le renouvellement aboutit après configure(B) n'est pas rejoué", async () => {
        await store.save(A, "a.x.y", Date.now() + HOUR);
        await store.save(B, "b.x.y", Date.now() + HOUR);
        await api.configure(configFor(A));
        let release: () => void = () => undefined;
        const gate = new Promise<void>((resolve) => (release = resolve));
        answers.set(`${A}/auth/refresh`, async () => {
            await gate;
            return json({ token: "a2.x.y", expiresIn: 3600 });
        });
        const pending = globalThis.fetch(`${A}/data`);
        await vi.waitFor(() => expect(sent.some((r) => r.url === `${A}/auth/refresh`)).toBe(true));
        await api.configure(configFor(B));
        release();
        expect((await pending).status).toBe(401);
        expect(sent.filter((r) => r.url === `${A}/data`)).toHaveLength(1);
    });

    it("🛑 deux configure() qui se chevauchent : le second l'emporte, le premier ne réinstalle rien", async () => {
        await store.save(A, "a.x.y", Date.now() - 1000);
        await store.save(B, "b.x.y", Date.now() + HOUR);
        let release: () => void = () => undefined;
        const gate = new Promise<void>((resolve) => (release = resolve));
        answers.set(`${A}/auth/refresh`, async () => {
            await gate;
            return json({ token: "a2.x.y", expiresIn: 3600 });
        });
        answers.set(`${B}/data`, () => json({}));
        const first = api.configure(configFor(A));
        await vi.waitFor(() => expect(sent.some((r) => r.url === `${A}/auth/refresh`)).toBe(true));
        await api.configure(configFor(B));
        release();
        await first;
        sent = [];
        await globalThis.fetch(`${B}/data`);
        expect(sent[0]?.bearer).toBe("Bearer b.x.y");
    });

    it("🛑 la fin de session d'une autre API n'ouvre pas la fenêtre de celle-ci", async () => {
        await store.save(A, "a.x.y", Date.now() + HOUR);
        await api.configure(configFor(A, { ui: true }));
        document.dispatchEvent(
            new CustomEvent("geoleaf:connector:auth-error", { detail: { baseUrl: B, error: "x" } })
        );
        await tick(20);
        expect(document.querySelector(".gc-overlay")).toBeNull();
        document.dispatchEvent(
            new CustomEvent("geoleaf:connector:auth-error", { detail: { baseUrl: A, error: "x" } })
        );
        await vi.waitFor(() => expect(document.querySelector(".gc-overlay")).not.toBeNull());
    });
});

describe("la reconnexion guidée", () => {
    const die = () =>
        document.dispatchEvent(
            new CustomEvent("geoleaf:connector:auth-error", { detail: { baseUrl: A, error: "x" } })
        );

    it("🛑 fermée par l'utilisateur, elle ne laisse pas de rejet non capté", async () => {
        const unhandled = vi.fn();
        process.on("unhandledRejection", unhandled);
        await store.save(A, "a.x.y", Date.now() + HOUR);
        await api.configure(configFor(A, { ui: true }));
        die();
        await vi.waitFor(() => expect(document.querySelector(".gc-overlay")).not.toBeNull());
        document.querySelector<HTMLButtonElement>(".gc-close")?.click();
        await tick(20);
        process.off("unhandledRejection", unhandled);
        expect(unhandled).not.toHaveBeenCalled();
    });

    it("🛑 une session revenue d'ailleurs referme la fenêtre — de SA session seulement", async () => {
        await store.save(A, "a.x.y", Date.now() + HOUR);
        await api.configure(configFor(A, { ui: true }));
        const opened = api.openLoginModal();
        await vi.waitFor(() => expect(document.querySelector(".gc-overlay")).not.toBeNull());
        const back = (baseUrl: string) =>
            document.dispatchEvent(
                new CustomEvent("geoleaf:connector:token-refreshed", { detail: { baseUrl } })
            );
        back(B);
        expect(document.querySelector(".gc-overlay")).not.toBeNull();
        back(A);
        expect(document.querySelector(".gc-overlay")).toBeNull();
        await expect(opened).resolves.toBeUndefined();
    });

    it("🛑 un mount() qui jette une fois ne la condamne pas", async () => {
        vi.spyOn(console, "warn").mockImplementation(() => undefined);
        const panel = document.createElement("div");
        document.body.appendChild(panel);
        let ready = false;
        await store.save(A, "a.x.y", Date.now() + HOUR);
        await api.configure(
            configFor(A, {
                ui: {
                    mount: () => {
                        if (!ready) throw new Error("the panel is not there yet");
                        return panel;
                    },
                },
            })
        );
        die();
        await tick(20);
        ready = true;
        die();
        await vi.waitFor(() => expect(panel.querySelector(".gc-mount")).not.toBeNull());
    });
});
