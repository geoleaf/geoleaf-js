/**
 * The sky is declared twice, with one vocabulary: `map.sky` in the profile, the default of every
 * basemap, and `basemaps.<id>.sky`, which replaces it on one basemap — or turns it off, `false`.
 *
 * Both blocks are CLOSED: seven flat keys, three `#rrggbb` colors and four blends in 0..1, the
 * values the engine takes. A zoom expression is not accepted, and `false` means something only
 * on a basemap: the map has no sky of the style to turn off.
 */

import { describe, it, expect } from "vitest";
import Ajv from "ajv";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../../..");
const read = (name: string) =>
    JSON.parse(readFileSync(resolve(ROOT, `profiles/schemas/${name}.schema.json`), "utf8"));
const ajv = () => new Ajv({ allErrors: true, allowUnionTypes: true, strict: true });
const validateBasemaps = ajv().compile(read("basemaps"));
const validateProfile = new Ajv({ allErrors: true, allowUnionTypes: true }).compile(
    read("profile")
);

const EXTENT = { center: [45, 5], zoom: 6 };
const FULL = {
    skyColor: "#1b2a4a",
    horizonColor: "#f2a65a",
    fogColor: "#c9b8a8",
    fogGroundBlend: 0.3,
    horizonFogBlend: 0.6,
    skyHorizonBlend: 0.4,
    atmosphereBlend: 0.9,
};
const profile = (sky: unknown) => ({ id: "p", map: { ...EXTENT, sky } });
const basemaps = (sky: unknown) => ({
    basemaps: { fond: { id: "fond", url: "https://t.example.com/{z}/{x}/{y}.png", sky } },
});

/** What makes a sky block wrong, whichever of the two holds it. */
const REFUSED: Array<[string, unknown]> = [
    ["un mélange au-delà de 1", { fogGroundBlend: 1.2 }],
    ["un mélange négatif", { atmosphereBlend: -0.1 }],
    ["une couleur qui n'est pas #rrggbb", { skyColor: "rgba(0,0,0,0.5)" }],
    ["une expression de zoom", { atmosphereBlend: ["interpolate", ["linear"], ["zoom"], 5, 1] }],
    ["une clé du moteur, en kebab", { "sky-color": "#000000" }],
    ["une clé inconnue", { sunColor: "#ffffff" }],
];

describe("ciel — `map.sky` du profil", () => {
    it("accepte les sept clés", () => {
        expect(validateProfile(profile(FULL))).toBe(true);
    });

    it("accepte un ciel partiel et un `_comment`", () => {
        expect(validateProfile(profile({ skyColor: "#88ccff", _comment: "midi" }))).toBe(true);
    });

    it.each(REFUSED)("refuse %s", (_label, sky) => {
        expect(validateProfile(profile(sky))).toBe(false);
    });

    it("refuse `false` : la carte n'a pas de ciel de style à éteindre", () => {
        expect(validateProfile(profile(false))).toBe(false);
    });
});

describe("ciel — `basemaps.<id>.sky`", () => {
    it("accepte les sept clés", () => {
        expect(validateBasemaps(basemaps(FULL))).toBe(true);
    });

    it("accepte `false`, qui éteint le ciel sur ce fond", () => {
        expect(validateBasemaps(basemaps(false))).toBe(true);
    });

    it("refuse `true`", () => {
        expect(validateBasemaps(basemaps(true))).toBe(false);
    });

    it.each(REFUSED)("refuse %s", (_label, sky) => {
        expect(validateBasemaps(basemaps(sky))).toBe(false);
    });
});
