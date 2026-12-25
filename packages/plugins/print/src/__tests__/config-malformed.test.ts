/**
 * `modules.print` is a profile's block: each key is read in its own type.
 *
 * The block used to be spread over the defaults, so a key written `null` or in another type
 * replaced its default and failed where it was used — a page laid out on `margins: null`, a
 * format list made of the letters of a text.
 */
import { afterEach, describe, expect, it } from "vitest";

import { getPrintConfig } from "../config.js";

type Host = { GeoLeaf?: unknown };

function declare(print: unknown): void {
    (globalThis as Host).GeoLeaf = {
        Config: {
            get: (path: string, fallback: unknown) => (path === "modules.print" ? print : fallback),
        },
    };
}

afterEach(() => {
    delete (globalThis as Host).GeoLeaf;
});

describe("getPrintConfig — a block that is not what the schema describes", () => {
    it.each([null, "a text", 42, ["a", "list"]])("reads %j as no block at all", (block) => {
        declare(block);
        const config = getPrintConfig();
        expect(config.margins).toEqual({ top: 10, right: 10, bottom: 10, left: 10 });
        expect(config.availableFormats).toEqual(["A4", "A3"]);
    });

    it("keeps the default of every key written in another type", () => {
        declare({
            enabled: "yes",
            margins: null,
            availableFormats: "A4",
            availableDpi: [300, "600", Number.NaN],
            dpi: "300",
            jpgQuality: -1,
            exportFormats: [],
            serverEndpoint: 12,
            serverHeaders: { Authorization: "Bearer x", "X-Count": 3 },
            title: null,
        });
        const config = getPrintConfig();
        expect(config.enabled).toBe(true);
        expect(config.margins).toEqual({ top: 10, right: 10, bottom: 10, left: 10 });
        expect(config.availableFormats).toEqual(["A4", "A3"]);
        expect(config.availableDpi).toEqual([300]);
        expect(config.dpi).toBe(300);
        expect(config.jpgQuality).toBe(0.92);
        expect(config.exportFormats).toEqual(["pdf", "jpg"]);
        expect(config.serverEndpoint).toBeUndefined();
        expect(config.serverHeaders).toEqual({ Authorization: "Bearer x" });
        expect(config.title).toBe("");
    });

    it("reads each side of the margins on its own", () => {
        declare({ margins: { top: 0, right: "wide", bottom: 25 } });
        expect(getPrintConfig().margins).toEqual({ top: 0, right: 10, bottom: 25, left: 10 });
    });

    it("still takes a well-formed block as declared", () => {
        declare({ dpi: 150, availableFormats: ["A5"], includeLegend: true, title: "Carte" });
        const config = getPrintConfig();
        expect(config).toMatchObject({
            dpi: 150,
            availableFormats: ["A5"],
            includeLegend: true,
            title: "Carte",
        });
    });
});
