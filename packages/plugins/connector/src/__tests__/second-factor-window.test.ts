/**
 * The login window's second step (`auth.secondFactor`): the code field, a wrong code, an expired
 * challenge, starting again — and what the host is told.
 *
 * 🛑 The challenge, the code and the password never reach the DOM's attributes, an event or the
 * console: a describe reads them all.
 */

import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import type { ConnectorConfig } from "../config.js";

vi.mock("../token-store.js", () => ({
    TokenStore: {
        save: vi.fn().mockResolvedValue(undefined),
        load: vi.fn().mockResolvedValue(null),
        clear: vi.fn().mockResolvedValue(undefined),
        getTokenSync: vi.fn().mockReturnValue(null),
        getTokenAsync: vi.fn().mockResolvedValue(null),
        _setRefreshFn: vi.fn(),
    },
}));

vi.mock("../pair-session.js", () => ({
    PairSessions: { establish: vi.fn().mockResolvedValue(undefined) },
}));

import { showLoginModal } from "../login-ui.js";
import { PairSessions } from "../pair-session.js";

const BASE = "https://api.example.com";
const LOGIN_URL = `${BASE}/auth/token`;
const PASSWORD = "s3cret-pw";
const CHALLENGE = "chal-0paque";
const CODE = "654321";
const PAIR = { access_token: "at-1", refresh_token: "rt-1", expires_in: 900 };

let panel: HTMLElement;
let events: { type: string; detail: unknown }[];
const record = (e: Event): void => {
    events.push({ type: e.type, detail: (e as CustomEvent).detail });
};
const EVENTS = ["geoleaf:connector:login-failed", "geoleaf:connector:authenticated"];

const config = (secondFactor: Record<string, unknown> = {}): ConnectorConfig => ({
    baseUrl: BASE,
    auth: {
        endpoint: LOGIN_URL,
        contract: "pair",
        refreshEndpoint: `${BASE}/auth/refresh`,
        ui: { mount: panel },
        secondFactor: {
            refusalCode: "second_factor_required",
            invalidCodeRefusal: "invalid_code",
            expiredRefusal: "challenge_expired",
            ...secondFactor,
        },
    },
});

function answer(status: number, body: unknown) {
    return {
        ok: status >= 200 && status < 300,
        status,
        headers: { get: () => "application/json" },
        text: () => Promise.resolve(JSON.stringify(body)),
    };
}

const challenged = (expiresIn = 300) =>
    answer(403, { code: "second_factor_required", challenge: CHALLENGE, expires_in: expiresIn });

/** `fetch` answers `replies` in turn. */
function server(...replies: ReturnType<typeof answer>[]) {
    const fetchFn = vi.fn();
    for (const r of replies) fetchFn.mockResolvedValueOnce(r);
    vi.stubGlobal("fetch", fetchFn);
    return fetchFn;
}

const byId = <T extends HTMLElement>(id: string) => document.getElementById(id) as T | null;
const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

function submit(): void {
    byId("gc-login-form")!.dispatchEvent(new Event("submit", { cancelable: true }));
}

async function passwordStep(): Promise<void> {
    // The window focuses the identifier on its first frame: a user types after it.
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    byId<HTMLInputElement>("gc-login")!.value = "user";
    byId<HTMLInputElement>("gc-password")!.value = PASSWORD;
    submit();
    await flush();
    await flush();
}

async function typeCode(code = CODE): Promise<void> {
    byId<HTMLInputElement>("gc-code")!.value = code;
    submit();
    await flush();
    await flush();
}

beforeEach(() => {
    panel = document.createElement("aside");
    document.body.appendChild(panel);
    events = [];
    for (const type of EVENTS) document.addEventListener(type, record);
});

afterEach(() => {
    for (const type of EVENTS) document.removeEventListener(type, record);
    panel.remove();
    document.body.innerHTML = "";
    vi.unstubAllGlobals();
    vi.clearAllMocks();
    vi.useRealTimers();
});

describe("le second temps de la fenêtre", () => {
    it("après le mot de passe, un champ code numérique remplace les deux champs", async () => {
        server(challenged());
        void showLoginModal(config()).catch(() => undefined);
        await passwordStep();
        const code = byId<HTMLInputElement>("gc-code");
        expect(code).not.toBeNull();
        expect(code!.inputMode).toBe("numeric");
        expect(code!.getAttribute("autocomplete")).toBe("one-time-code");
        expect(document.activeElement).toBe(code);
        expect(byId("gc-login")!.hidden).toBe(true);
        expect(byId("gc-password")!.hidden).toBe(true);
        expect(document.querySelector('label[for="gc-password"]')!.hasAttribute("hidden")).toBe(
            true
        );
        expect(document.querySelector("#gc-login-form button[type=submit]")!.textContent).toBe(
            "Valider"
        );
        expect(document.querySelector(".gc-restart")).not.toBeNull();
        expect(events).toEqual([]);
    });

    it("un bon code ouvre la session, dit authenticated et ferme la fenêtre", async () => {
        const fetchFn = server(challenged(), answer(200, PAIR));
        const promise = showLoginModal(config());
        await passwordStep();
        await typeCode();
        await promise;
        const second = fetchFn.mock.calls[1] as [string, RequestInit];
        expect(second[0]).toBe(LOGIN_URL);
        expect(JSON.parse(String(second[1].body))).toEqual({ challenge: CHALLENGE, code: CODE });
        expect(PairSessions.establish).toHaveBeenCalledWith(
            BASE,
            { accessToken: "at-1", refreshToken: "rt-1", expiresIn: 900 },
            expect.any(Object),
            // The subject of the FIRST step: the second carries no identifier.
            expect.stringMatching(/^[0-9a-f]{64}$/)
        );
        expect(events.map((e) => e.type)).toEqual(["geoleaf:connector:authenticated"]);
        expect(byId("gc-login-form")).toBeNull();
    });

    it("un code faux garde le défi : message, champ marqué, un second essai part avec lui", async () => {
        const fetchFn = server(
            challenged(),
            answer(401, { code: "invalid_code" }),
            answer(200, PAIR)
        );
        const promise = showLoginModal(config());
        await passwordStep();
        await typeCode("000000");
        const code = byId<HTMLInputElement>("gc-code")!;
        expect(byId("gc-error")!.textContent).toContain("Code incorrect");
        expect(code.getAttribute("aria-invalid")).toBe("true");
        expect(code.value).toBe("");
        expect(events).toEqual([
            {
                type: "geoleaf:connector:login-failed",
                detail: expect.objectContaining({ status: 401, code: "invalid_code" }),
            },
        ]);
        await typeCode();
        await promise;
        expect(
            JSON.parse(String((fetchFn.mock.calls[2] as [string, RequestInit])[1].body))
        ).toEqual({ challenge: CHALLENGE, code: CODE });
    });

    it("un défi expiré côté serveur ramène au mot de passe, avec un message", async () => {
        server(challenged(), answer(401, { code: "challenge_expired" }));
        void showLoginModal(config()).catch(() => undefined);
        await passwordStep();
        await typeCode();
        expect(byId("gc-code")).toBeNull();
        expect(byId("gc-password")!.hidden).toBe(false);
        expect(document.activeElement).toBe(byId("gc-password"));
        expect(byId("gc-error")!.textContent).toContain("expiré");
        expect(events[0]?.detail).toMatchObject({ status: 401, code: "challenge_expired" });
        expect(document.querySelector("#gc-login-form button[type=submit]")!.textContent).toBe(
            "Se connecter"
        );
    });

    it("« Recommencer » revient au mot de passe sans rien envoyer", async () => {
        const fetchFn = server(challenged());
        void showLoginModal(config()).catch(() => undefined);
        await passwordStep();
        (document.querySelector(".gc-restart") as HTMLButtonElement).click();
        expect(byId("gc-code")).toBeNull();
        expect(document.querySelector(".gc-restart")).toBeNull();
        expect(byId("gc-login")!.hidden).toBe(false);
        expect(byId("gc-error")!.hidden).toBe(true);
        expect(fetchFn).toHaveBeenCalledTimes(1);
    });

    it("un code vide n'envoie rien", async () => {
        const fetchFn = server(challenged());
        void showLoginModal(config()).catch(() => undefined);
        await passwordStep();
        await typeCode("  ");
        expect(byId("gc-error")!.textContent).toContain("Saisissez le code");
        expect(fetchFn).toHaveBeenCalledTimes(1);
    });

    it("un réseau absent au second temps garde le défi et le dit", async () => {
        const fetchFn = server(challenged());
        fetchFn.mockRejectedValueOnce(new TypeError("Failed to fetch"));
        void showLoginModal(config()).catch(() => undefined);
        await passwordStep();
        await typeCode();
        expect(byId("gc-code")).not.toBeNull();
        expect(byId("gc-error")!.textContent).toContain("Serveur inaccessible");
        expect(document.querySelector("#gc-login-form button[type=submit]")!.textContent).toBe(
            "Valider"
        );
    });

    it("sans le réglage, le 403 reste un refus affiché, comme avant", async () => {
        server(challenged());
        const base = config();
        delete (base.auth as { secondFactor?: unknown }).secondFactor;
        void showLoginModal(base).catch(() => undefined);
        await passwordStep();
        expect(byId("gc-code")).toBeNull();
        expect(byId("gc-error")!.textContent).toContain("403");
    });
});

describe("la durée locale du défi", () => {
    it("ramène au mot de passe une fois écoulée", async () => {
        vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
        server(challenged(60));
        void showLoginModal(config()).catch(() => undefined);
        byId<HTMLInputElement>("gc-login")!.value = "user";
        byId<HTMLInputElement>("gc-password")!.value = PASSWORD;
        submit();
        await vi.advanceTimersByTimeAsync(0);
        await vi.advanceTimersByTimeAsync(0);
        expect(byId("gc-code")).not.toBeNull();
        await vi.advanceTimersByTimeAsync(59_000);
        expect(byId("gc-code")).not.toBeNull();
        await vi.advanceTimersByTimeAsync(1_000);
        expect(byId("gc-code")).toBeNull();
        expect(byId("gc-error")!.textContent).toContain("expiré");
    });
});

describe("🛑 aucun secret hors du formulaire", () => {
    it("ni mot de passe, ni défi, ni code dans le DOM, les événements ou la console", async () => {
        const warn = vi.spyOn(console, "warn");
        const error = vi.spyOn(console, "error");
        server(
            challenged(),
            answer(401, { code: "invalid_code", challenge: CHALLENGE, echoed: CODE }),
            answer(401, { code: "challenge_expired", challenge: CHALLENGE })
        );
        void showLoginModal(config()).catch(() => undefined);
        await passwordStep();
        const duringStep = panel.outerHTML;
        await typeCode();
        await typeCode();
        const seen = [
            duringStep,
            panel.outerHTML,
            JSON.stringify(events),
            JSON.stringify(warn.mock.calls),
            JSON.stringify(error.mock.calls),
        ].join("\n");
        for (const secret of [PASSWORD, CHALLENGE, CODE]) expect(seen).not.toContain(secret);
        expect(events).toHaveLength(2);
    });
});
