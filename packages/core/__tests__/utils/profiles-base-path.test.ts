/**
 * The single rule for where a profile's resources live (`utils/general/profiles-base-path.ts`).
 *
 * What it must hold, each a way the scattered joins it replaces failed: a base copied with its
 * trailing slash must not double it (`…/geoleaf//tourism/…` is a 404 on an object store); an
 * absolute data URL names its own origin and is never glued under the profile; `../` escapes
 * the layer directory to the profile folder; `/` stays rooted at the application's origin.
 */
import { describe, test, expect } from "vitest";
import {
    isAbsoluteHttpUrl,
    normalizeProfilesBasePath,
    resolveProfileDataPath,
} from "../../src/utils/general/profiles-base-path.js";
import { layerDataPath } from "../../src/utils/general/layer-data-path.js";

describe("normalizeProfilesBasePath", () => {
    test("trims and strips every trailing slash, absolute URL or relative path", () => {
        expect(normalizeProfilesBasePath(" https://cdn.test/geoleaf/ ", "profiles")).toBe(
            "https://cdn.test/geoleaf"
        );
        expect(normalizeProfilesBasePath("./profiles//", "profiles")).toBe("./profiles");
    });

    test("falls back on the caller's default for a blank or non-string value", () => {
        expect(normalizeProfilesBasePath(undefined, "profiles")).toBe("profiles");
        expect(normalizeProfilesBasePath("   ", "../profiles")).toBe("../profiles");
        expect(normalizeProfilesBasePath(42, "profiles")).toBe("profiles");
    });

    test("a base of slashes only stays rooted at the origin", () => {
        expect(normalizeProfilesBasePath("/", "profiles")).toBe("");
    });
});

describe("isAbsoluteHttpUrl", () => {
    test("names http and https, case-insensitive, and nothing else", () => {
        expect(isAbsoluteHttpUrl("https://a.test/x")).toBe(true);
        expect(isAbsoluteHttpUrl("HTTP://a.test/x")).toBe(true);
        expect(isAbsoluteHttpUrl("//a.test/x")).toBe(false);
        expect(isAbsoluteHttpUrl("data/x.geojson")).toBe(false);
    });
});

describe("resolveProfileDataPath", () => {
    const base = "https://cdn.test/geoleaf";

    test("relative to the layer directory, under the base", () => {
        expect(resolveProfileDataPath("data/x.geojson", base, "tourism", "layers/a")).toBe(
            "https://cdn.test/geoleaf/tourism/layers/a/data/x.geojson"
        );
    });

    test("relative to the profile folder without a layer directory", () => {
        expect(resolveProfileDataPath("x.geojson", base, "tourism")).toBe(
            "https://cdn.test/geoleaf/tourism/x.geojson"
        );
    });

    test("`../` escapes the layer directory to the profile folder", () => {
        expect(resolveProfileDataPath("../raw/x.json", base, "tourism", "layers/a")).toBe(
            "https://cdn.test/geoleaf/tourism/raw/x.json"
        );
    });

    test("an absolute URL and a `/`-rooted path are returned as-is", () => {
        expect(resolveProfileDataPath("https://open.test/x.geojson", base, "t", "layers/a")).toBe(
            "https://open.test/x.geojson"
        );
        expect(resolveProfileDataPath("/shared/x.geojson", base, "t", "layers/a")).toBe(
            "/shared/x.geojson"
        );
    });
});

describe("layerDataPath — an absolute data.file", () => {
    test("is returned as declared, not prefixed with the data directory", () => {
        expect(
            layerDataPath({ data: { directory: "data", file: "https://open.test/x.geojson" } })
        ).toBe("https://open.test/x.geojson");
    });
});
