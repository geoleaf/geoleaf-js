/**
 * The sign-in window, the credential button and the end of a session, read as an assistive
 * technology reads them.
 *
 * ## The defects this pins
 *
 * - The error line was `role="alert"` AND `aria-live="polite"`, two contradictory claims, and no
 *   field said it was the one in error: a screen reader landing on the login field after a
 *   refusal heard nothing of it.
 * - A `429` counted down in that live line: thirty announcements for a thirty-second wait.
 * - The form mounted in an element of the host dropped the focus to `<body>` when it left.
 * - The credential button was named « Connexion » in every language, signed in or not.
 * - A `"pair"` session ended at its refresh token's expiry without a word before: no warning, no
 *   way to ask for more time.
 */
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import type { ConnectorConfig } from "../config.js";

const mocks = vi.hoisted(() => ({
    announce: vi.fn(),
    readSession: vi.fn(),
    getTokenSync: vi.fn<(baseUrl: string) => string | null>(() => null),
}));

vi.mock("@geoleaf/host-runtime", async (importActual) => ({
    ...(await importActual<typeof import("@geoleaf/host-runtime")>()),
    announce: mocks.announce,
}));

vi.mock("../token-store.js", () => ({
    TokenStore: {
        save: vi.fn().mockResolvedValue(undefined),
        load: vi.fn().mockResolvedValue(null),
        clear: vi.fn().mockResolvedValue(undefined),
        getTokenSync: mocks.getTokenSync,
        getTokenAsync: vi.fn().mockResolvedValue(null),
        _setRefreshFn: vi.fn(),
    },
}));

vi.mock("../session-reader.js", () => ({ readSession: mocks.readSession }));

vi.mock("../auth-client.js", () => ({
    AuthError: class AuthError extends Error {
        status?: number;
        retryAfter?: number;
        constructor(message: string, answer?: { status: number; retryAfter?: number }) {
            super(message);
            this.name = "AuthError";
            if (answer) {
                this.status = answer.status;
                if (answer.retryAfter !== undefined) this.retryAfter = answer.retryAfter;
            }
        }
    },
    AuthClient: { login: vi.fn(), refresh: vi.fn() },
}));

vi.mock("../auth-pair-client.js", () => ({ PairAuthClient: { login: vi.fn() } }));
vi.mock("../pair-session.js", () => ({ PairSessions: { establish: vi.fn() } }));

import { closeLoginModal, showLoginModal } from "../login-ui.js";
import { AuthClient, AuthError } from "../auth-client.js";
import { installCredentialButton, uninstallCredentialButton } from "../credential-button.js";
import { armSessionWarning, disarmSessionWarning } from "../session-warning.js";

// The warning comes five minutes before the end, as the module documents it.
const WARN_BEFORE_MS = 5 * 60 * 1000;

const BASE = "https://api.example.com";
const CONFIG: ConnectorConfig = { baseUrl: BASE, auth: { endpoint: `${BASE}/auth` } };
const PAIR: ConnectorConfig = {
    baseUrl: BASE,
    auth: {
        endpoint: `${BASE}/auth`,
        contract: "pair",
        refreshEndpoint: `${BASE}/refresh`,
    },
};

const input = (id: string): HTMLInputElement => document.getElementById(id) as HTMLInputElement;

function submit(login: string, password: string): void {
    input("gc-login").value = login;
    input("gc-password").value = password;
    document
        .getElementById("gc-login-form")!
        .dispatchEvent(new Event("submit", { cancelable: true }));
}

function tick(): Promise<void> {
    return new Promise((r) => setTimeout(r, 0));
}

beforeEach(() => {
    vi.clearAllMocks();
    mocks.getTokenSync.mockReturnValue(null);
});

afterEach(() => {
    closeLoginModal();
    disarmSessionWarning();
    uninstallCredentialButton();
    vi.useRealTimers();
    document.body.innerHTML = "";
    delete (globalThis as { GeoLeaf?: unknown }).GeoLeaf;
});

describe("sign-in window — errors", () => {
    it("the error line is an alert, and only that", () => {
        showLoginModal(CONFIG).catch(() => undefined);
        const error = document.getElementById("gc-error")!;
        expect(error.getAttribute("role")).toBe("alert");
        expect(error.hasAttribute("aria-live")).toBe(false);
    });

    it("marks the empty field invalid and describes it by the error", () => {
        showLoginModal(CONFIG).catch(() => undefined);
        submit("user", "");
        expect(input("gc-password").getAttribute("aria-invalid")).toBe("true");
        expect(input("gc-password").getAttribute("aria-describedby")).toBe("gc-error");
        expect(input("gc-login").hasAttribute("aria-invalid")).toBe(false);
    });

    it("marks both fields after refused credentials, and clears them at the next try", async () => {
        vi.mocked(AuthClient.login).mockRejectedValueOnce(new AuthError("Invalid credentials"));
        showLoginModal(CONFIG).catch(() => undefined);
        submit("user", "wrong");
        await tick();
        expect(input("gc-login").getAttribute("aria-invalid")).toBe("true");
        expect(input("gc-password").getAttribute("aria-invalid")).toBe("true");
        vi.mocked(AuthClient.login).mockReturnValueOnce(new Promise(() => undefined));
        submit("user", "right");
        expect(input("gc-login").hasAttribute("aria-invalid")).toBe(false);
        expect(input("gc-login").hasAttribute("aria-describedby")).toBe(false);
    });

    it("a 429 counts down out of any live region, announced when it starts and when it ends", async () => {
        vi.useFakeTimers();
        vi.mocked(AuthClient.login).mockRejectedValueOnce(
            new AuthError("Too many attempts", { status: 429, retryAfter: 3 })
        );
        showLoginModal(CONFIG).catch(() => undefined);
        submit("user", "pw");
        await vi.advanceTimersByTimeAsync(0);
        const hold = document.getElementById("gc-hold")!;
        expect(hold.hidden).toBe(false);
        expect(hold.closest("[aria-live], [role=alert], [role=status]")).toBeNull();
        expect(mocks.announce).toHaveBeenCalledTimes(1);
        await vi.advanceTimersByTimeAsync(3000);
        expect(mocks.announce).toHaveBeenCalledTimes(2);
        expect(hold.hidden).toBe(true);
    });
});

describe("sign-in window — mounted in the host", () => {
    it("gives the focus back to where it was when the form leaves with it", () => {
        const opener = document.createElement("button");
        const panel = document.createElement("aside");
        document.body.append(opener, panel);
        opener.focus();
        showLoginModal({
            baseUrl: BASE,
            auth: { endpoint: `${BASE}/auth`, ui: { mount: panel } },
        }).catch(() => undefined);
        input("gc-login").focus();
        input("gc-login").dispatchEvent(
            new KeyboardEvent("keydown", { key: "Escape", bubbles: true })
        );
        expect(panel.querySelector("#gc-login")).toBeNull();
        expect(document.activeElement).toBe(opener);
    });
});

describe("credential button — named after the session", () => {
    const BUTTON: ConnectorConfig = {
        baseUrl: BASE,
        auth: { endpoint: `${BASE}/auth`, credentialButton: { enabled: true } },
    };

    function mountBar(): void {
        const tabs = document.createElement("div");
        tabs.className = "gl-rp-tabs";
        document.body.appendChild(tabs);
    }

    it("takes its name from the active language", () => {
        (globalThis as { GeoLeaf?: unknown }).GeoLeaf = {
            I18n: { getLabel: (k: string) => (k === "connector.button.signIn" ? "Sign in" : k) },
        };
        mountBar();
        installCredentialButton(BUTTON);
        expect(document.querySelector(".gc-credential-btn")?.getAttribute("aria-label")).toBe(
            "Sign in"
        );
    });

    it("says the session is open once it is, and no more once it ended", () => {
        mountBar();
        installCredentialButton(BUTTON);
        const btn = document.querySelector(".gc-credential-btn")!;
        expect(btn.getAttribute("aria-label")).toBe("Connexion");
        document.dispatchEvent(
            new CustomEvent("geoleaf:connector:authenticated", { detail: { baseUrl: BASE } })
        );
        expect(btn.getAttribute("aria-label")).toBe("Session ouverte");
        document.dispatchEvent(
            new CustomEvent("geoleaf:connector:signed-out", { detail: { baseUrl: BASE } })
        );
        expect(btn.getAttribute("aria-label")).toBe("Connexion");
    });
});

describe("end of a pair session — said before it comes", () => {
    it("warns before the refresh token's expiry, in a named alert dialog", async () => {
        vi.useFakeTimers();
        const expiresAt = Date.now() + WARN_BEFORE_MS + 60_000;
        mocks.readSession.mockResolvedValue({ state: "valid", expiresAt });
        armSessionWarning(PAIR);
        await vi.advanceTimersByTimeAsync(59_000);
        expect(document.querySelector('[role="alertdialog"]')).toBeNull();
        await vi.advanceTimersByTimeAsync(1_000);
        const dialog = document.querySelector<HTMLElement>('[role="alertdialog"]')!;
        expect(dialog).not.toBeNull();
        const title = document.getElementById(dialog.getAttribute("aria-labelledby")!);
        expect(title?.textContent).toBe("Votre session va expirer");
        expect(document.activeElement?.textContent).toBe("Prolonger la session");
    });

    it("« extend » opens the sign-in, before the end", async () => {
        mocks.readSession.mockResolvedValue({ state: "valid", expiresAt: Date.now() + 1000 });
        armSessionWarning(PAIR);
        await tick();
        (document.activeElement as HTMLButtonElement).click();
        expect(document.querySelector('[role="alertdialog"]')).toBeNull();
        expect(document.getElementById("gc-login")).not.toBeNull();
    });

    it("closes when the session ends meanwhile", async () => {
        mocks.readSession.mockResolvedValue({ state: "valid", expiresAt: Date.now() + 1000 });
        armSessionWarning(PAIR);
        await tick();
        expect(document.querySelector('[role="alertdialog"]')).not.toBeNull();
        mocks.readSession.mockResolvedValue({ state: "absent", expiresAt: null });
        document.dispatchEvent(
            new CustomEvent("geoleaf:connector:signed-out", { detail: { baseUrl: BASE } })
        );
        await tick();
        expect(document.querySelector('[role="alertdialog"]')).toBeNull();
    });

    it("says nothing for a session it does not hold the end of", async () => {
        mocks.readSession.mockResolvedValue({ state: "valid", expiresAt: Date.now() + 1000 });
        armSessionWarning(CONFIG);
        armSessionWarning({ ...PAIR, getToken: () => "host" });
        await tick();
        expect(mocks.readSession).not.toHaveBeenCalled();
        expect(document.querySelector('[role="alertdialog"]')).toBeNull();
    });
});
