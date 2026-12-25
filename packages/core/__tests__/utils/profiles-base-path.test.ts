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
    resolveOwnFolderPath,
    resolveProfileTablePath,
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

describe("resolveProfileTablePath", () => {
    test("a relative table path lives in the profile folder, wherever the profiles are served", () => {
        expect(resolveProfileTablePath("layers/pays/data/t.csv", "profiles", "monde")).toBe(
            "profiles/monde/layers/pays/data/t.csv"
        );
        expect(
            resolveProfileTablePath("layers/pays/data/t.csv", "https://cdn.test/geoleaf", "monde")
        ).toBe("https://cdn.test/geoleaf/monde/layers/pays/data/t.csv");
    });

    test("🛑 the writing of before, `profiles/<this profile>/…`, follows the profile", () => {
        expect(
            resolveProfileTablePath("profiles/monde/layers/pays/data/t.csv", "profiles", "monde")
        ).toBe("profiles/monde/layers/pays/data/t.csv");
        // Under another base, the file it names is the profile's own: it is there, not on the page.
        expect(
            resolveProfileTablePath("profiles/monde/t.csv", "https://cdn.test/geoleaf", "monde")
        ).toBe("https://cdn.test/geoleaf/monde/t.csv");
    });

    test("`profiles/` and another folder is still read from the page", () => {
        for (const url of ["profiles/shared/t.csv", "profiles/monde2/t.csv", "profiles/monde"]) {
            expect(resolveProfileTablePath(url, "https://cdn.test/geoleaf", "monde")).toBe(url);
        }
    });

    test("an absolute URL, a rooted path and a scheme are handed back for the caller to judge", () => {
        for (const url of ["https://example.test/t.csv", "/t.csv", "//host/t.csv", "data:x"]) {
            expect(resolveProfileTablePath(url, "profiles", "monde")).toBe(url);
        }
    });

    test("without an active profile there is no folder to place the table in", () => {
        expect(resolveProfileTablePath("data/t.csv", "profiles", "")).toBe("data/t.csv");
    });
});

describe("resolveOwnFolderPath — an image the profile writes from the page", () => {
    const REMOTE = "https://cdn.test/geoleaf/";
    test("🛑 an address in the profile's own folder is read where the profile is served", () => {
        for (const url of ["profiles/monde/icons/s.svg", "../profiles/monde/icons/s.svg"]) {
            expect(resolveOwnFolderPath(url, REMOTE, "monde")).toBe(
                "https://cdn.test/geoleaf/monde/icons/s.svg"
            );
        }
        expect(resolveOwnFolderPath("../profiles/monde/s.svg", "/app/profiles", "monde")).toBe(
            "/app/profiles/monde/s.svg"
        );
    });

    test("any other address, or no usable base or profile, is returned as declared", () => {
        for (const url of ["https://x.test/s.svg", "/s.svg", "icons/s.svg", "profiles/other/s.svg"])
            expect(resolveOwnFolderPath(url, REMOTE, "monde")).toBe(url);
        const own = "../profiles/monde/s.svg";
        expect(resolveOwnFolderPath(own, undefined, "monde")).toBe(own);
        expect(resolveOwnFolderPath(own, " ", "monde")).toBe(own);
        expect(resolveOwnFolderPath(own, REMOTE, "")).toBe(own);
    });
});
