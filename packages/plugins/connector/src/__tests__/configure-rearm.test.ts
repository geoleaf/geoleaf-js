/**
 * configure-rearm.test.ts — a second `configure()` closes the channels the first one opened and
 * the new contract does not use.
 *
 * `configure()` arms a channel per contract: the sign-outs of the other tabs under `"token"`, the
 * pairs the other tabs renew under `"pair"`. A page that reconfigures — the host takes the token
 * over with `getToken`, or the contract changes — must stop listening on the one it left: a
 * channel left open goes on ending, or replacing, a session this plugin no longer holds.
 *
 * Real API and channels; `fetch` and IndexedDB are doubled, `BroadcastChannel` is counted by name.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { BroadcastChannel as NodeBroadcastChannel } from "node:worker_threads";
import { makeIDBDouble } from "./helpers/idb-double.js";
import type { ConnectorConfig } from "../config.js";

const BASE = "https://api.example.com";
const AUTH = `${BASE}/auth`;
const SIGN_OUT = "geoleaf-connector-token";
const PAIR = "geoleaf-connector";

const TOKEN: ConnectorConfig = {
    baseUrl: BASE,
    auth: { endpoint: AUTH, requireSession: false },
};
const PAIRED: ConnectorConfig = {
    baseUrl: BASE,
    auth: {
        endpoint: AUTH,
        contract: "pair",
        refreshEndpoint: `${AUTH}/refresh`,
        requireSession: false,
    },
};
const HOSTED: ConnectorConfig = { baseUrl: BASE, getToken: async () => "host.token.sig" };

/** The channels open right now, by name. */
const open = new Map<string, number>();
const count = (name: string): number => open.get(name) ?? 0;

class CountedChannel extends NodeBroadcastChannel {
    readonly #name: string;
    #closed = false;
    constructor(name: string) {
        super(name);
        this.#name = name;
        open.set(name, count(name) + 1);
    }
    override close(): void {
        if (!this.#closed) open.set(this.#name, count(this.#name) - 1);
        this.#closed = true;
        super.close();
    }
}

let api: typeof import("../connector-api.js");

beforeEach(async () => {
    open.clear();
    vi.resetModules();
    vi.stubGlobal(
        "fetch",
        vi.fn(async () => new Response("{}", { status: 200 }))
    );
    vi.stubGlobal("indexedDB", makeIDBDouble());
    vi.stubGlobal("BroadcastChannel", CountedChannel);
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    api = await import("../connector-api.js");
});

afterEach(async () => {
    (await import("../sign-out-channel.js")).disarmSignOutChannel();
    (await import("../pair-session.js")).PairSessions.disarmChannel();
    (await import("../fetch-interceptor.js")).uninstall();
    (await import("../session-resume.js")).disarmSessionResume();
    (await import("../renewal-retry.js")).disarmRenewalRetry();
    (await import("../credential-button.js")).uninstallCredentialButton();
    delete (globalThis as Record<string, unknown>)["__GEOLEAF_WORKER_HEADERS_HOOK__"];
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe("configure() — les canaux du contrat quitté sont fermés", () => {
    it("🛑 l'hôte reprend le jeton (getToken) : l'écoute des déconnexions se ferme", async () => {
        await api.configure(TOKEN);
        expect(count(SIGN_OUT)).toBe(1);
        await api.configure(HOSTED);
        expect(count(SIGN_OUT)).toBe(0);
    });

    it("🛑 le contrat « pair » est quitté : le canal des paires se ferme", async () => {
        await api.configure(PAIRED);
        expect(count(PAIR)).toBe(1);
        expect(count(SIGN_OUT)).toBe(0);
        await api.configure(TOKEN);
        expect(count(PAIR)).toBe(0);
        expect(count(SIGN_OUT)).toBe(1);
    });
});
