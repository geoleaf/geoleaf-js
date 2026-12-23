/**
 * The write session, told to the core's pre-departure check.
 *
 * The core authenticates nothing: it cannot know whether captures made off-network will reach
 * the server. When this plugin holds the session (`auth.endpoint`), it registers a reader in the
 * slot the core opens (`GeoLeaf.Sync.registerSessionReader`). What is judged here: the reader
 * says the session as stored — absent, valid, expired — and 🛑 NEVER renews it: a check made
 * before leaving writes nothing, and the store's `resolveSession` would renew an expired token.
 * The real store runs, over the in-memory IndexedDB double.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { TokenStore } from "../token-store.js";
import { registerSessionReader } from "../session-reader.js";
import type { ConnectorConfig } from "../config.js";
import { makeIDBDouble } from "./helpers/idb-double.js";

const BASE = "https://api.example.com";
const TOKEN = "eyJzdG9yZWQ.payload.sig";
const AUTH: ConnectorConfig = { baseUrl: BASE, auth: { endpoint: `${BASE}/auth` } };
const HOST: ConnectorConfig = { baseUrl: BASE, getToken: () => "host-token" };

type Reader = () => Promise<unknown>;

let idb: ReturnType<typeof makeIDBDouble>;
let registered: Reader | null;
const slot = vi.fn((reader: Reader) => {
    registered = reader;
});

beforeEach(async () => {
    idb = makeIDBDouble();
    vi.stubGlobal("indexedDB", idb);
    vi.stubGlobal("GeoLeaf", { Sync: { registerSessionReader: slot } });
    registered = null;
    slot.mockClear();
    await TokenStore.clear(BASE);
});

afterEach(async () => {
    await TokenStore.clear(BASE);
    TokenStore._setRefreshFn(null);
    vi.unstubAllGlobals();
});

describe("what the reader says", () => {
    it("absent — nothing stored: captures will wait for a sign-in", async () => {
        registerSessionReader(() => AUTH);
        expect(await registered?.()).toEqual({ state: "absent", expiresAt: null, subject: null });
    });

    it("valid — the stored token and its expiry, read from the database", async () => {
        const expiresAt = Date.now() + 3_600_000;
        idb._db.set(BASE, { baseUrl: BASE, token: TOKEN, expiresAt });
        registerSessionReader(() => AUTH);
        expect(await registered?.()).toEqual({ state: "valid", expiresAt, subject: null });
    });

    it("🛑 expired — and read WITHOUT renewing: no renewal, no request, the token left as stored", async () => {
        const expiresAt = Date.now() - 60_000;
        idb._db.set(BASE, { baseUrl: BASE, token: TOKEN, expiresAt });
        const renew = vi.fn(async () => ({ verdict: "unavailable" as const }));
        TokenStore._setRefreshFn(renew);
        const fetchSpy = vi.fn();
        vi.stubGlobal("fetch", fetchSpy);

        registerSessionReader(() => AUTH);
        expect(await registered?.()).toEqual({ state: "expired", expiresAt, subject: null });

        expect(renew).not.toHaveBeenCalled();
        expect(fetchSpy).not.toHaveBeenCalled();
        expect(idb._db.get(BASE)).toEqual({ baseUrl: BASE, token: TOKEN, expiresAt });
    });

    it("reads the configuration at each call — a page switched to getToken is not answered for", async () => {
        let config: ConnectorConfig | null = AUTH;
        registerSessionReader(() => config);
        config = HOST;
        expect(await registered?.()).toBeNull();
    });
});

describe("under the « pair » contract — the session is the REFRESH token's", () => {
    const PAIR: ConnectorConfig = {
        baseUrl: BASE,
        auth: {
            contract: "pair",
            endpoint: `${BASE}/auth/token`,
            refreshEndpoint: `${BASE}/auth/refresh`,
        },
    };
    const DAY = 86_400_000;

    /** A session of this contract, as a sign-in leaves it: access token in memory, 15 minutes. */
    async function signedIn(refreshExpiresAt?: number): Promise<void> {
        await TokenStore.savePair(
            BASE,
            { refreshToken: "rt", ...(refreshExpiresAt !== undefined && { refreshExpiresAt }) },
            { token: "at", expiresAt: Date.now() + 900_000, renewAt: Date.now() + 720_000 }
        );
    }

    it("🛑 its expiry is the refresh token's, not the access token's", async () => {
        const refreshExpiresAt = Date.now() + 30 * DAY;
        await signedIn(refreshExpiresAt);
        registerSessionReader(() => PAIR);
        expect(await registered?.()).toEqual({
            state: "valid",
            expiresAt: refreshExpiresAt,
            subject: null,
        });
    });

    it("🛑 a reload off-network: nothing in memory, and the session is NOT absent", async () => {
        const refreshExpiresAt = Date.now() + 30 * DAY;
        idb._db.set(BASE, { baseUrl: BASE, refreshToken: "rt", refreshExpiresAt });
        registerSessionReader(() => PAIR);
        expect(await registered?.()).toEqual({
            state: "valid",
            expiresAt: refreshExpiresAt,
            subject: null,
        });
    });

    it("🛑 an access token that ran out says nothing of the session", async () => {
        const refreshExpiresAt = Date.now() + 30 * DAY;
        await signedIn(refreshExpiresAt);
        const later = Date.now() + 1_000_000;
        vi.spyOn(Date, "now").mockReturnValue(later);
        expect(TokenStore.getTokenSync(BASE)).toBeNull();
        registerSessionReader(() => PAIR);
        expect(await registered?.()).toMatchObject({ state: "valid" });
        vi.restoreAllMocks();
    });

    it("expired — the refresh token ran out", async () => {
        const refreshExpiresAt = Date.now() - 1000;
        idb._db.set(BASE, { baseUrl: BASE, refreshToken: "rt", refreshExpiresAt });
        registerSessionReader(() => PAIR);
        expect(await registered?.()).toEqual({
            state: "expired",
            expiresAt: refreshExpiresAt,
            subject: null,
        });
    });

    it("valid, expiry unknown — the server did not say, and nobody declared it", async () => {
        await signedIn();
        registerSessionReader(() => PAIR);
        expect(await registered?.()).toEqual({ state: "valid", expiresAt: null, subject: null });
    });

    it("absent — no session of this contract, a « token » record included", async () => {
        idb._db.set(BASE, { baseUrl: BASE, token: TOKEN, expiresAt: Date.now() + DAY });
        registerSessionReader(() => PAIR);
        expect(await registered?.()).toEqual({ state: "absent", expiresAt: null, subject: null });
    });

    it("a database that cannot be read: what memory holds is what is known", async () => {
        await signedIn(Date.now() + DAY);
        idb._faults.requestFails = true;
        registerSessionReader(() => PAIR);
        expect(await registered?.()).toEqual({ state: "valid", expiresAt: null, subject: null });
    });

    it("🛑 read WITHOUT renewing", async () => {
        const renew = vi.fn(async () => ({ verdict: "unavailable" as const }));
        TokenStore._setRefreshFn(renew);
        idb._db.set(BASE, { baseUrl: BASE, refreshToken: "rt" });
        registerSessionReader(() => PAIR);
        await registered?.();
        expect(renew).not.toHaveBeenCalled();
    });
});

describe("when it registers", () => {
    it("never in getToken mode — the host alone knows the expiry, and its reader stays", () => {
        registerSessionReader(() => HOST);
        expect(slot).not.toHaveBeenCalled();
    });

    it("on a core without the slot (< 3.11.0), nothing — and nothing throws", () => {
        vi.stubGlobal("GeoLeaf", { Sync: {} });
        expect(() => registerSessionReader(() => AUTH)).not.toThrow();
        vi.stubGlobal("GeoLeaf", undefined);
        expect(() => registerSessionReader(() => AUTH)).not.toThrow();
    });
});
