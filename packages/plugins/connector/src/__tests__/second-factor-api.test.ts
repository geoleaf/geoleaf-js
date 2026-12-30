/**
 * `GeoLeaf.Connector.signIn()` and `confirmSecondFactor()`: the sign-in without the window, for a
 * host that keeps its own screen. The exchanges themselves are `second-factor.test.ts`'s; this
 * suite holds what the namespace adds — the configuration it reads, and what it tells the host.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import type { ConnectorConfig } from "../config.js";

vi.mock("../token-store.js", () => ({
    TokenStore: {
        save: vi.fn().mockResolvedValue(undefined),
        saveIfCurrent: vi.fn().mockResolvedValue(true),
        load: vi.fn().mockResolvedValue(null),
        clear: vi.fn().mockResolvedValue(undefined),
        getTokenSync: vi.fn().mockReturnValue(null),
        getTokenAsync: vi.fn().mockResolvedValue(null),
        resolveSession: vi.fn().mockResolvedValue({ token: null, verdict: "absent" }),
        declareSessionDead: vi.fn().mockResolvedValue(true),
        // The session reader runs after a pair configure() and after a sign-in.
        readPairRecord: vi.fn().mockResolvedValue(null),
        _setRefreshFn: vi.fn(),
    },
}));
vi.mock("../login-ui.js", () => ({
    openLogin: vi.fn().mockResolvedValue(undefined),
    closeLoginModal: vi.fn(),
}));
vi.mock("../fetch-interceptor.js", () => ({
    install: vi.fn(),
    uninstall: vi.fn(),
    getWorkerHeaders: vi.fn().mockReturnValue(undefined),
}));
vi.mock("../maplibre-bridge.js", () => ({ installMapLibreBridge: vi.fn() }));
vi.mock("../account-pane.js", () => ({
    ACCOUNT: "connector.account",
    isAccountWanted: vi.fn(() => false),
    openAccount: vi.fn(),
    offerAccount: vi.fn(),
    withdrawAccount: vi.fn(),
}));
vi.mock("../sign-in.js", async (importOriginal) => ({
    ...(await importOriginal<typeof import("../sign-in.js")>()),
    signInWith: vi.fn(),
    confirmSignIn: vi.fn().mockResolvedValue(undefined),
}));

const BASE = "https://api.example.com";
const CONFIG: ConnectorConfig = {
    baseUrl: BASE,
    auth: {
        endpoint: `${BASE}/auth/token`,
        contract: "pair",
        refreshEndpoint: `${BASE}/auth/refresh`,
        requireSession: false,
        secondFactor: { refusalCode: "second_factor_required" },
    },
};

interface Api {
    configure(config: ConnectorConfig): Promise<void>;
    signIn(login: string, password: string): Promise<unknown>;
    confirmSecondFactor(challenge: string, code: string): Promise<void>;
}

let Connector: Api;
let signIn: typeof import("../sign-in.js");
let authenticated: Event[];
const onAuthenticated = (e: Event): void => {
    authenticated.push(e);
};

beforeEach(async () => {
    vi.resetModules();
    vi.clearAllMocks();
    (globalThis as Record<string, unknown>)["GeoLeaf"] = { plugins: { register: vi.fn() } };
    await import("../entry.js");
    Connector = ((globalThis as Record<string, unknown>)["GeoLeaf"] as Record<string, unknown>)[
        "Connector"
    ] as Api;
    signIn = await import("../sign-in.js");
    authenticated = [];
    document.addEventListener("geoleaf:connector:authenticated", onAuthenticated);
});

afterEach(() => {
    document.removeEventListener("geoleaf:connector:authenticated", onAuthenticated);
    delete (globalThis as Record<string, unknown>)["GeoLeaf"];
    delete (globalThis as Record<string, unknown>)["__GEOLEAF_WORKER_HEADERS_HOOK__"];
});

describe("GeoLeaf.Connector.signIn / confirmSecondFactor", () => {
    it("refusent de partir avant un configure() portant auth", async () => {
        await expect(Connector.signIn("u", "p")).rejects.toThrow(/signIn\(\) requires auth/);
        await expect(Connector.confirmSecondFactor("c", "1")).rejects.toThrow(
            /confirmSecondFactor\(\) requires auth/
        );
        expect(signIn.signInWith).not.toHaveBeenCalled();
    });

    it("un second temps demandé : le défi rendu, rien d'annoncé", async () => {
        await Connector.configure(CONFIG);
        vi.mocked(signIn.signInWith).mockResolvedValue({
            status: "second-factor",
            challenge: "chal",
            expiresIn: 300,
        });
        await expect(Connector.signIn("user", "pw")).resolves.toEqual({
            status: "second-factor",
            challenge: "chal",
            expiresIn: 300,
        });
        expect(vi.mocked(signIn.signInWith).mock.calls[0]?.slice(1)).toEqual(["user", "pw"]);
        expect(authenticated).toHaveLength(0);
    });

    it("le code accepté : la session stockée est annoncée", async () => {
        await Connector.configure(CONFIG);
        await Connector.confirmSecondFactor("chal", "123456");
        expect(vi.mocked(signIn.confirmSignIn).mock.calls[0]?.slice(1)).toEqual(["chal", "123456"]);
        expect(authenticated).toHaveLength(1);
        expect((authenticated[0] as CustomEvent).detail).toEqual({ baseUrl: BASE });
    });

    it("une connexion en un temps est annoncée ; un refus remonte sans annonce", async () => {
        await Connector.configure(CONFIG);
        vi.mocked(signIn.signInWith).mockResolvedValueOnce({ status: "signed-in" });
        await expect(Connector.signIn("user", "pw")).resolves.toEqual({ status: "signed-in" });
        expect(authenticated).toHaveLength(1);
        vi.mocked(signIn.confirmSignIn).mockRejectedValueOnce(new Error("Invalid credentials"));
        await expect(Connector.confirmSecondFactor("chal", "000000")).rejects.toThrow(
            "Invalid credentials"
        );
        expect(authenticated).toHaveLength(1);
    });
});
