/**
 * Tests for config/debug-flag — getDebugMode()
 * Batch D1: covers lines 24-26 (0% → 100%)
 */

import { describe, it, expect, afterEach } from "vitest";
import { getDebugMode } from "../../src/kernel/config/debug-flag.js";

const G = globalThis as { GeoLeaf?: Record<string, unknown> };

describe("config/debug-flag", () => {
    afterEach(() => {
        delete G.GeoLeaf;
    });

    it("returns false when globalThis.GeoLeaf is undefined", () => {
        delete G.GeoLeaf;
        expect(getDebugMode()).toBe(false);
    });

    it("returns false when globalThis.GeoLeaf.DEBUG is undefined", () => {
        G.GeoLeaf = {};
        expect(getDebugMode()).toBe(false);
    });

    it("returns false when globalThis.GeoLeaf.DEBUG is false", () => {
        G.GeoLeaf = { DEBUG: false };
        expect(getDebugMode()).toBe(false);
    });

    it("returns true when globalThis.GeoLeaf.DEBUG is true", () => {
        G.GeoLeaf = { DEBUG: true };
        expect(getDebugMode()).toBe(true);
    });

    it("returns false when globalThis.GeoLeaf.DEBUG is truthy but not boolean true", () => {
        G.GeoLeaf = { DEBUG: 1 };
        expect(getDebugMode()).toBe(false);
    });
});
