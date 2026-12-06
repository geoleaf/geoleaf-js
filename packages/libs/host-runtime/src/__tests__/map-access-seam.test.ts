/*!
 * @geoleaf/host-runtime — map-access-seam tests
 * © 2026 Mattieu Pottier — MIT License
 *
 * The core is stood in for by its introspection rows and a `MapAccess` object. A plugin must get
 * `null` — and keep its pointer gesture — whenever the capability cannot serve.
 */
import { afterEach, describe, expect, it } from "vitest";
import { getMapAccess, MAP_ACCESS_CAPABILITY } from "../map-access-seam.js";

type Row = { id: string; embarked: boolean; enabled: boolean };
const carrier = globalThis as { GeoLeaf?: unknown };

function api(enabled = true): Record<string, unknown> {
    return {
        isEnabled: () => enabled,
        openFeature: () => true,
        pickPoint: () => Promise.resolve(null),
        pickExtent: () => Promise.resolve(null),
        startPointSession: () => Promise.resolve({ points: () => [], stop: () => undefined }),
    };
}

function mount(rows: Row[] | undefined, mapAccess?: unknown): void {
    carrier.GeoLeaf = {
        ...(rows === undefined ? {} : { Introspection: { getCapabilityStatus: () => rows } }),
        ...(mapAccess === undefined ? {} : { MapAccess: mapAccess }),
    };
}

const ON: Row = { id: MAP_ACCESS_CAPABILITY, embarked: true, enabled: true };

afterEach(() => {
    delete carrier.GeoLeaf;
});

describe("getMapAccess", () => {
    it("hands over the capability when it is embarked, on and mounted", () => {
        const mounted = api();
        mount([ON], mounted);
        expect(getMapAccess()).toBe(mounted);
    });

    it("is null without a core", () => {
        expect(getMapAccess()).toBeNull();
    });

    it("is null when the core says the capability is absent from the bundle", () => {
        mount([{ id: "legend", embarked: true, enabled: true }], api());
        expect(getMapAccess()).toBeNull();
    });

    it("is null when the profile switches the capability off", () => {
        mount([{ ...ON, enabled: false }], api());
        expect(getMapAccess()).toBeNull();
    });

    it("is null when the façade says it is disabled, even if introspection cannot tell", () => {
        mount(undefined, api(false));
        expect(getMapAccess()).toBeNull();
    });

    it("is null when the façade is not mounted yet or lacks a member", () => {
        mount([ON]);
        expect(getMapAccess()).toBeNull();
        const partial = api();
        delete partial.pickExtent;
        mount([ON], partial);
        expect(getMapAccess()).toBeNull();
        const noSession = api();
        delete noSession.startPointSession;
        mount([ON], noSession);
        expect(getMapAccess()).toBeNull();
    });

    it("serves before the boot declares anything, when the façade is there", () => {
        const mounted = api();
        mount([], mounted);
        expect(getMapAccess()).toBe(mounted);
    });
});
