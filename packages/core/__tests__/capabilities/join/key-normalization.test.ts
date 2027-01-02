/**
 * Key normalization of the attribute join — each form a statistics source really serves, as a
 * synthetic fixture: no source is named, only the shape of its codes.
 *
 * The invariant every case leans on: a key stays a STRING. A code read as a number loses its
 * leading zero, and the join then misses every territory whose code starts with `0` — silently.
 */
import { describe, expect, it } from "vitest";

import { normalizeKey } from "../../../src/capabilities/join/key-normalization.js";

describe("normalizeKey — the implicit trim, and nothing else implicit", () => {
    it("trims surrounding spaces, the padding of fixed-width exports", () => {
        expect(normalizeKey("GM1680    ")).toEqual({ kind: "key", key: "GM1680" });
        expect(normalizeKey("  01001")).toEqual({ kind: "key", key: "01001" });
    });

    it("🛑 keeps a leading zero: `01001` is never the number 1001", () => {
        expect(normalizeKey("01001")).toEqual({ kind: "key", key: "01001" });
    });

    it("does not restore a dropped zero by itself — a guess would be invisible", () => {
        expect(normalizeKey("1001")).toEqual({ kind: "key", key: "1001" });
    });

    it("keeps the case as it comes without a declared `case`", () => {
        expect(normalizeKey("2a")).toEqual({ kind: "key", key: "2a" });
    });

    it("writes a JSON number back as text, without padding", () => {
        expect(normalizeKey(8)).toEqual({ kind: "key", key: "8" });
    });

    it("has no key for an empty string, `null`, a boolean, an object or NaN", () => {
        for (const raw of ["", "   ", null, undefined, true, {}, Number.NaN]) {
            expect(normalizeKey(raw)).toEqual({ kind: "none" });
        }
    });
});

describe("normalizeKey — declared, literal operations", () => {
    it("restores leading zeros with `padStart`", () => {
        expect(normalizeKey("1001", { padStart: { length: 5 } })).toEqual({
            kind: "key",
            key: "01001",
        });
        expect(normalizeKey(8, { padStart: { length: 3 } })).toEqual({ kind: "key", key: "008" });
    });

    it("pads to the longest key the schema allows, whatever length is declared", () => {
        const padded = normalizeKey("7", { padStart: { length: 1_000_000_000 } });
        expect(padded).toEqual({ kind: "key", key: "7".padStart(64, "0") });
    });

    it("pads with the declared character", () => {
        expect(normalizeKey("7", { padStart: { length: 3, char: "x" } })).toEqual({
            kind: "key",
            key: "xx7",
        });
    });

    it("leaves a key already long enough untouched", () => {
        expect(normalizeKey("2A", { padStart: { length: 2 } })).toEqual({ kind: "key", key: "2A" });
    });

    it("strips a vintage prefix, the first that matches", () => {
        const rule = { stripPrefix: ["2025-COM-", "2025-DEP-"] };
        expect(normalizeKey("2025-COM-01001", rule)).toEqual({ kind: "key", key: "01001" });
        expect(normalizeKey("2025-DEP-2A", rule)).toEqual({ kind: "key", key: "2A" });
    });

    it("treats a prefix as LITERAL text — regex syntax matches nothing", () => {
        expect(normalizeKey("FR_01001", { stripPrefix: ["^FR_"] })).toEqual({
            kind: "key",
            key: "FR_01001",
        });
        expect(normalizeKey("FR_01001", { stripPrefix: [".*_"] })).toEqual({
            kind: "key",
            key: "FR_01001",
        });
    });

    it("strips one-letter prefixes too (`D2A`)", () => {
        expect(normalizeKey("D2A", { stripPrefix: ["D"] })).toEqual({ kind: "key", key: "2A" });
    });

    it("folds the case after the prefix, so a prefix is written as the source writes it", () => {
        expect(normalizeKey("dep-2a", { stripPrefix: ["dep-"], case: "upper" })).toEqual({
            kind: "key",
            key: "2A",
        });
    });

    it("unwraps a one-element array, and only when declared", () => {
        expect(normalizeKey(["2A"], { unwrap: true })).toEqual({ kind: "key", key: "2A" });
        expect(normalizeKey(["2A"])).toEqual({ kind: "none" });
        expect(normalizeKey(["2A", "2B"], { unwrap: true })).toEqual({ kind: "none" });
    });

    it("sets a sentinel aside, as written or once normalized", () => {
        expect(normalizeKey("-99", { ignore: ["-99"] })).toEqual({ kind: "ignored", key: "-99" });
        expect(normalizeKey("-99", { ignore: ["-99"], padStart: { length: 5 } })).toEqual({
            kind: "ignored",
            key: "-99",
        });
        expect(normalizeKey("X-99", { ignore: ["-99"], stripPrefix: ["X"] })).toEqual({
            kind: "ignored",
            key: "-99",
        });
    });

    it("has no key once a prefix leaves nothing", () => {
        expect(normalizeKey("FR_", { stripPrefix: ["FR_"] })).toEqual({ kind: "none" });
    });
});
