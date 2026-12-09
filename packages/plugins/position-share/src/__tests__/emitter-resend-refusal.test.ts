/**
 * @geoleaf-plugins/position-share 1.1.0 — the emission loop's new rules: a still position resent
 * after `resendAfterMs`, nothing sent while the page is hidden, the loop stopped by a refusal the
 * profile names, and nothing of a previous run sent again after a restart.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

import { startEmission, stopEmission, isEmitting } from "../emitter.js";
import { registerTransport } from "../transports/registry.js";
import { positionRefused } from "../transports/refusal.js";
import type { PluginConfig } from "../config.js";
import type { PositionPayload } from "../transports/contract.js";

const T0 = 1_700_000_000_000;
let position: { lat: number; lng: number; timestamp?: number } | null;

function cfg(over: Partial<PluginConfig> = {}): PluginConfig {
    return {
        enabled: true,
        mode: "manual",
        transport: "test-1-1",
        endpoint: "https://example.test/positions",
        intervalMs: 30_000,
        minDistanceM: 10,
        showButton: true,
        receive: { enabled: false },
        ...over,
    };
}

let sent: PositionPayload[];
let sendMock: ReturnType<typeof vi.fn>;
let visibility: DocumentVisibilityState;

function setVisibility(state: DocumentVisibilityState): void {
    visibility = state;
    document.dispatchEvent(new Event("visibilitychange"));
}

beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(T0);
    sent = [];
    sendMock = vi.fn(async (p: PositionPayload) => {
        sent.push(p);
    });
    registerTransport("test-1-1", () => ({ send: sendMock as never }));
    position = { lat: 48.85, lng: 2.35, timestamp: T0 };
    (globalThis as Record<string, unknown>).GeoLeaf = {
        Geolocation: { getState: () => ({ active: position !== null, userPosition: position }) },
    };
    visibility = "visible";
    vi.spyOn(document, "visibilityState", "get").mockImplementation(() => visibility);
});

afterEach(() => {
    stopEmission();
    vi.useRealTimers();
    delete (globalThis as Record<string, unknown>).GeoLeaf;
    vi.restoreAllMocks();
});

describe("renvoi d'une position immobile — resendAfterMs", () => {
    it("sans réglage : une position immobile part une fois (défaut inchangé)", async () => {
        startEmission(cfg());
        await vi.advanceTimersByTimeAsync(300_000);
        expect(sent).toHaveLength(1);
    });

    it("avec 120 s : renvoyée au premier cycle passé le délai, horodatée à l'envoi", async () => {
        startEmission(cfg({ resendAfterMs: 120_000 }));
        await vi.advanceTimersByTimeAsync(0);
        expect(sent).toHaveLength(1);
        await vi.advanceTimersByTimeAsync(90_000);
        expect(sent).toHaveLength(1);
        await vi.advanceTimersByTimeAsync(30_000);
        expect(sent).toHaveLength(2);
        expect(sent[1]).toMatchObject({ lat: 48.85, lng: 2.35, timestamp: T0 + 120_000 });
        await vi.advanceTimersByTimeAsync(120_000);
        expect(sent).toHaveLength(3);
    });

    it("un déplacement part tout de suite et relance le délai", async () => {
        startEmission(cfg({ resendAfterMs: 120_000 }));
        await vi.advanceTimersByTimeAsync(60_000);
        position = { lat: 48.86, lng: 2.35, timestamp: T0 + 60_000 };
        await vi.advanceTimersByTimeAsync(30_000);
        expect(sent).toHaveLength(2);
        await vi.advanceTimersByTimeAsync(90_000);
        expect(sent).toHaveLength(2);
        await vi.advanceTimersByTimeAsync(30_000);
        expect(sent).toHaveLength(3);
    });
});

describe("page masquée", () => {
    it("rien ne part page masquée, pas même un renvoi ; le retour envoie aussitôt", async () => {
        startEmission(cfg({ resendAfterMs: 60_000 }));
        await vi.advanceTimersByTimeAsync(0);
        expect(sent).toHaveLength(1);
        setVisibility("hidden");
        position = { lat: 48.9, lng: 2.4, timestamp: T0 + 1000 };
        await vi.advanceTimersByTimeAsync(300_000);
        expect(sent).toHaveLength(1);
        setVisibility("visible");
        await vi.advanceTimersByTimeAsync(0);
        expect(sent).toHaveLength(2);
        expect(sent[1]).toMatchObject({ lat: 48.9, lng: 2.4 });
    });

    it("un démarrage page masquée n'envoie rien avant le retour", async () => {
        visibility = "hidden";
        startEmission(cfg());
        await vi.advanceTimersByTimeAsync(60_000);
        expect(sent).toHaveLength(0);
        setVisibility("visible");
        await vi.advanceTimersByTimeAsync(0);
        expect(sent).toHaveLength(1);
    });

    it("l'arrêt retire l'écoute de la visibilité", async () => {
        startEmission(cfg());
        await vi.advanceTimersByTimeAsync(0);
        stopEmission();
        setVisibility("hidden");
        setVisibility("visible");
        await vi.advanceTimersByTimeAsync(0);
        expect(sent).toHaveLength(1);
    });
});

describe("arrêt sur refus — stopOnRefusal", () => {
    let events: CustomEvent[];
    const record = (e: Event): void => {
        events.push(e as CustomEvent);
    };

    beforeEach(() => {
        events = [];
        document.addEventListener("geoleaf:position-share:refused", record);
    });

    afterEach(() => {
        document.removeEventListener("geoleaf:position-share:refused", record);
    });

    const refuseWith = (status: number, code?: string): void => {
        sendMock.mockImplementation(async () => {
            throw positionRefused(status, "Forbidden", code);
        });
    };

    it("un 403 au code listé arrête l'émetteur, le dit, et rien ne repart", async () => {
        refuseWith(403, "sharing_disabled");
        startEmission(cfg({ stopOnRefusal: ["sharing_disabled"], resendAfterMs: 60_000 }));
        await vi.advanceTimersByTimeAsync(0);
        expect(isEmitting()).toBe(false);
        expect(events.map((e) => e.detail)).toEqual([{ status: 403, code: "sharing_disabled" }]);
        position = { lat: 49, lng: 3, timestamp: T0 + 1 };
        await vi.advanceTimersByTimeAsync(600_000);
        expect(sendMock).toHaveBeenCalledTimes(1);
    });

    it("un transport tiers arrête l'émetteur en rejetant une erreur qui porte status et code", async () => {
        sendMock.mockImplementation(async () => {
            throw Object.assign(new Error("refused"), { status: 403, code: "sharing_disabled" });
        });
        startEmission(cfg({ stopOnRefusal: ["sharing_disabled"] }));
        await vi.advanceTimersByTimeAsync(0);
        expect(isEmitting()).toBe(false);
        expect(events).toHaveLength(1);
    });

    it("🛑 l'événement ne porte ni position ni identifiant", async () => {
        refuseWith(403, "sharing_disabled");
        startEmission(cfg({ stopOnRefusal: ["sharing_disabled"] }));
        await vi.advanceTimersByTimeAsync(0);
        const said = JSON.stringify(events[0]?.detail);
        expect(said).not.toContain("48.85");
        expect(said).not.toContain("loc:");
    });

    it.each([
        ["un code non listé", 403, "other", ["sharing_disabled"]],
        ["un autre statut au code listé", 401, "sharing_disabled", ["sharing_disabled"]],
        ["sans réglage (défaut inchangé)", 403, "sharing_disabled", undefined],
        ["un 403 sans code", 403, undefined, ["sharing_disabled"]],
    ])("%s : l'échantillon est perdu, l'émetteur continue", async (_l, status, code, list) => {
        refuseWith(status, code);
        startEmission(cfg({ ...(list && { stopOnRefusal: list }), minDistanceM: 0 }));
        await vi.advanceTimersByTimeAsync(30_000);
        expect(isEmitting()).toBe(true);
        expect(sendMock).toHaveBeenCalledTimes(2);
        expect(events).toHaveLength(0);
    });
});

describe("l'arrêt efface la dernière position", () => {
    it("une reprise envoie sa propre position, sans rien hériter du tour d'avant", async () => {
        startEmission(cfg({ resendAfterMs: 60_000 }));
        await vi.advanceTimersByTimeAsync(0);
        stopEmission();
        // The watch stopped meanwhile: the restart has no fix, and sends nothing stale.
        position = null;
        startEmission(cfg({ resendAfterMs: 60_000 }));
        await vi.advanceTimersByTimeAsync(300_000);
        expect(sent).toHaveLength(1);
    });

    it("un échantillon en vol au moment de l'arrêt ne marque pas la reprise", async () => {
        let release: () => void = () => undefined;
        sendMock.mockImplementationOnce(
            (p: PositionPayload) =>
                new Promise<void>((resolve) => {
                    release = () => {
                        sent.push(p);
                        resolve();
                    };
                })
        );
        startEmission(cfg());
        await vi.advanceTimersByTimeAsync(0);
        stopEmission();
        release();
        await vi.advanceTimersByTimeAsync(0);
        startEmission(cfg());
        await vi.advanceTimersByTimeAsync(0);
        // Same position: had the late answer counted, the distance guard would have kept it.
        expect(sendMock).toHaveBeenCalledTimes(2);
    });
});
