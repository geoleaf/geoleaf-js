/**
 * @file event-listener-manager.test.ts
 * @description Tests for the real EventListenerManager class (imports actual module)
 */

import { describe, test, expect, vi, beforeEach, afterEach, beforeAll } from "vitest";
import type { Mock } from "vitest";
const mockLog = {
    debug: vi.fn<() => void>(),
    info: vi.fn<() => void>(),
    warn: vi.fn<() => void>(),
    error: vi.fn<() => void>(),
};

vi.mock("../../src/utils/log/index.js", () => ({ Log: mockLog }));

type ListenerModule = typeof import("../../src/utils/general/event-listener-manager.js");

let EventListenerManager: ListenerModule["EventListenerManager"],
    globalEventManager: ListenerModule["globalEventManager"],
    events: ListenerModule["events"];

/** A target double carrying both the DOM and the emitter listener APIs. */
type MockTarget = EventTarget & {
    addEventListener: Mock;
    removeEventListener: Mock;
    on: Mock;
    off: Mock;
};

/** A DOM-only target double. */
type MockDomTarget = EventTarget & { addEventListener: Mock; removeEventListener: Mock };

// LOAD-BEARING deferral: the module installs a singleton at load
// (`globalEventManager = new EventListenerManager("global")`), so the load
// MOMENT counts. `await import()` preserves it while still running the
// module through Vite.
beforeAll(async () => {
    const mod = await import("../../src/utils/general/event-listener-manager.js");
    EventListenerManager = mod.EventListenerManager;
    globalEventManager = mod.globalEventManager;
    events = mod.events;
});

beforeEach(() => {
    vi.clearAllMocks();
});

describe("GeoLeaf.Utils.EventListenerManager", () => {
    let manager: InstanceType<ListenerModule["EventListenerManager"]>;
    let mockElement: MockTarget;

    beforeEach(() => {
        manager = new EventListenerManager("test");
        mockElement = {
            addEventListener: vi.fn<() => void>(),
            removeEventListener: vi.fn<() => void>(),
            on: vi.fn<() => void>(),
            off: vi.fn<() => void>(),
        } as MockTarget;
    });

    afterEach(() => {
        manager.removeAll();
    });

    // --- constructor -----------------------------------------------------------

    describe("constructor", () => {
        test("creates with default name", () => {
            const m = new EventListenerManager();
            expect(m.name).toBe("default");
            expect(m.listeners).toHaveLength(0);
        });

        test("accepts custom name", () => {
            const m = new EventListenerManager("custom");
            expect(m.name).toBe("custom");
        });
    });

    // --- addEventListener ------------------------------------------------------

    describe("addEventListener", () => {
        test("adds listener and returns id", () => {
            const handler = vi.fn<() => void>();
            const id = manager.addEventListener(mockElement, "click", handler);
            expect(typeof id).toBe("number");
            expect(id).toBeGreaterThan(0);
            expect(mockElement.addEventListener).toHaveBeenCalledWith("click", handler, false);
        });

        test("stores listener metadata", () => {
            const handler = vi.fn<() => void>();
            const id = manager.addEventListener(mockElement, "click", handler, false, "myLabel");
            expect(manager.getCount()).toBe(1);
            const active = manager.listActiveListeners();
            expect((active[0] as (typeof active)[number]).id).toBe(id);
            expect((active[0] as (typeof active)[number]).event).toBe("click");
            expect((active[0] as (typeof active)[number]).label).toBe("myLabel");
        });

        test("returns null for null target", () => {
            const id = manager.addEventListener(null, "click", vi.fn<() => void>());
            expect(id).toBeNull();
            expect(mockLog.warn).toHaveBeenCalled();
        });

        test("returns null when target lacks addEventListener", () => {
            const id = manager.addEventListener(
                { notElement: true } as never,
                "click",
                vi.fn<() => void>()
            );
            expect(id).toBeNull();
        });

        test("increments id on each call", () => {
            const id1 = manager.addEventListener(mockElement, "click", vi.fn<() => void>());
            const id2 = manager.addEventListener(mockElement, "mouseover", vi.fn<() => void>());
            expect(id2).toBe((id1 as number) + 1);
        });

        test("accepts options object", () => {
            const handler = vi.fn<() => void>();
            const opts = { once: true, capture: false };
            manager.addEventListener(mockElement, "click", handler, opts);
            expect(mockElement.addEventListener).toHaveBeenCalledWith("click", handler, opts);
        });
    });

    // --- addEmitterListener ----------------------------------------------------

    describe("addEmitterListener", () => {
        test("adds Emitter listener and returns id", () => {
            const handler = vi.fn<() => void>();
            const id = manager.addEmitterListener(mockElement, "moveend", handler, "emitter-label");
            expect(typeof id).toBe("number");
            expect(mockElement.on).toHaveBeenCalledWith("moveend", handler);
        });

        test("stores emitter type in metadata", () => {
            const handler = vi.fn<() => void>();
            manager.addEmitterListener(mockElement, "zoomend", handler);
            const active = manager.listActiveListeners();
            expect((active[0] as (typeof active)[number]).type).toBe("emitter");
        });

        test("returns null for null target", () => {
            const id = manager.addEmitterListener(null, "click", vi.fn<() => void>());
            expect(id).toBeNull();
            expect(mockLog.warn).toHaveBeenCalled();
        });

        test("returns null when target lacks on()", () => {
            const id = manager.addEmitterListener(
                { noOn: true } as never,
                "click",
                vi.fn<() => void>()
            );
            expect(id).toBeNull();
        });
    });

    // --- removeListener --------------------------------------------------------

    describe("removeListener", () => {
        test("removes DOM listener by id and calls removeEventListener", () => {
            const handler = vi.fn<() => void>();
            const id = manager.addEventListener(mockElement, "click", handler);
            const result = manager.removeListener(id as number);
            expect(result).toBe(true);
            expect(manager.getCount()).toBe(0);
            expect(mockElement.removeEventListener).toHaveBeenCalledWith(
                "click",
                handler,
                undefined
            );
        });

        test("removes Emitter listener by id and calls off()", () => {
            const handler = vi.fn<() => void>();
            const id = manager.addEmitterListener(mockElement, "moveend", handler);
            const result = manager.removeListener(id as number);
            expect(result).toBe(true);
            expect(mockElement.off).toHaveBeenCalledWith("moveend", handler);
        });

        test("returns false for unknown id", () => {
            expect(manager.removeListener(9999)).toBe(false);
        });
    });

    // --- removeListenersForTarget ----------------------------------------------

    describe("removeListenersForTarget", () => {
        test("removes all listeners for a given target", () => {
            const handler = vi.fn<() => void>();
            manager.addEventListener(mockElement, "click", handler);
            manager.addEventListener(mockElement, "mouseover", handler);
            const count = manager.removeListenersForTarget(mockElement);
            expect(count).toBe(2);
            expect(manager.getCount()).toBe(0);
        });

        test("returns 0 when target has no listeners", () => {
            expect(manager.removeListenersForTarget(mockElement)).toBe(0);
        });

        test("only removes listeners for specified target", () => {
            const el2 = {
                addEventListener: vi.fn<() => void>(),
                removeEventListener: vi.fn<() => void>(),
            } as MockDomTarget;
            manager.addEventListener(mockElement, "click", vi.fn<() => void>());
            manager.addEventListener(el2, "click", vi.fn<() => void>());
            manager.removeListenersForTarget(mockElement);
            expect(manager.getCount()).toBe(1);
        });
    });

    // --- removeAll -------------------------------------------------------------

    describe("removeAll", () => {
        test("removes all DOM listeners", () => {
            manager.addEventListener(mockElement, "click", vi.fn<() => void>());
            manager.addEventListener(mockElement, "keydown", vi.fn<() => void>());
            manager.removeAll();
            expect(manager.getCount()).toBe(0);
            expect(mockElement.removeEventListener).toHaveBeenCalledTimes(2);
        });

        test("removes Emitter listeners via off()", () => {
            manager.addEmitterListener(mockElement, "moveend", vi.fn<() => void>());
            manager.removeAll();
            expect(mockElement.off).toHaveBeenCalledTimes(1);
        });

        test("does nothing when no listeners registered", () => {
            expect(() => manager.removeAll()).not.toThrow();
        });
    });

    // --- getCount --------------------------------------------------------------

    describe("getCount", () => {
        test("returns 0 initially", () => {
            expect(manager.getCount()).toBe(0);
        });

        test("returns correct count after adds", () => {
            manager.addEventListener(mockElement, "click", vi.fn<() => void>());
            manager.addEventListener(mockElement, "keyup", vi.fn<() => void>());
            expect(manager.getCount()).toBe(2);
        });
    });

    // --- listActiveListeners ---------------------------------------------------

    describe("listActiveListeners", () => {
        test("returns array with id, event, label, type, age", () => {
            manager.addEventListener(mockElement, "click", vi.fn<() => void>(), false, "lbl");
            const list = manager.listActiveListeners();
            expect(list).toHaveLength(1);
            expect(list[0]).toMatchObject({ event: "click", label: "lbl", type: "dom" });
            expect(typeof (list[0] as (typeof list)[number]).age).toBe("number");
        });

        test("emitter type shows 'emitter'", () => {
            manager.addEmitterListener(mockElement, "zoom", vi.fn<() => void>());
            const list = manager.listActiveListeners();
            expect((list[0] as (typeof list)[number]).type).toBe("emitter");
        });
    });

    // --- destroy ---------------------------------------------------------------

    describe("destroy", () => {
        test("calls removeAll and logs", () => {
            manager.addEventListener(mockElement, "click", vi.fn<() => void>());
            manager.destroy();
            expect(manager.getCount()).toBe(0);
            expect(mockLog.info).toHaveBeenCalled();
        });
    });
});

// --- events shorthand API ------------------------------------------------------

describe("events shorthand API", () => {
    let el: MockDomTarget;

    beforeEach(() => {
        el = {
            addEventListener: vi.fn<() => void>(),
            removeEventListener: vi.fn<() => void>(),
        } as MockDomTarget;
    });

    afterEach(() => {
        events.offAll();
    });

    test("events.on adds a listener and returns an id", () => {
        const id = events.on(el, "click", vi.fn<() => void>());
        expect(typeof id).toBe("number");
    });

    test("events.off removes a listener by id", () => {
        const id = events.on(el, "click", vi.fn<() => void>());
        events.off(id as number);
        expect(el.removeEventListener).toHaveBeenCalled();
    });

    test("events.getCount returns active listener count", () => {
        const initial = events.getCount();
        events.on(el, "click", vi.fn<() => void>());
        expect(events.getCount()).toBeGreaterThanOrEqual(initial + 1);
    });

    test("events.listActive returns array", () => {
        expect(Array.isArray(events.listActive())).toBe(true);
    });

    test("events.createManager creates a named EventListenerManager", () => {
        const m = events.createManager("newMgr");
        expect(m).toBeInstanceOf(EventListenerManager);
        expect(m.name).toBe("newMgr");
    });

    test("events.onEmitter adds Emitter listener", () => {
        const leafletEl = { on: vi.fn<() => void>(), off: vi.fn<() => void>() };
        const id = events.onEmitter(leafletEl, "moveend", vi.fn<() => void>(), "emitter-test");
        expect(typeof id).toBe("number");
        expect(leafletEl.on).toHaveBeenCalled();
    });

    test("events.offTarget removes all listeners for element", () => {
        events.on(el, "click", vi.fn<() => void>());
        events.on(el, "keyup", vi.fn<() => void>());
        events.offTarget(el);
        expect(el.removeEventListener).toHaveBeenCalled();
    });
});

// --- globalEventManager --------------------------------------------------------

describe("globalEventManager", () => {
    test("is an EventListenerManager instance", () => {
        expect(globalEventManager).toBeInstanceOf(EventListenerManager);
        expect(globalEventManager.name).toBe("global");
    });
});
