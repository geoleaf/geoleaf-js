/**
 * The printed sheet owes the credits the screen shows — the data layers', not the basemap's alone.
 *
 * The footer read the active basemap's declaration only: a map of open data printed with
 * « © IGN » and none of the sources drawn on it.
 */
import { afterEach, describe, expect, it, vi } from "vitest";

const host = vi.hoisted(() => ({ map: null as unknown, geoleaf: null as unknown }));

vi.mock("@geoleaf/host-runtime", async (importActual) => ({
    ...(await importActual<typeof import("@geoleaf/host-runtime")>()),
    getGeoLeaf: () => ({ ...(host.geoleaf as object), Core: { getMap: () => host.map } }),
    stripMarkup: (html: string) => html.replace(/<[^>]+>/g, ""),
}));

import { readMapCredit } from "../basemap-credit.js";

/** A map container carrying a credit control whose line reads `line`. */
function mapShowing(line: string | null): { getContainer(): HTMLElement } {
    const container = document.createElement("div");
    if (line !== null) {
        const inner = document.createElement("div");
        inner.className = "maplibregl-ctrl-attrib-inner";
        inner.textContent = line;
        container.appendChild(inner);
    }
    return { getContainer: () => container };
}

const BASEMAP = { Baselayers: { getActiveLayer: () => ({ attribution: "© <b>Tiles</b>" }) } };

afterEach(() => {
    host.map = null;
    host.geoleaf = null;
});

describe("readMapCredit", () => {
    it("returns the line the screen shows, data layers included", () => {
        host.map = mapShowing("© Tiles |  Natural Earth\n | Eurostat, CC BY 4.0");
        host.geoleaf = BASEMAP;
        expect(readMapCredit()).toBe("© Tiles | Natural Earth | Eurostat, CC BY 4.0");
    });

    it("falls back on the basemap's declaration when the map shows no credit line", () => {
        host.map = mapShowing(null);
        host.geoleaf = BASEMAP;
        expect(readMapCredit()).toBe("© Tiles");
    });

    it("falls back on it when the line is empty, and when there is no map", () => {
        host.geoleaf = BASEMAP;
        host.map = mapShowing("  ");
        expect(readMapCredit()).toBe("© Tiles");
        host.map = null;
        expect(readMapCredit()).toBe("© Tiles");
    });
});
