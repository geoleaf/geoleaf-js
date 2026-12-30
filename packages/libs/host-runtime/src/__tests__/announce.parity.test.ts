// @vitest-environment happy-dom
/*!
 * @geoleaf/host-runtime — status messages: the rule, and the plugins' copy equal to the core's
 * © 2026 Mattieu Pottier — MIT License
 *
 * `ui/announce.ts` is a deliberate COPY of the core's `kernel/shared/live-announcer.ts` (the core
 * does not import this library, and the plugins do not import the core). Every scenario below runs
 * on both: the first one on which they differ reddens, so the copy cannot drift — a toast of the
 * core and a status of a plugin would otherwise be said by two rules into the same regions.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import * as plugins from "../ui/announce.js";

// Loaded by its absolute path — see `button-hold.parity.test.ts` for why not by URL.
type Announcer = Pick<typeof plugins, "announce" | "ensureLiveRegions" | "LIVE_REGION_IDS">;
const CORE_ANNOUNCER = new URL(
    "../../../../core/src/kernel/shared/live-announcer.ts",
    import.meta.url
).pathname.replace(/^\/@fs/, "");
const core = (await import(/* @vite-ignore */ CORE_ANNOUNCER)) as Announcer;

beforeEach(() => {
    vi.useFakeTimers();
});

afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = "";
});

const polite = () => document.getElementById("gl-live-polite");
const assertive = () => document.getElementById("gl-live-assertive");
/** What the polite region says right now, message by message. */
const said = (region = polite()) =>
    Array.from(region?.children ?? []).map((node) => node.textContent);

const IMPLS = [
    ["host-runtime", plugins],
    ["core", core],
] as const;

describe.each(IMPLS)("%s — the two regions", (_name, impl) => {
    it("are created empty, with their roles, once — whoever asks", () => {
        impl.ensureLiveRegions();
        impl.ensureLiveRegions();
        expect(document.querySelectorAll("#gl-live-polite")).toHaveLength(1);
        expect(document.querySelectorAll("#gl-live-assertive")).toHaveLength(1);
        expect(polite()!.getAttribute("role")).toBe("status");
        expect(polite()!.getAttribute("aria-live")).toBe("polite");
        expect(assertive()!.getAttribute("role")).toBe("alert");
        expect(assertive()!.getAttribute("aria-live")).toBe("assertive");
        expect(polite()!.textContent).toBe("");
        expect(polite()!.style.position).toBe("absolute");
    });

    it("are the same pair for the core and for every plugin copy", () => {
        core.ensureLiveRegions();
        impl.announce("from a plugin");
        plugins.announce("from another");
        expect(document.querySelectorAll("#gl-live-polite")).toHaveLength(1);
    });
});

describe.each(IMPLS)("%s — announce", (_name, impl) => {
    it("lands in a region that was already there, empty, and fills it after a short delay", () => {
        impl.announce("3 résultats");
        // The region exists, and the message node is in it — still empty.
        expect(said()).toEqual([""]);
        vi.advanceTimersByTime(50);
        expect(said()).toEqual(["3 résultats"]);
    });

    it("says an error in the assertive region", () => {
        impl.announce("Échec", { politeness: "assertive" });
        vi.advanceTimersByTime(50);
        expect(said(assertive())).toEqual(["Échec"]);
        expect(said()).toEqual([]);
    });

    it("says the same message repeated within the window once", () => {
        impl.announce("Enregistré");
        impl.announce("Enregistré");
        vi.advanceTimersByTime(2000);
        impl.announce("Enregistré");
        vi.advanceTimersByTime(50);
        // Once in the first second, once again after it: not three times, not once.
        expect(said()).toEqual(["Enregistré"]);
        expect(polite()!.childElementCount).toBe(1);
    });

    it("merges a burst of one key: the first is said, then only the last, after the window", () => {
        impl.announce("10 m", { key: "distance" });
        vi.advanceTimersByTime(50);
        impl.announce("20 m", { key: "distance" });
        impl.announce("30 m", { key: "distance" });
        expect(said()).toEqual(["10 m"]);
        // The window closes one second after the FIRST message: the last text goes in, empty.
        vi.advanceTimersByTime(950);
        expect(said()).toEqual([""]);
        vi.advanceTimersByTime(50);
        expect(said()).toEqual(["30 m"]);
    });

    it("does not merge two keys", () => {
        impl.announce("Couche chargée", { key: "layer" });
        impl.announce("3 résultats", { key: "filter" });
        vi.advanceTimersByTime(50);
        expect(said()).toEqual(["Couche chargée", "3 résultats"]);
    });

    it("holds three messages at most, and lets each go after a while", () => {
        for (const n of [1, 2, 3, 4, 5]) impl.announce(`message ${n}`);
        vi.advanceTimersByTime(50);
        expect(said()).toEqual(["message 3", "message 4", "message 5"]);
        vi.advanceTimersByTime(7000);
        expect(said()).toEqual([]);
    });

    it("writes a merged message into the page of its region, even once that page is gone", () => {
        impl.announce("10 m", { key: "distance" });
        impl.announce("20 m", { key: "distance" });
        const region = polite()!;
        // A page torn down with a message still waiting: the timer outlives the global.
        vi.stubGlobal("document", undefined);
        try {
            expect(() => vi.advanceTimersByTime(1050)).not.toThrow();
        } finally {
            vi.unstubAllGlobals();
        }
        expect(said(region)).toEqual(["20 m"]);
    });

    it("ignores blank text", () => {
        impl.announce("   ");
        expect(said()).toEqual([]);
    });
});

describe("announce — the two copies answer alike", () => {
    /** One scenario, observed step by step, in a shape two implementations compare on. */
    function run(impl: Announcer) {
        document.body.innerHTML = "";
        const seen: unknown[] = [];
        const snap = () => seen.push([said(), said(assertive())]);
        impl.announce("a");
        impl.announce("b", { key: "k" });
        snap();
        vi.advanceTimersByTime(50);
        snap();
        impl.announce("c", { key: "k" });
        impl.announce("a");
        impl.announce("err", { politeness: "assertive" });
        vi.advanceTimersByTime(1000);
        snap();
        vi.advanceTimersByTime(50);
        snap();
        vi.advanceTimersByTime(8000);
        snap();
        return seen;
    }

    it("on a mixed scenario, every step", () => {
        expect(run(plugins)).toEqual(run(core));
        expect(core.LIVE_REGION_IDS).toEqual(plugins.LIVE_REGION_IDS);
    });
});
