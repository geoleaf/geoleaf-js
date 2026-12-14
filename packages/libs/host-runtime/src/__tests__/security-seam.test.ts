// @vitest-environment happy-dom
/**
 * The plugins' parses go through the core's `GeoLeaf.Security` (under its Trusted Types policy)
 * when the core offers it, and fall back to what they did before otherwise.
 */

import { afterEach, describe, expect, it, vi } from "vitest";
import { parseXmlDocument, stripMarkup } from "../security-seam.js";

const g = globalThis as { GeoLeaf?: unknown };

afterEach(() => {
    delete g.GeoLeaf;
    vi.restoreAllMocks();
});

describe("parseXmlDocument", () => {
    it("🔴 passe par GeoLeaf.Security.parseXml quand le core l'offre", () => {
        const doc = new DOMParser().parseFromString("<a/>", "application/xml");
        const parseXml = vi.fn(() => doc);
        const raw = vi.spyOn(DOMParser.prototype, "parseFromString");
        g.GeoLeaf = { Security: { parseXml } };
        expect(parseXmlDocument("<gpx/>", "text/xml")).toBe(doc);
        expect(parseXml).toHaveBeenCalledWith("<gpx/>", "text/xml");
        expect(raw).not.toHaveBeenCalled();
    });

    it("sans le core, ou avec un core plus ancien : DOMParser, comme avant", () => {
        expect(parseXmlDocument("<gpx><trk/></gpx>").documentElement.localName).toBe("gpx");
        g.GeoLeaf = { Security: {} };
        expect(parseXmlDocument("<kml/>", "text/xml").documentElement.localName).toBe("kml");
    });
});

describe("stripMarkup", () => {
    it("🔴 passe par GeoLeaf.Security.stripHtml quand le core l'offre", () => {
        const stripHtml = vi.fn(() => "© Fond");
        g.GeoLeaf = { Security: { stripHtml } };
        expect(stripMarkup("&copy; <b>Fond</b>")).toBe("© Fond");
        expect(stripHtml).toHaveBeenCalledWith("&copy; <b>Fond</b>");
    });

    it("sans le core : la même analyse, entités décodées, scripts et styles retirés", () => {
        expect(stripMarkup("&copy; a<script>x</script><style>y</style><b>b</b>")).toBe("© ab");
        expect(stripMarkup(undefined as never)).toBe("");
    });

    it("sans DOM : retire les balises et le corps des scripts et styles", () => {
        const saved = globalThis.DOMParser;
        // @ts-expect-error -- simulate a runtime without a DOM
        delete globalThis.DOMParser;
        try {
            expect(stripMarkup("a<script>x</script><style>y</style><b>b</b>")).toBe("ab");
        } finally {
            globalThis.DOMParser = saved;
        }
    });
});
