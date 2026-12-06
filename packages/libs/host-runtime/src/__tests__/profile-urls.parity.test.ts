/*!
 * @geoleaf/host-runtime — profile addresses: the plugins' copy equals the core rule
 * © 2026 Mattieu Pottier — MIT License
 *
 * `profile-urls.ts` is a deliberate COPY of the core's `utils/general/profiles-base-path.ts`
 * (the core does not publish that module). Both run here on the same table: the first input on
 * which they differ reddens, so the copy cannot drift — a plugin would otherwise cache or fetch
 * a layer under another address than the core's loader asks.
 */
import { describe, it, expect, afterEach } from "vitest";
import * as plugins from "../profile-urls.js";
import type { GeoLeafHost } from "../host.js";

// The original is loaded by URL, not by a static import: it lives outside this package's
// `rootDir`, and the suites' type-check (TTC) refuses a file it cannot own. Its shape is
// asserted against the copy's own signatures — the parity below is what holds the behaviour.
type Rule = Pick<
    typeof plugins,
    "isAbsoluteHttpUrl" | "normalizeProfilesBasePath" | "resolveProfileDataPath"
>;
const CORE_RULE = new URL(
    "../../../../core/src/utils/general/profiles-base-path.ts",
    import.meta.url
).href;
const core = (await import(/* @vite-ignore */ CORE_RULE)) as Rule;

const BASES: unknown[] = [
    "https://cdn.test/geoleaf/",
    " ./profiles// ",
    "profiles",
    "/",
    "",
    "   ",
    undefined,
    null,
    42,
];

const DATA_FILES = [
    "data/x.geojson",
    "x.geojson",
    "../raw/x.json",
    "/shared/x.geojson",
    "https://open.test/x.geojson",
    "HTTP://open.test/x.geojson",
];

describe("profile-urls — parity with the core rule", () => {
    it("normalizeProfilesBasePath answers like the core's on every base", () => {
        for (const raw of BASES) {
            for (const fallback of ["profiles", "../profiles"]) {
                expect(plugins.normalizeProfilesBasePath(raw, fallback), String(raw)).toBe(
                    core.normalizeProfilesBasePath(raw, fallback)
                );
            }
        }
    });

    it("resolveProfileDataPath answers like the core's on every path", () => {
        for (const dataFile of DATA_FILES) {
            for (const dir of ["layers/a", undefined, null]) {
                expect(
                    plugins.resolveProfileDataPath(dataFile, "https://cdn.test/geoleaf", "t", dir),
                    `${dataFile} / ${dir}`
                ).toBe(core.resolveProfileDataPath(dataFile, "https://cdn.test/geoleaf", "t", dir));
            }
        }
    });

    it("isAbsoluteHttpUrl answers like the core's", () => {
        for (const value of [...DATA_FILES, "//cdn.test/x"]) {
            expect(plugins.isAbsoluteHttpUrl(value), value).toBe(core.isAbsoluteHttpUrl(value));
        }
    });
});

describe("readProfilesBasePath", () => {
    const carrier = globalThis as { GeoLeaf?: GeoLeafHost };
    afterEach(() => {
        delete carrier.GeoLeaf;
    });

    it("reads data.profilesBasePath through the host, normalised", () => {
        carrier.GeoLeaf = {
            Config: {
                get: (key: string) =>
                    key === "data.profilesBasePath" ? "https://cdn.test/g/" : undefined,
            },
        } as unknown as GeoLeafHost;
        expect(plugins.readProfilesBasePath()).toBe("https://cdn.test/g");
    });

    it('falls back on "profiles" without a host', () => {
        expect(plugins.readProfilesBasePath()).toBe("profiles");
    });
});
