/*
 * Typed coordinates — `latitude, longitude` in, a named `{ lng, lat }` out.
 * The routing plugin's waypoint field bundles this module: its own cases still run there,
 * through its wrapper; these are the parser's own.
 */
import { describe, it, expect } from "vitest";
import { parseCoordinates } from "../../../src/capabilities/map-access/coordinate-parser.js";

describe("parseCoordinates — the typed order is `latitude, longitude`", () => {
    it("🛑 names the result, so no caller reads a pair the wrong way round", () => {
        expect(parseCoordinates("-21.0964, 55.4781")).toEqual({
            ok: true,
            lngLat: { lng: 55.4781, lat: -21.0964 },
        });
    });

    it("accepts a space and a semicolon as separators", () => {
        for (const s of ["-21.0964 55.4781", "-21.0964;55.4781", "  -21.0964 ;  55.4781  "]) {
            expect(parseCoordinates(s)).toMatchObject({ ok: true, lngLat: { lat: -21.0964 } });
        }
    });

    it("🛑 accepts the decimal comma when the separator is a space", () => {
        expect(parseCoordinates("-21,0964 55,4781")).toMatchObject({
            ok: true,
            lngLat: { lng: 55.4781, lat: -21.0964 },
        });
        expect(parseCoordinates("-21,0964, 55,4781")).toMatchObject({
            ok: true,
            lngLat: { lng: 55.4781, lat: -21.0964 },
        });
    });

    it("🛑 refuses the truly ambiguous form — four pieces, no space", () => {
        expect(parseCoordinates("-21,0964,55,4781").ok).toBe(false);
    });

    it("tells 'not coordinates' from 'out of range'", () => {
        expect(parseCoordinates("")).toEqual({ ok: false, reason: "not-coordinates" });
        expect(parseCoordinates("rue de la Paix")).toEqual({
            ok: false,
            reason: "not-coordinates",
        });
        expect(parseCoordinates("200, 500")).toEqual({ ok: false, reason: "out-of-range" });
    });

    it("bounds are inclusive: 90 and 180 pass, 91 and 181 do not", () => {
        expect(parseCoordinates("90, 180").ok).toBe(true);
        expect(parseCoordinates("91, 0").ok).toBe(false);
        expect(parseCoordinates("0, 181").ok).toBe(false);
    });

    it("a non-string input is not coordinates, not a crash", () => {
        expect(parseCoordinates(undefined as unknown as string)).toEqual({
            ok: false,
            reason: "not-coordinates",
        });
    });
});
