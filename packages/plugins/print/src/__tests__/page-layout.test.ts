/*!
 * @geoleaf-plugins/print — The bands of a page, sized to its legend
 *
 * Apart from `layout-composer.test.ts`: the slots registered there stay for the rest of its file.
 */
import { beforeEach, describe, it, expect, vi } from "vitest";
import { installMockGeoLeaf } from "./setup.js";

vi.mock("../overlays/legend-inline.js", () => {
    throw new Error("no network");
});

import { layOutPage, preloadOverlays, prepareLegend, registerSlot } from "../layout-composer.js";

describe("layOutPage", () => {
    const FLAGS = {
        includeTitle: true,
        includeLegend: true,
        includeScale: false,
        includeNorthArrow: false,
        includeFooter: true,
    };
    const legendOf = (heightMm: number) => ({ plan: vi.fn(() => ({ heightMm, draw: vi.fn() })) });

    beforeEach(() => installMockGeoLeaf());

    it("gives the legend the height it asks for, and takes it from the map", () => {
        const { zones } = layOutPage("A4", "portrait", FLAGS, legendOf(61));
        expect(zones.legend.height).toBe(61);
        // 277 mm between the margins, less the title, the legend and the footer.
        expect(zones.map.height).toBe(277 - 14 - 61 - 10);
        // The bands touch, and never overlap.
        expect(zones.legend.y).toBe(zones.map.y + zones.map.height);
        expect(zones.footer.y).toBe(zones.legend.y + zones.legend.height);
    });

    it("tells the legend the width and the height it shares with the map", () => {
        const legend = legendOf(30);
        layOutPage("A3", "landscape", FLAGS, legend);
        expect(legend.plan).toHaveBeenCalledWith(400, 277 - 14 - 10);
    });

    it.each([
        ["no layer has anything to say", FLAGS, legendOf(0)],
        ["the page asks for none", { ...FLAGS, includeLegend: false }, legendOf(40)],
    ])("leaves the map the whole page when %s", (_why, flags, legend) => {
        const page = layOutPage("A4", "portrait", flags, legend);
        expect(page.zones.legend.height).toBe(0);
        expect(page.zones.map.height).toBe(277 - 14 - 10);
        expect(page.legend).toBeNull();
    });

    it("keeps a band for a slot drawn in it, whatever the legend asks for", () => {
        registerSlot({ id: "cartouche", placement: "legend", render: vi.fn() });
        const height = (mm: number) =>
            layOutPage("A4", "portrait", FLAGS, legendOf(mm)).zones.legend.height;
        expect([height(0), height(40)]).toEqual([24, 40]);
    });
});

describe("the code of the legend, when it does not come", () => {
    it("leaves no unhandled failure when it is only brought ahead", async () => {
        const unhandled = vi.fn();
        process.on("unhandledRejection", unhandled);
        preloadOverlays();
        await new Promise((r) => setTimeout(r, 20));
        process.off("unhandledRejection", unhandled);
        expect(unhandled).not.toHaveBeenCalled();
    });

    it("is a failure for the page that needs it", async () => {
        await expect(prepareLegend()).rejects.toThrow();
    });
});
