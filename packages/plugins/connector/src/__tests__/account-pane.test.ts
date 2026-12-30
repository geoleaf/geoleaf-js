/**
 * The account of the settings: the form while there is no session, the session once there is one,
 * and what the function does when the session is not this plugin's.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createFakeInterface } from "@geoleaf/build-config/vitest/fake-interface.mjs";
import type { ConnectorConfig } from "../config.js";

const mocks = vi.hoisted(() => {
    const session: { token: string | null } = { token: null };
    return { session, signOut: vi.fn(() => Promise.resolve()) };
});

vi.mock("../token-store.js", () => ({
    TokenStore: {
        getTokenSync: () => mocks.session.token,
        getTokenAsync: () => Promise.resolve(mocks.session.token),
    },
}));
vi.mock("../session-sign-out.js", () => ({ signOut: mocks.signOut }));

import {
    ACCOUNT,
    isAccountWanted,
    offerAccount,
    openAccount,
    withdrawAccount,
} from "../account-pane.js";
import { closeLoginModal } from "../login-ui.js";

const BASE = "https://api.example.com";
const CONFIG: ConnectorConfig = {
    baseUrl: BASE,
    auth: { endpoint: `${BASE}/auth`, credentialButton: { enabled: true } },
};

let page: ReturnType<typeof createFakeInterface>;
const info = vi.fn();
const clicked = vi.fn();
const onClicked = (event: Event): void => void clicked((event as CustomEvent).detail);

const form = (): Element | null => document.querySelector(".gc-account #gc-login-form");
const signOutBtn = (): HTMLButtonElement | null =>
    page.holder.querySelector<HTMLButtonElement>(".gc-account__sign-out");
const tell = (name: string, baseUrl = BASE): void =>
    void document.dispatchEvent(
        new CustomEvent(`geoleaf:connector:${name}`, { detail: { baseUrl } })
    );

beforeEach(() => {
    mocks.session.token = null;
    page = createFakeInterface();
    vi.stubGlobal("GeoLeaf", { UI: page.UI, _UINotifications: { info } });
    document.addEventListener("geoleaf:connector:credential-button-clicked", onClicked);
});

afterEach(() => {
    withdrawAccount();
    closeLoginModal();
    document.removeEventListener("geoleaf:connector:credential-button-clicked", onClicked);
    vi.unstubAllGlobals();
    vi.clearAllMocks();
    document.body.replaceChildren();
});

describe("isAccountWanted", () => {
    it.each([
        ["the configuration asks for it", CONFIG, {}, true],
        ["the profile asks for it", null, { showCredentialButton: true }, true],
        ["nobody asks for it", { baseUrl: BASE }, {}, false],
    ] as const)("%s", (_when, config, ui, isWanted) => {
        vi.stubGlobal("GeoLeaf", { Config: { getActiveProfile: () => ({ ui }) } });
        expect(isAccountWanted(config)).toBe(isWanted);
    });
});

describe("without a session", () => {
    it("shows the form in the panel, not over the page", async () => {
        offerAccount(CONFIG);
        await openAccount();
        expect(page.UI.getOpenPanel()).toBe(ACCOUNT);
        expect(form()).not.toBeNull();
        expect(document.querySelector("[aria-modal]")).toBeNull();
        expect(signOutBtn()?.hidden).toBe(true);
        expect(clicked).toHaveBeenCalledWith({ baseUrl: BASE, authenticated: false });
    });

    it("🛑 the form leaves with the panel, and comes back with it", async () => {
        offerAccount(CONFIG);
        await openAccount();
        page.UI.closePane();
        expect(form()).toBeNull();
        await openAccount();
        expect(form()).not.toBeNull();
    });

    it("Escape in the form closes the panel", async () => {
        offerAccount(CONFIG);
        await openAccount();
        form()?.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
        await vi.waitFor(() => expect(page.UI.getOpenPanel()).toBeNull());
    });

    it("leaves the form where the host has put it", async () => {
        const mount = document.createElement("aside");
        document.body.append(mount);
        offerAccount({
            ...CONFIG,
            auth: { endpoint: `${BASE}/auth`, credentialButton: { enabled: true }, ui: { mount } },
        });
        void openAccount();
        await vi.waitFor(() => expect(mount.querySelector("#gc-login-form")).not.toBeNull());
        expect(page.UI.getOpenPanel()).toBeNull();
    });
});

describe("with a session", () => {
    it("says it is open, and ends it on demand", async () => {
        mocks.session.token = "tok";
        offerAccount(CONFIG);
        await openAccount();
        expect(form()).toBeNull();
        expect(page.holder.querySelector('[role="status"]')?.textContent).toBe("Session ouverte");
        signOutBtn()?.click();
        expect(mocks.signOut).toHaveBeenCalledWith(CONFIG);
    });

    it("follows the session while it is on screen — its own, and no other", async () => {
        mocks.session.token = "tok";
        offerAccount(CONFIG);
        await openAccount();
        mocks.session.token = null;
        tell("signed-out", "https://other.example.com");
        expect(form()).toBeNull();
        tell("signed-out");
        expect(form()).not.toBeNull();
        mocks.session.token = "tok";
        tell("token-refreshed");
        expect(form()).toBeNull();
        expect(signOutBtn()?.hidden).toBe(false);
    });
});

describe("when the session is not this plugin's", () => {
    it("without configure(): the page is told, and nothing opens", async () => {
        await openAccount();
        expect(clicked).toHaveBeenCalledTimes(1);
        expect(page.UI.getOpenPanel()).toBeNull();
    });

    it.each([
        ["no token: says who manages it", null, 1],
        ["a token: nothing to say", "tok", 0],
    ])("getToken mode, %s", async (_when, token, said) => {
        offerAccount({
            baseUrl: BASE,
            getToken: () => Promise.resolve(token),
            auth: { credentialButton: { enabled: true } },
        } as ConnectorConfig);
        await openAccount();
        expect(clicked).toHaveBeenCalledWith({ baseUrl: BASE, authenticated: token !== null });
        expect(info).toHaveBeenCalledTimes(said);
        expect(page.UI.getOpenPanel()).toBeNull();
    });
});

it("withdrawn, it leaves the page and stops following the session", async () => {
    offerAccount(CONFIG);
    await openAccount();
    withdrawAccount();
    expect(document.querySelector(".gc-account")).toBeNull();
    expect(form()).toBeNull();
    expect(() => tell("signed-out")).not.toThrow();
});
