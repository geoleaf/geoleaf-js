/**
 * Tests for modal-compose.ts — the preview modal's geometry layer (PLUGINS S6).
 *
 * Covers: buildComposeArgs (zones, compose options, bbox, page dimensions) and
 * mapViewport (off-screen sizing + camera), including the superset invariant that
 * keeps the printed scale exact.
 */

import { beforeEach, afterEach, describe, expect, it } from "vitest";
import { installMockGeoLeaf, uninstallMockGeoLeaf } from "./setup.js";
import { buildComposeArgs } from "../modal-compose.js";
import { mapViewport } from "../page-format.js";

type ComposeInputs = Parameters<typeof buildComposeArgs>[0];

const CENTER = { lng: 2.35, lat: 48.875 };

/** A legend that asks for `heightMm`, whatever the page. */
const legendOf = (heightMm: number) => ({ plan: () => ({ heightMm, draw: () => {} }) });

function makeInputs(overrides: Partial<ComposeInputs> = {}): ComposeInputs {
    return {
        format: "A4",
        orientation: "portrait",
        lockedScale: 25_000,
        center: CENTER,
        dpi: 300,
        // The A4 portrait map zone, 190 mm wide, drawn at 300 dpi.
        capture: { width: Math.round((190 / 25.4) * 300) },
        title: "",
        description: "",
        legend: null,
        includeScale: false,
        includeNorthArrow: false,
        includeAnnotations: false,
        ...overrides,
    };
}

describe("buildComposeArgs", () => {
    beforeEach(() => installMockGeoLeaf());
    afterEach(() => uninstallMockGeoLeaf());

    it("returns null for an unregistered format", () => {
        expect(buildComposeArgs(makeInputs({ format: "NOPE" }))).toBeNull();
    });

    it("resolves page dimensions, swapping them in landscape", () => {
        const portrait = buildComposeArgs(makeInputs())!;
        const landscape = buildComposeArgs(makeInputs({ orientation: "landscape" }))!;

        expect(portrait.widthMm).toBe(210);
        expect(portrait.heightMm).toBe(297);
        expect(landscape.widthMm).toBe(297);
        expect(landscape.heightMm).toBe(210);
    });

    it("opens the title band only for a non-blank title", () => {
        expect(buildComposeArgs(makeInputs({ title: "" }))!.zones.title.height).toBe(0);
        expect(buildComposeArgs(makeInputs({ title: "   " }))!.zones.title.height).toBe(0);
        expect(
            buildComposeArgs(makeInputs({ title: "Carte" }))!.zones.title.height
        ).toBeGreaterThan(0);
    });

    it("opens the footer band only for a non-blank description", () => {
        expect(buildComposeArgs(makeInputs({ description: "" }))!.zones.footer.height).toBe(0);
        expect(
            buildComposeArgs(makeInputs({ description: "Levé de terrain" }))!.zones.footer.height
        ).toBeGreaterThan(0);
    });

    it("opens the footer band for a credited basemap, even without a description", () => {
        (globalThis as any).GeoLeaf.Baselayers = {
            getActiveLayer: () => ({ attribution: "© Example Tiles" }),
        };
        expect(
            buildComposeArgs(makeInputs({ description: "" }))!.zones.footer.height
        ).toBeGreaterThan(0);
    });

    it("opens the legend band at the height the legend asks for", () => {
        const band = (legend: ComposeInputs["legend"]) =>
            buildComposeArgs(makeInputs({ legend }))!.zones.legend.height;
        expect([band(null), band(legendOf(0)), band(legendOf(57))]).toEqual([0, 0, 57]);
    });

    // The map gives height up to the legend: it is cut, and never drawn at another scale.
    it("covers less ground under a taller legend, and the same ground to the millimetre", () => {
        const perMm = (heightMm: number) => {
            const { bbox, zones } = buildComposeArgs(makeInputs({ legend: legendOf(heightMm) }))!;
            return {
                x: (bbox.maxLng - bbox.minLng) / zones.map.width,
                y: (bbox.maxLat - bbox.minLat) / zones.map.height,
            };
        };
        expect(perMm(80).x).toBeCloseTo(perMm(20).x, 10);
        expect(perMm(80).y).toBeCloseTo(perMm(20).y, 7);
    });

    it("does NOT shrink the map zone for the scale bar or north arrow", () => {
        // Both are painted ON the map zone, not in a band of their own.
        const plain = buildComposeArgs(makeInputs())!;
        const overlaid = buildComposeArgs(
            makeInputs({ includeScale: true, includeNorthArrow: true })
        )!;
        expect(overlaid.zones.map).toEqual(plain.zones.map);
    });

    it("forwards the overlay flags to the composition options", () => {
        const args = buildComposeArgs(
            makeInputs({
                title: "Carte",
                description: "Note",
                includeScale: true,
                includeNorthArrow: true,
                legend: legendOf(30),
                includeAnnotations: true,
            })
        )!;

        expect(args.composeOpts).toMatchObject({
            title: "Carte",
            description: "Note",
            scaleDenominator: 25_000,
            dpi: 300,
            includeScale: true,
            includeNorthArrow: true,
            legend: { heightMm: 30 },
            includeAnnotations: true,
            pageSizeMm: { widthMm: 210, heightMm: 297 },
        });
        expect(args.composeOpts.bbox).toBe(args.bbox);
    });

    it("keeps the bbox consistent with the map zone the bands leave", () => {
        // The H1 invariant: ground covered must follow the zone, not the whole page.
        const plain = buildComposeArgs(makeInputs())!;
        const banded = buildComposeArgs(makeInputs({ title: "Carte", legend: legendOf(24) }))!;

        const hPlain = plain.bbox.maxLat - plain.bbox.minLat;
        const hBanded = banded.bbox.maxLat - banded.bbox.minLat;

        expect(banded.zones.map.height).toBeLessThan(plain.zones.map.height);
        expect(hBanded).toBeLessThan(hPlain);
        expect(hBanded / hPlain).toBeCloseTo(banded.zones.map.height / plain.zones.map.height, 3);
    });

    it("derives pixel targets from the zones at the requested DPI", () => {
        const args = buildComposeArgs(makeInputs({ dpi: 300 }))!;
        expect(args.targetPx.map.widthPx).toBe(Math.round((args.zones.map.width / 25.4) * 300));
        expect(args.targetPx.map.heightPx).toBe(Math.round((args.zones.map.height / 25.4) * 300));
    });
});

describe("mapViewport", () => {
    beforeEach(() => installMockGeoLeaf());
    afterEach(() => uninstallMockGeoLeaf());

    it("returns null for an unregistered format", () => {
        expect(mapViewport("NOPE", "portrait", 25_000, CENTER, 300)).toBeNull();
    });

    it("centres the camera on the emprise and keeps the resolution asked for", () => {
        const view = mapViewport("A4", "portrait", 25_000, CENTER, 300)!;
        expect(view.center).toEqual([CENTER.lng, CENTER.lat]);
        expect(view.dpi).toBe(300);
    });

    it("sizes larger for A3 than A4 at the same scale", () => {
        const a4 = mapViewport("A4", "portrait", 25_000, CENTER, 300)!;
        const a3 = mapViewport("A3", "portrait", 25_000, CENTER, 300)!;
        expect(a3.heightMm).toBeGreaterThan(a4.heightMm);
    });

    // ------------------------------------------------------------------
    // The invariant that makes the crop in layout-composer sound.
    // ------------------------------------------------------------------

    it("is a superset of every composed map zone, so a band never forces a re-render", () => {
        const view = mapViewport("A4", "portrait", 25_000, CENTER, 300)!;

        const banded: Array<Partial<ComposeInputs>> = [
            {},
            { title: "Carte" },
            { description: "Note" },
            { legend: legendOf(24) },
            { title: "Carte", description: "Note", legend: legendOf(24) },
        ];

        for (const overrides of banded) {
            const args = buildComposeArgs(makeInputs(overrides))!;
            expect(view.widthMm).toBeGreaterThanOrEqual(args.zones.map.width);
            expect(view.heightMm).toBeGreaterThanOrEqual(args.zones.map.height);
        }
    });
});

describe("the composition stays under the phone's canvas ceiling", () => {
    // The map zone alone was bounded: an A3 plate composed on a Pixel 7 came out at 17.4 Mpx,
    // past the 16 Mpx a mobile canvas accepts.
    it("bounds the WHOLE page's pixels by `maxCanvasPx`", () => {
        // 400 DPI: an A3 page well past the ceiling, margins and all — the case is not vacuous.
        const args = buildComposeArgs(
            makeInputs({ format: "A3", dpi: 400, maxCanvasPx: 16_000_000 })
        )!;
        // The page is shared by its four zones: their pixels together are the composed canvas.
        const total = Object.values(args.targetPx).reduce(
            (sum, z) => sum + z.widthPx * z.heightPx,
            0
        );
        expect(total).toBeLessThanOrEqual(16_000_000);
    });

    // The off-screen map kept the resolution asked for while the page lowered its own.
    it("lowers the resolution of the off-screen map as much as the page's", () => {
        const capped = { format: "A3", dpi: 400, maxCanvasPx: 16_000_000 };
        const view = mapViewport("A3", "portrait", 25_000, CENTER, 400, 16_000_000)!;
        expect(view.dpi).toBeLessThan(400);
        expect(view.dpi).toBe(buildComposeArgs(makeInputs(capped))!.composeOpts.dpi);
    });

    it("reads the resolution the map was drawn at from the capture, not from the wish", () => {
        const lowered = { width: Math.round((190 / 25.4) * 150) };
        const args = buildComposeArgs(makeInputs({ capture: lowered }))!;
        expect(args.composeOpts.dpi).toBe(300);
        expect(args.composeOpts.mapDpi).toBeCloseTo(150, 0);
    });

    it("leaves the DPI alone without a ceiling", () => {
        const free = buildComposeArgs(makeInputs({ format: "A3", dpi: 300 }))!;
        const capped = buildComposeArgs(
            makeInputs({ format: "A3", dpi: 300, maxCanvasPx: 16_000_000 })
        )!;
        expect(capped.targetPx.map.widthPx).toBeLessThan(free.targetPx.map.widthPx);
    });
});
