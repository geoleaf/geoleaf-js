/**
 * Tests of the Service Worker registration module (sw-register.ts).
 * Mocks navigator.serviceWorker and Log.
 */
"use strict";
import { describe, it, expect, vi, beforeEach, afterEach, beforeAll } from "vitest";
import type { Mock } from "vitest";

vi.mock("../../src/utils/log/index.js", () => ({
    Log: {
        warn: vi.fn(),
        info: vi.fn(),
        error: vi.fn(),
    },
}));
import { Log } from "../../src/utils/log/index.js";

const mockRegister = vi.fn();
const mockUpdate = vi.fn().mockResolvedValue(undefined);
const mockUnregister = vi.fn().mockResolvedValue(true);

type Bag = Record<string, unknown>;
const g = globalThis as Bag;
/** `navigator` as a plain bag: the DOM types make `serviceWorker` read-only. */
const nav = () => g.navigator as Bag;
type Listener = (e: unknown) => void;

interface FakeRegistration {
    scope: string;
    addEventListener: Mock<(type: string, cb: () => void) => void>;
    update: typeof mockUpdate;
    unregister: typeof mockUnregister;
    installing: unknown;
    waiting: unknown;
    active: unknown;
}

function createRegistration(): FakeRegistration {
    return {
        scope: "/",
        addEventListener: vi.fn(),
        update: mockUpdate,
        unregister: mockUnregister,
        installing: null,
        waiting: null,
        active: null,
    };
}

describe("sw-register (R4)", () => {
    let registration: FakeRegistration;
    let SWRegister: typeof import("../../src/kernel/storage/sw-register.js").SWRegister;

    // LOAD-BEARING deferral: the hook installs `navigator.serviceWorker`
    // before loading. Inert target or not, the sequence is intended —
    // `await import()` preserves it.
    beforeAll(async () => {
        if (!g.navigator) g.navigator = {};
        nav().serviceWorker = {
            register: mockRegister,
            // ⚠️ ADDED with the eviction bridge, and the lack was a HARNESS
            // hole, not a code one: `ServiceWorkerContainer` is an
            // `EventTarget` in every real browser. The mock carried none of
            // it, so `register()` threw as soon as the eviction bridge was
            // set on it. A mock poorer than the platform fails correct code.
            addEventListener: vi.fn(),
        };
        ({ SWRegister } = await import("../../src/kernel/storage/sw-register.js"));
    });

    beforeEach(() => {
        vi.clearAllMocks();
        SWRegister._registration = null;
        registration = createRegistration();
        mockRegister.mockResolvedValue(registration);
    });

    describe("register", () => {
        it("returns null if serviceWorker not supported", async () => {
            const sw = nav().serviceWorker;
            delete nav().serviceWorker;
            const result = await SWRegister.register();
            expect(result).toBeNull();
            nav().serviceWorker = sw;
        });

        it("🛑 un boot de plus ne pose pas un écouteur updatefound de plus sur la même registration", async () => {
            // Measured by the `71-mount-remount` E2E: the browser hands back the SAME
            // registration to every `register()`, and every boot — every `GeoLeaf.mount()` —
            // added one more `updatefound` listener to it, never removed. Red before the fix (2).
            await SWRegister.register();
            await SWRegister.register();
            const updatefound = registration.addEventListener.mock.calls.filter(
                ([type]) => type === "updatefound"
            );
            expect(updatefound).toHaveLength(1);
        });

        it("enregistre le SW et mémorise la registration", async () => {
            const result = await SWRegister.register();
            expect(mockRegister).toHaveBeenCalledWith("sw-core.js", { scope: "/" });
            expect(result).toBe(registration);
            // ⚠️ Read on `_registration` and not through `getRegistration()`,
            // removed with `update()` and `unregister()` — three members with
            // zero production callers. What this test guards has not changed:
            // the registration is MEMOISED, which the `updatefound` listening
            // below depends on.
            expect(SWRegister._registration).toBe(registration);
        });

        it("utilise options.path et options.scope si fournis", async () => {
            await SWRegister.register({ path: "sw.js", scope: "/app/" });
            expect(mockRegister).toHaveBeenCalledWith("sw.js", { scope: "/app/" });
        });

        it("throw si l'enregistrement fails", async () => {
            mockRegister.mockRejectedValue(new Error("Failed"));
            await expect(SWRegister.register()).rejects.toThrow("Failed");
        });
    });

    // ⚠️ THE `update`, `unregister` AND `getRegistration` BLOCKS ARE REMOVED —
    // the three members had no production caller, and their tests would thus
    // have OUTLIVED them.
    //
    // 🛑 What makes the removal safe and not optimistic: real unregistration
    // did not go through `unregister()`. `capabilities/pwa/lifecycle.ts`
    // (`_unregisterAll`) iterates
    // `navigator.serviceWorker.getRegistrations()` and unregisters
    // everything, never reading `_registration` — two unregistration paths,
    // only one running, and the one that stays depended in nothing on the one
    // that leaves. Its tests live in
    // `__tests__/capabilities/pwa-offline-installers.test.ts`.

    describe("keepLanguage", () => {
        const worker = (state: string) => {
            const listeners: (() => void)[] = [];
            const self = {
                state,
                postMessage: vi.fn(),
                addEventListener: (_type: string, cb: () => void) => listeners.push(cb),
                become(next: string) {
                    self.state = next;
                    for (const cb of listeners) cb();
                },
            };
            return self;
        };
        const said = { type: "KEEP_LANGUAGE", lang: "de" };

        it("dit la langue au worker actif", async () => {
            const active = worker("activated");
            Object.assign(registration, { active, installing: null });
            await SWRegister.register();
            SWRegister.keepLanguage("de");
            expect(active.postMessage).toHaveBeenCalledWith(said);
        });

        it("🛑 attend un premier worker encore en installation", async () => {
            const installing = worker("installing");
            Object.assign(registration, { active: null, installing });
            await SWRegister.register();
            SWRegister.keepLanguage("de");
            installing.become("installed");
            expect(installing.postMessage).not.toHaveBeenCalled();
            installing.become("activated");
            expect(installing.postMessage).toHaveBeenCalledExactlyOnceWith(said);
        });

        it("ne fait rien sans enregistrement", () => {
            expect(() => SWRegister.keepLanguage("de")).not.toThrow();
        });
    });

    describe("updatefound listener", () => {
        it("ne plante pas quand installing est null", async () => {
            registration.installing = null;
            let updatefoundCb: (() => void) | undefined;
            registration.addEventListener = vi.fn((event: string, cb: () => void) => {
                if (event === "updatefound") updatefoundCb = cb;
            });
            mockRegister.mockResolvedValue(registration);
            await SWRegister.register();
            expect(updatefoundCb).toBeDefined();
            expect(() => (updatefoundCb as () => void)()).not.toThrow();
        });

        it("ne log pas quand newWorker.state n'est pas activated", async () => {
            const newWorker = { state: "installing", addEventListener: vi.fn() };
            registration.installing = newWorker;
            let updatefoundCb: (() => void) | undefined;
            registration.addEventListener = vi.fn((event: string, cb: () => void) => {
                if (event === "updatefound") updatefoundCb = cb;
            });
            mockRegister.mockResolvedValue(registration);
            await SWRegister.register();
            (updatefoundCb as () => void)();
            const stateChangeCb = newWorker.addEventListener.mock.calls[0]?.[1];
            if (stateChangeCb) stateChangeCb();
            expect(Log.info).not.toHaveBeenCalledWith(expect.stringContaining("activated"));
        });

        it("log info quand newWorker.state est activated", async () => {
            const newWorker = { state: "activated", addEventListener: vi.fn() };
            registration.installing = newWorker;
            let updatefoundCb: (() => void) | undefined;
            registration.addEventListener = vi.fn((event: string, cb: () => void) => {
                if (event === "updatefound") updatefoundCb = cb;
            });
            mockRegister.mockResolvedValue(registration);
            await SWRegister.register();
            (updatefoundCb as () => void)();
            const stateChangeCb = newWorker.addEventListener.mock.calls[0]?.[1];
            if (stateChangeCb) stateChangeCb();
            expect(Log.info).toHaveBeenCalledWith(expect.stringContaining("activated"));
        });
    });
});

// ═══════════════════════════════════════════════════════════════════════════════════════
// The eviction BRIDGE: what the worker cannot say itself
// ═══════════════════════════════════════════════════════════════════════════════════════
//
// 🛑 WHAT THIS BRIDGE CARRIES. A Service Worker has no `document`: it cannot
// dispatch `geoleaf:cache:evicted`. Nor can it import the bus — it is copied
// as-is into each deployment variant, unbundled. Without this bridge, an
// eviction under origin-quota pressure — the precise moment the user needs
// to know space is short — stays in the console of a worker nobody opens.
//
// ⚠️ `_evictionBridgeWired` is a MODULE flag: each case remounts a fresh module.

describe("1.4 — pont d'éviction du Service Worker", () => {
    /** Mounts a fresh module and returns the message handler actually set. */
    async function mountBridge() {
        vi.resetModules();
        const listeners: { type: string; cb: Listener }[] = [];
        const registration = createRegistration();
        nav().serviceWorker = {
            register: vi.fn().mockResolvedValue(registration),
            addEventListener: (type: string, cb: Listener) => listeners.push({ type, cb }),
        };
        const dispatched: { type: string; detail: unknown }[] = [];
        const target = globalThis.document;
        const spy = vi.spyOn(target, "dispatchEvent").mockImplementation((evt) => {
            dispatched.push({ type: evt.type, detail: (evt as CustomEvent).detail });
            return true;
        });
        const { SWRegister: SW } = await import("../../src/kernel/storage/sw-register.js");
        await SW.register();
        const onMessage = listeners.find((l) => l.type === "message")?.cb as Listener;
        return { onMessage, dispatched, spy, SW };
    }

    afterEach(() => {
        vi.restoreAllMocks();
    });

    it("un message d'éviction du worker devient `geoleaf:cache:evicted` sur `document`", async () => {
        const { onMessage, dispatched } = await mountBridge();
        expect(onMessage).toBeTypeOf("function"); // witness: the bridge is indeed set

        onMessage({
            data: {
                type: "GEOLEAF_CACHE_EVICTED",
                detail: {
                    evicted: 200,
                    totalBefore: 600,
                    totalAfter: 400,
                    store: "cache-api",
                    reason: "pressure",
                },
            },
        });

        expect(dispatched).toHaveLength(1);
        expect(dispatched[0]?.type).toBe("geoleaf:cache:evicted");
        expect(dispatched[0]?.detail).toMatchObject({ evicted: 200, reason: "pressure" });
    });

    it("un message d'un AUTRE type ne devient rien", async () => {
        // ⚠️ `navigator.serviceWorker` receives messages from every worker in
        // scope: re-dispatching without discriminating would turn any message
        // into an eviction signal.
        const { onMessage, dispatched } = await mountBridge();

        onMessage({ data: { type: "SOMETHING_ELSE", detail: { evicted: 5 } } });
        onMessage({ data: null });
        onMessage({});

        expect(dispatched).toHaveLength(0);
    });

    it("une éviction à ZÉRO entrée n'émet pas", async () => {
        // An empty signal teaches its listeners to distrust the signal.
        const { onMessage, dispatched } = await mountBridge();

        onMessage({ data: { type: "GEOLEAF_CACHE_EVICTED", detail: { evicted: 0 } } });

        expect(dispatched).toHaveLength(0);
    });

    it("le pont n'est posé QU'UNE fois, même si `register()` est rappelé", async () => {
        // Two listeners would make two notices for one eviction.
        vi.resetModules();
        const listeners: { type: string; cb: Listener }[] = [];
        nav().serviceWorker = {
            register: vi.fn().mockResolvedValue(createRegistration()),
            addEventListener: (type: string, cb: Listener) => listeners.push({ type, cb }),
        };
        const { SWRegister: SW } = await import("../../src/kernel/storage/sw-register.js");
        await SW.register();
        await SW.register();
        await SW.register();

        expect(listeners.filter((l) => l.type === "message")).toHaveLength(1);
    });
});
