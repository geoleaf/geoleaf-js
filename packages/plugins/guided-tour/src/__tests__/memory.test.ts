/** What a device remembers of the tour, and what it forgets. */
import { afterEach, describe, expect, it, vi } from "vitest";
import {
    forgetMemory,
    keepAnswer,
    keepSeen,
    noteResumePoint,
    readMemory,
    readResumePoint,
} from "../memory.js";

const POINT = { profile: "demo", chapters: ["map"], step: "map.move", before: { layers: {} } };

afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
    sessionStorage.clear();
});

describe("the memory of the device", () => {
    it("keeps the answer and the chapters seen, once each", () => {
        expect(readMemory()).toEqual({ hasAnswered: false, seen: [] });
        keepAnswer();
        keepSeen("map");
        keepSeen("map");
        keepSeen("find");
        expect(readMemory()).toEqual({ hasAnswered: true, seen: ["map", "find"] });
    });

    it("forgets everything", () => {
        keepAnswer();
        noteResumePoint(POINT);
        forgetMemory();
        expect(readMemory().hasAnswered).toBe(false);
        expect(readResumePoint()).toBeNull();
    });

    it("🛑 says it when the browser refuses, and forgets the rest", () => {
        noteResumePoint(POINT);
        vi.stubGlobal("localStorage", {
            removeItem: () => {
                throw new Error("storage refused");
            },
        });
        expect(() => forgetMemory()).toThrow("storage refused");
        expect(readResumePoint()).toBeNull();
    });

    it.each(["{", "3", '"x"', "null", '{"seen":"map"}'])("survives %s", (text) => {
        localStorage.setItem("gl-guided-tour", text);
        expect(readMemory()).toEqual({ hasAnswered: false, seen: [] });
    });

    it("lives without storage", () => {
        const refused = {
            getItem: () => {
                throw new Error("refused");
            },
            setItem: () => {
                throw new Error("refused");
            },
        };
        vi.stubGlobal("localStorage", refused);
        expect(() => keepAnswer()).not.toThrow();
        expect(readMemory().hasAnswered).toBe(false);
    });
});

describe("what a reload carries over", () => {
    it("is read back, then taken away", () => {
        noteResumePoint(POINT);
        expect(readResumePoint()).toEqual(POINT);
        noteResumePoint(null);
        expect(readResumePoint()).toBeNull();
    });

    it.each(["{}", '{"profile":"demo"}', '{"profile":"demo","chapters":"map","step":"x"}'])(
        "refuses %s",
        (text) => {
            sessionStorage.setItem("gl-guided-tour-resume", text);
            expect(readResumePoint()).toBeNull();
        }
    );
});
