/**
 * @geoleaf-plugins/position-share 1.1.0 — what the built-in transports send (`longitudeField`,
 * `sendClientId`), what a refusal carries back (status and code), and the checks of the new keys.
 */
import { describe, it, expect, vi, afterEach } from "vitest";

import { createHttpTransport } from "../transports/http-transport.js";
import { createWsTransport } from "../transports/ws-transport.js";
import { HttpFetchError } from "@geoleaf/host-runtime";

import type { PositionRefusal } from "../transports/refusal.js";
import { toWire } from "../transports/wire.js";
import { validateConfig, type PluginConfig } from "../config.js";
import type { PositionPayload } from "../transports/contract.js";

const payload: PositionPayload = {
    clientId: "loc:test",
    lat: 48.85,
    lng: 2.35,
    accuracy: 12,
    timestamp: 1_700_000_000_000,
};

function cfg(over: Partial<PluginConfig> = {}): PluginConfig {
    return {
        enabled: true,
        mode: "manual",
        transport: "http",
        endpoint: "https://example.test/positions",
        intervalMs: 1000,
        minDistanceM: 10,
        showButton: true,
        receive: { enabled: false },
        ...over,
    };
}

const originalFetch = globalThis.fetch;

function answer(status: number, body: string, type = "application/json") {
    const fetchMock = vi.fn(
        async () => new Response(body, { status, headers: { "content-type": type } })
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    return fetchMock;
}

afterEach(() => {
    globalThis.fetch = originalFetch;
    delete (globalThis as Record<string, unknown>).GeoLeaf;
    vi.restoreAllMocks();
});

describe("toWire — le fil des transports intégrés", () => {
    it("par défaut : la charge de toujours, inchangée", () => {
        expect(toWire(payload, cfg())).toEqual(payload);
    });

    it('longitudeField "lon" : la longitude sous "lon", jamais aussi sous "lng"', () => {
        const wire = toWire(payload, cfg({ longitudeField: "lon" }));
        expect(wire).toEqual({ ...payload, lng: undefined, lon: 2.35 } as never);
        expect(wire).not.toHaveProperty("lng");
    });

    it("sendClientId false : sans clientId", () => {
        const wire = toWire(payload, cfg({ sendClientId: false }));
        expect(wire).not.toHaveProperty("clientId");
        expect(wire).toMatchObject({ lat: 48.85, lng: 2.35, timestamp: payload.timestamp });
    });

    it("ne touche pas la charge canonique", () => {
        toWire(payload, cfg({ longitudeField: "lon", sendClientId: false }));
        expect(payload.clientId).toBe("loc:test");
        expect(payload.lng).toBe(2.35);
    });
});

describe("les transports intégrés envoient le fil réglé", () => {
    it("HTTP", async () => {
        const fetchMock = answer(204, "");
        await createHttpTransport(cfg({ longitudeField: "lon", sendClientId: false })).send(
            payload
        );
        const init = (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1];
        expect(JSON.parse(String(init.body))).toEqual({
            lat: 48.85,
            lon: 2.35,
            accuracy: 12,
            timestamp: payload.timestamp,
        });
    });

    it("WebSocket", async () => {
        const send = vi.fn();
        (globalThis as Record<string, unknown>).GeoLeaf = { Ws: { state: "connected", send } };
        await createWsTransport(
            cfg({ transport: "websocket", channel: "positions", longitudeField: "lon" })
        ).send(payload);
        expect(send).toHaveBeenCalledWith("positions", {
            clientId: "loc:test",
            lat: 48.85,
            lon: 2.35,
            accuracy: 12,
            timestamp: payload.timestamp,
        });
    });
});

describe("un refus porte son statut et son code", () => {
    async function refusal(): Promise<PositionRefusal> {
        return createHttpTransport(cfg())
            .send(payload)
            .then(
                () => {
                    throw new Error("should have been refused");
                },
                (err: PositionRefusal) => err
            );
    }

    it("lit code dans un corps JSON", async () => {
        answer(403, JSON.stringify({ code: "sharing_disabled" }));
        const err = await refusal();
        expect(err.name).toBe("PositionRefusedError");
        expect(err.status).toBe(403);
        expect(err.code).toBe("sharing_disabled");
        expect(err.message).toMatch(/403/);
    });

    it("lit error dans un corps problem+json", async () => {
        answer(403, JSON.stringify({ error: "sharing_disabled" }), "application/problem+json");
        expect((await refusal()).code).toBe("sharing_disabled");
    });

    it("sans code lisible : le statut seul", async () => {
        answer(403, "<html>Forbidden</html>", "text/html");
        const err = await refusal();
        expect(err.status).toBe(403);
        expect(err.code).toBeUndefined();
    });

    it("reste un HttpFetchError, comme avant la 1.1.0", async () => {
        answer(503, "");
        const err = await refusal();
        expect(err).toBeInstanceOf(HttpFetchError);
        expect((err as unknown as { kind: string }).kind).toBe("network");
    });
});

describe("validateConfig — les clés de la 1.1.0", () => {
    it("accepte les valeurs prévues", () => {
        expect(
            validateConfig(
                cfg({
                    longitudeField: "lon",
                    sendClientId: false,
                    resendAfterMs: 120_000,
                    stopOnRefusal: ["sharing_disabled"],
                })
            )
        ).toEqual([]);
    });

    it.each([
        ["longitudeField", { longitudeField: "longitude" }],
        ["sendClientId", { sendClientId: "non" }],
        ["resendAfterMs", { resendAfterMs: 0 }],
        ["resendAfterMs", { resendAfterMs: "120" }],
        ["stopOnRefusal", { stopOnRefusal: "sharing_disabled" }],
        ["stopOnRefusal", { stopOnRefusal: [""] }],
    ])("refuse un %s mal formé", (key, over) => {
        expect(validateConfig(cfg(over as Partial<PluginConfig>)).map((p) => p.key)).toEqual([key]);
    });
});
