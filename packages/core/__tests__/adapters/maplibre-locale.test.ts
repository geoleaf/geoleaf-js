/**
 * MapLibre's `locale` option: the engine's labels from the core dictionaries, the map named
 * after the profile, and no raw key handed to the engine.
 */
import { describe, it, expect, afterEach } from "vitest";
import {
    buildMaplibreLocale,
    MAPLIBRE_LOCALE_KEYS,
} from "../../src/adapters/maplibre/maplibre-locale.js";
import langFr from "../../src/lang/lang-fr.js";
import langEn from "../../src/lang/lang-en.js";

const g = globalThis as Record<string, unknown>;

afterEach(() => {
    delete g["GeoLeaf"];
});

describe("buildMaplibreLocale", () => {
    it("🛑 every engine key it lists is defined in the dictionaries — none is left English", () => {
        for (const dict of [langFr, langEn] as Record<string, string>[]) {
            const missing = MAPLIBRE_LOCALE_KEYS.filter((k) => !dict[`maplibre.${k}`]);
            expect(missing).toEqual([]);
        }
    });

    it("hands the engine its own keys, never a `maplibre.` key", () => {
        const locale = buildMaplibreLocale();
        expect(Object.keys(locale).sort()).toEqual([...MAPLIBRE_LOCALE_KEYS].sort());
        expect(Object.values(locale).some((v) => v.startsWith("maplibre."))).toBe(false);
    });

    it("🛑 names the map after the profile's display title", () => {
        g["GeoLeaf"] = {
            Config: {
                getActiveProfile: () => ({ label: "Profil tourisme", displayLabel: "Tourisme" }),
            },
        };
        expect(buildMaplibreLocale()["Map.Title"]).toMatch(/Tourisme$/);
        expect(buildMaplibreLocale()["Map.Title"]).not.toBe("Tourisme");
    });

    it("without a profile title, the map is named plainly", () => {
        g["GeoLeaf"] = { Config: { getActiveProfile: () => ({ label: "  " }) } };
        expect(buildMaplibreLocale()["Map.Title"]).toBe(langFr["maplibre.Map.Title"]);
    });
});
