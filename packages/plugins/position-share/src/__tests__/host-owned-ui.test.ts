/**
 * @geoleaf-plugins/position-share 1.2.0 — a host that shows the sharing state itself: a refusal
 * code read in a nested body, the statuses that stop the emitter, a position source of the
 * plugin's own, no identifier when none is sent, the badge and the messages switched off, and the
 * emitter's state dispatched at each change.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

import { positionRefused, refusalCodeOf } from "../transports/refusal.js";
import { toWire } from "../transports/wire.js";
import { validateConfig, type PluginConfig } from "../config.js";
import type { PositionPayload } from "../transports/contract.js";
import type { EmitterStatus } from "../emitter-status.js";

// Each case loads the plugin's modules afresh: the emitter's status, the client id and the
// transport registry are module state, and a case must not start from the previous one's.
let startEmission: typeof import("../emitter.js").startEmission;
let stopEmission: typeof import("../emitter.js").stopEmission;
let isEmitting: typeof import("../emitter.js").isEmitting;
let getStatus: typeof import("../emitter-status.js").getStatus;
let isIndicatorVisible: typeof import("../indicator.js").isIndicatorVisible;
let registerTransport: typeof import("../transports/registry.js").registerTransport;

async function freshModules(): Promise<void> {
    vi.resetModules();
    ({ startEmission, stopEmission, isEmitting } = await import("../emitter.js"));
    ({ getStatus } = await import("../emitter-status.js"));
    ({ isIndicatorVisible } = await import("../indicator.js"));
    ({ registerTransport } = await import("../transports/registry.js"));
}

const T0 = 1_700_000_000_000;
let position: { lat: number; lng: number; timestamp?: number } | null;
let sent: PositionPayload[];
let sendMock: ReturnType<typeof vi.fn>;
let visibility: DocumentVisibilityState;
let statuses: EmitterStatus[];
let warning: ReturnType<typeof vi.fn>;

function cfg(over: Partial<PluginConfig> = {}): PluginConfig {
    return {
        enabled: true,
        mode: "manual",
        transport: "test-1-2",
        endpoint: "https://example.test/positions",
        intervalMs: 30_000,
        minDistanceM: 10,
        showButton: true,
        receive: { enabled: false },
        ...over,
    };
}

const recordStatus = (e: Event): void => {
    statuses.push((e as CustomEvent<EmitterStatus>).detail);
};

function setVisibility(state: DocumentVisibilityState): void {
    visibility = state;
    document.dispatchEvent(new Event("visibilitychange"));
}

beforeEach(async () => {
    await freshModules();
    vi.useFakeTimers();
    vi.setSystemTime(T0);
    sent = [];
    statuses = [];
    sendMock = vi.fn(async (p: PositionPayload) => {
        sent.push(p);
    });
    registerTransport("test-1-2", () => ({ send: sendMock as never }));
    position = { lat: 48.85, lng: 2.35, timestamp: T0 };
    warning = vi.fn();
    (globalThis as Record<string, unknown>).GeoLeaf = {
        Geolocation: { getState: () => ({ active: position !== null, userPosition: position }) },
        _UINotifications: { warning, error: vi.fn(), info: vi.fn(), success: vi.fn() },
    };
    visibility = "visible";
    vi.spyOn(document, "visibilityState", "get").mockImplementation(() => visibility);
    document.addEventListener("geoleaf:position-share:status", recordStatus);
});

afterEach(() => {
    stopEmission();
    document.removeEventListener("geoleaf:position-share:status", recordStatus);
    vi.useRealTimers();
    vi.unstubAllGlobals();
    delete (globalThis as Record<string, unknown>).GeoLeaf;
    vi.restoreAllMocks();
});

const refuseWith = (status: number, code?: string): void => {
    sendMock.mockImplementation(async () => {
        throw positionRefused(status, "Refused", code);
    });
};

describe("refusalCodeOf — un code dans une enveloppe imbriquée", () => {
    const res = (body: unknown): Response =>
        new Response(typeof body === "string" ? body : JSON.stringify(body), { status: 403 });
    const nested = { error: { code: "sharing_disabled", message: "Sharing is off" } };

    it('lit "error.code" quand le chemin est réglé', async () => {
        expect(await refusalCodeOf(res(nested), "error.code")).toBe("sharing_disabled");
    });

    it("sans chemin : l'enveloppe imbriquée ne déclare rien (défaut inchangé)", async () => {
        expect(await refusalCodeOf(res(nested))).toBeUndefined();
    });

    it("un chemin qui ne trouve rien retombe sur code, puis error", async () => {
        expect(await refusalCodeOf(res({ code: "top" }), "error.code")).toBe("top");
        expect(await refusalCodeOf(res({ error: "flat" }), "error.code")).toBe("flat");
    });

    it.each([
        ["une valeur non chaîne", { error: { code: 42 } }, "error.code"],
        ["une chaîne vide", { error: { code: "" } }, "error.code"],
        ["un tableau sur le chemin", { error: [{ code: "x" }] }, "error.0.code"],
        [
            "un chemin trop profond",
            { a: { b: { c: { d: { e: { f: { g: { h: { i: "x" } } } } } } } } },
            "a.b.c.d.e.f.g.h.i",
        ],
        ["un segment hérité", {}, "constructor.name"],
    ])("%s : aucun code", async (_l, body, path) => {
        expect(await refusalCodeOf(res(body), path)).toBeUndefined();
    });

    it("le lecteur reste borné en taille, chemin ou non", async () => {
        const big = JSON.stringify({ error: { code: "x", pad: "y".repeat(20_000) } });
        expect(await refusalCodeOf(res(big), "error.code")).toBeUndefined();
    });

    it("le lecteur reste borné en délai, chemin ou non", async () => {
        const slow = {
            text: () => new Promise<string>(() => undefined),
        } as unknown as Response;
        const code = refusalCodeOf(slow, "error.code");
        await vi.advanceTimersByTimeAsync(3000);
        expect(await code).toBeUndefined();
    });
});

describe("stopOnRefusalStatus — les statuts qui arrêtent", () => {
    let refused: CustomEvent[];
    const record = (e: Event): void => {
        refused.push(e as CustomEvent);
    };
    beforeEach(() => {
        refused = [];
        document.addEventListener("geoleaf:position-share:refused", record);
    });
    afterEach(() => {
        document.removeEventListener("geoleaf:position-share:refused", record);
    });

    it("un 422 au code listé arrête quand 422 est listé, et l'événement porte 422", async () => {
        refuseWith(422, "sharing_disabled");
        startEmission(
            cfg({ stopOnRefusal: ["sharing_disabled"], stopOnRefusalStatus: [403, 422] })
        );
        await vi.advanceTimersByTimeAsync(0);
        expect(isEmitting()).toBe(false);
        expect(refused.map((e) => e.detail)).toEqual([{ status: 422, code: "sharing_disabled" }]);
        expect(getStatus()).toMatchObject({
            state: "stopped",
            reason: "refused",
            status: 422,
            code: "sharing_disabled",
        });
    });

    it("un 422 sans réglage de statut : l'échantillon est perdu, l'émetteur continue", async () => {
        refuseWith(422, "sharing_disabled");
        startEmission(cfg({ stopOnRefusal: ["sharing_disabled"] }));
        await vi.advanceTimersByTimeAsync(0);
        expect(isEmitting()).toBe(true);
        expect(refused).toHaveLength(0);
    });

    it("un 403 n'arrête plus quand la liste ne le porte pas", async () => {
        refuseWith(403, "sharing_disabled");
        startEmission(cfg({ stopOnRefusal: ["sharing_disabled"], stopOnRefusalStatus: [422] }));
        await vi.advanceTimersByTimeAsync(0);
        expect(isEmitting()).toBe(true);
    });
});

describe('positionSource "watch" — une veille propre au greffon', () => {
    let watchPosition: ReturnType<typeof vi.fn>;
    let clearWatch: ReturnType<typeof vi.fn>;
    let onFix: (pos: GeolocationPosition) => void;
    let onError: (err: { code: number }) => void;
    let controlClick: ReturnType<typeof vi.fn>;

    beforeEach(() => {
        watchPosition = vi.fn((ok, ko) => {
            onFix = ok;
            onError = ko;
            return 7;
        });
        clearWatch = vi.fn();
        Object.defineProperty(navigator, "geolocation", {
            configurable: true,
            value: { watchPosition, clearWatch },
        });
        // The core's control and its position: the watch source must read neither.
        position = { lat: 1, lng: 1, timestamp: T0 };
        document.body.innerHTML = '<div class="geoleaf-ctrl-geolocation"><a href="#">gps</a></div>';
        controlClick = vi.fn();
        document
            .querySelector("a")
            ?.addEventListener("click", controlClick as unknown as EventListener);
    });

    afterEach(() => {
        delete (navigator as unknown as Record<string, unknown>)["geolocation"];
        document.body.innerHTML = "";
    });

    const fix = (lat: number, lng: number): void => {
        onFix({
            coords: { latitude: lat, longitude: lng, accuracy: 5 },
            timestamp: T0 + 1,
        } as GeolocationPosition);
    };

    it("démarre la veille au départ, envoie ses positions, l'arrête à l'arrêt", async () => {
        startEmission(cfg({ positionSource: "watch" }), { fromUser: true });
        expect(watchPosition).toHaveBeenCalledTimes(1);
        fix(48.85, 2.35);
        await vi.advanceTimersByTimeAsync(30_000);
        expect(sent).toEqual([
            expect.objectContaining({ lat: 48.85, lng: 2.35, accuracy: 5, timestamp: T0 + 1 }),
        ]);
        stopEmission();
        expect(clearWatch).toHaveBeenCalledWith(7);
    });

    it("🛑 ne clique pas le contrôle de géolocalisation et ne lit pas sa position", async () => {
        startEmission(cfg({ positionSource: "watch" }), { fromUser: true });
        await vi.advanceTimersByTimeAsync(30_000);
        expect(controlClick).not.toHaveBeenCalled();
        expect(sent).toHaveLength(0);
    });

    it("témoin : la source par défaut clique le contrôle au départ par le bouton", () => {
        position = null;
        startEmission(cfg(), { fromUser: true });
        expect(controlClick).toHaveBeenCalledTimes(1);
        expect(watchPosition).not.toHaveBeenCalled();
    });

    it("un refus de permission arrête l'émetteur et le dit", async () => {
        startEmission(cfg({ positionSource: "watch" }), { fromUser: true });
        onError({ code: 1 });
        expect(isEmitting()).toBe(false);
        expect(clearWatch).toHaveBeenCalledWith(7);
        expect(statuses.at(-1)).toEqual({
            state: "stopped",
            reason: "permission-denied",
            lastSentAt: null,
        });
    });

    it("une autre erreur laisse l'émetteur attendre la position suivante", async () => {
        startEmission(cfg({ positionSource: "watch" }), { fromUser: true });
        onError({ code: 3 });
        expect(isEmitting()).toBe(true);
        fix(48.85, 2.35);
        await vi.advanceTimersByTimeAsync(30_000);
        expect(sent).toHaveLength(1);
    });

    it("n'exige pas la capacité de géolocalisation du core", () => {
        const g = (globalThis as Record<string, any>).GeoLeaf;
        g.Introspection = {
            getCapabilityStatus: () => [{ id: "legend", embarked: true, enabled: true }],
        };
        expect(startEmission(cfg({ positionSource: "watch" }), { fromUser: true })).toBe(true);
    });

    it("refuse de démarrer sans l'API de géolocalisation du navigateur", () => {
        Object.defineProperty(navigator, "geolocation", { configurable: true, value: undefined });
        expect(startEmission(cfg({ positionSource: "watch" }), { fromUser: true })).toBe(false);
        expect(warning).toHaveBeenCalledTimes(1);
    });
});

describe("sendClientId: false — aucun identifiant créé ni gardé", () => {
    let storage: { getItem: ReturnType<typeof vi.fn>; setItem: ReturnType<typeof vi.fn> };

    beforeEach(() => {
        storage = { getItem: vi.fn(() => null), setItem: vi.fn() };
        vi.stubGlobal("localStorage", { ...storage, removeItem: vi.fn() });
    });

    it("🛑 rien n'est lu ni écrit dans le stockage, rien ne part ni au fil ni au transport", async () => {
        startEmission(cfg({ sendClientId: false }));
        await vi.advanceTimersByTimeAsync(0);
        expect(sent).toHaveLength(1);
        expect(sent[0]).not.toHaveProperty("clientId");
        expect(toWire(sent[0] as PositionPayload, cfg())).not.toHaveProperty("clientId");
        expect(storage.getItem).not.toHaveBeenCalled();
        expect(storage.setItem).not.toHaveBeenCalled();
    });

    it("témoin : par défaut l'identifiant est créé, gardé et envoyé", async () => {
        startEmission(cfg());
        await vi.advanceTimersByTimeAsync(0);
        expect(sent[0]?.clientId).toMatch(/^loc:/);
        // Two writes: the identifier, and the date its lifetime is counted from.
        expect(storage.setItem.mock.calls.map((call) => call[0])).toEqual([
            "geoleaf.position-share.clientId",
            "geoleaf.position-share.clientIdMintedAt",
        ]);
    });
});

describe("showBadge et showMessages — l'hôte montre l'état lui-même", () => {
    it("showBadge false : aucun badge, l'envoi part quand même", async () => {
        startEmission(cfg({ showBadge: false }));
        await vi.advanceTimersByTimeAsync(0);
        expect(sent).toHaveLength(1);
        expect(isIndicatorVisible()).toBe(false);
        expect(document.querySelector(".gl-position-share-badge")).toBeNull();
    });

    it("showMessages false : un départ refusé ne notifie rien", () => {
        expect(startEmission(cfg({ mode: "off", showMessages: false }), { fromUser: true })).toBe(
            false
        );
        expect(warning).not.toHaveBeenCalled();
    });

    it("showMessages false : un refus serveur arrête sans notifier, l'événement part", async () => {
        refuseWith(403, "sharing_disabled");
        startEmission(cfg({ stopOnRefusal: ["sharing_disabled"], showMessages: false }));
        await vi.advanceTimersByTimeAsync(0);
        expect(isEmitting()).toBe(false);
        expect(warning).not.toHaveBeenCalled();
        expect(getStatus().reason).toBe("refused");
    });

    it("témoin : par défaut le badge monte et le refus notifie", async () => {
        refuseWith(403, "sharing_disabled");
        startEmission(cfg({ stopOnRefusal: ["sharing_disabled"] }));
        await vi.advanceTimersByTimeAsync(0);
        expect(warning).toHaveBeenCalledTimes(1);
    });

    it("témoin : par défaut le badge est à l'écran pendant l'envoi", async () => {
        startEmission(cfg());
        await vi.advanceTimersByTimeAsync(0);
        expect(isIndicatorVisible()).toBe(true);
    });
});

describe("geoleaf:position-share:status — l'état de l'émetteur", () => {
    it("idle avant tout départ", () => {
        expect(getStatus()).toEqual({ state: "idle", lastSentAt: null });
    });

    it("attente, envoi, page masquée, envoi, arrêt — et l'heure du dernier envoi réussi", async () => {
        position = null;
        startEmission(cfg({ minDistanceM: 0 }));
        await vi.advanceTimersByTimeAsync(0);
        position = { lat: 48.85, lng: 2.35, timestamp: T0 };
        await vi.advanceTimersByTimeAsync(30_000);
        setVisibility("hidden");
        await vi.advanceTimersByTimeAsync(30_000);
        setVisibility("visible");
        await vi.advanceTimersByTimeAsync(0);
        stopEmission();
        expect(statuses).toEqual([
            { state: "waiting", lastSentAt: null },
            { state: "sending", lastSentAt: null },
            { state: "sending", lastSentAt: T0 + 30_000 },
            { state: "hidden", lastSentAt: T0 + 30_000 },
            { state: "sending", lastSentAt: T0 + 30_000 },
            { state: "sending", lastSentAt: T0 + 60_000 },
            { state: "stopped", reason: "user", lastSentAt: T0 + 60_000 },
        ]);
    });

    it("un échec n'avance pas l'heure du dernier envoi", async () => {
        sendMock.mockRejectedValue(new Error("offline"));
        startEmission(cfg());
        await vi.advanceTimersByTimeAsync(0);
        expect(getStatus()).toEqual({ state: "sending", lastSentAt: null });
    });

    it("🛑 l'événement ne porte ni position ni identifiant", async () => {
        startEmission(cfg());
        await vi.advanceTimersByTimeAsync(0);
        const said = JSON.stringify(statuses);
        expect(said).not.toContain("48.85");
        expect(said).not.toContain("loc:");
    });

    it("un arrêt sans boucle en marche ne dit rien", () => {
        stopEmission();
        stopEmission("unmounted");
        expect(statuses).toEqual([]);
    });

    it("le démontage dit stopped / unmounted", async () => {
        startEmission(cfg());
        await vi.advanceTimersByTimeAsync(0);
        stopEmission("unmounted");
        expect(statuses.at(-1)).toMatchObject({ state: "stopped", reason: "unmounted" });
    });

    it("une reprise efface la raison de l'arrêt précédent", async () => {
        startEmission(cfg());
        await vi.advanceTimersByTimeAsync(0);
        stopEmission();
        startEmission(cfg());
        await vi.advanceTimersByTimeAsync(0);
        expect(getStatus()).not.toHaveProperty("reason");
    });
});

describe("validateConfig — les clés de la 1.2.0", () => {
    it("accepte les valeurs prévues", () => {
        expect(
            validateConfig(
                cfg({
                    stopOnRefusalStatus: [403, 422],
                    refusalCodePath: "error.code",
                    positionSource: "watch",
                    showBadge: false,
                    showMessages: false,
                })
            )
        ).toEqual([]);
    });

    it.each([
        ["stopOnRefusalStatus", { stopOnRefusalStatus: 422 }],
        ["stopOnRefusalStatus", { stopOnRefusalStatus: [] }],
        ["stopOnRefusalStatus", { stopOnRefusalStatus: [200] }],
        ["stopOnRefusalStatus", { stopOnRefusalStatus: [422.5] }],
        ["refusalCodePath", { refusalCodePath: "" }],
        ["refusalCodePath", { refusalCodePath: "error..code" }],
        ["refusalCodePath", { refusalCodePath: ["error", "code"] }],
        ["positionSource", { positionSource: "gps" }],
        ["showBadge", { showBadge: "non" }],
        ["showMessages", { showMessages: 0 }],
    ])("refuse un %s mal formé", (key, over) => {
        expect(validateConfig(cfg(over as Partial<PluginConfig>)).map((p) => p.key)).toEqual([key]);
    });
});
