/**
 * Phase 60 — Step 1.9: src/globals/globals.storage.ts (0% → 60%)
 */
import { describe, it, expect, vi } from "vitest";

vi.mock("../../src/kernel/storage/offline-detector.ts", () => ({
    OfflineDetector: {},
}));
vi.mock("../../src/kernel/storage/sw-register.ts", () => ({
    SWRegister: {},
}));

import "../../src/globals/globals.storage.js";

/** The namespace the module under test mounts on. */
const G = globalThis as typeof globalThis & { GeoLeaf: Record<string, unknown> };

describe("globals/globals.storage (step 1.9)", () => {
    it("attache _OfflineDetector et Storage au namespace GeoLeaf", () => {
        expect(G.GeoLeaf).toBeDefined();
        expect(G.GeoLeaf._OfflineDetector).toBeDefined();
        expect(G.GeoLeaf.Storage).toBeDefined();
        expect(typeof G.GeoLeaf.Storage).toBe("object");
    });
});
