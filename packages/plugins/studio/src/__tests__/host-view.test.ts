/*!
 * @geoleaf-plugins/studio — tests: the extent a new profile starts on
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

import { afterEach, describe, expect, it, vi } from "vitest";

import { hostViewExtent } from "../adapters/preview.js";
import { createEmptyDraft } from "@geoleaf/profile-kit";

const hostWithView = (getBounds: () => unknown): void =>
    void vi.stubGlobal("GeoLeaf", { Core: { getMap: () => ({ getBounds }) } });

afterEach(() => vi.unstubAllGlobals());

describe("the host map's view, for a new profile", () => {
    it("is written as profile.json writes bounds, south-west then north-east, rounded", () => {
        hostWithView(() => ({ north: 45.1234567, south: 44, east: 6.5, west: 4.0000049 }));
        expect(hostViewExtent()).toEqual({
            bounds: [
                [44, 4],
                [45.12346, 6.5],
            ],
        });
    });

    it.each([
        ["no host", undefined],
        ["no map", { Core: { getMap: () => null } }],
        ["a map without getBounds", { Core: { getMap: () => ({}) } }],
    ])("is null with %s", (_, host) => {
        vi.stubGlobal("GeoLeaf", host);
        expect(hostViewExtent()).toBeNull();
    });

    it.each([
        ["a non-finite edge", { north: Number.NaN, south: 44, east: 6, west: 4 }],
        ["an empty extent", { north: 44, south: 44, east: 6, west: 4 }],
    ])("is null with %s", (_, view) => {
        hostWithView(() => view);
        expect(hostViewExtent()).toBeNull();
    });

    it("is null when reading the view throws", () => {
        hostWithView(() => {
            throw new Error("map removed");
        });
        expect(hostViewExtent()).toBeNull();
    });
});

describe("a new draft", () => {
    it("starts on the extent it is given, a copy of it", () => {
        const map = {
            bounds: [
                [44, 4],
                [45, 6],
            ],
        };
        const profile = createEmptyDraft("demo", map).files.get("profile.json")?.base;
        expect(profile?.["map"]).toEqual(map);
        expect(profile?.["map"]).not.toBe(map);
    });
});
