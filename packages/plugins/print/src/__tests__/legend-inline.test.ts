/*!
 * @geoleaf-plugins/print — Printed legend: laid out for a page
 *
 * Text is measured by the canvas mock at half its size per character, so that what wraps on paper
 * wraps here.
 */
import { afterEach, describe, it, expect, vi } from "vitest";
import { prepareLegend, type LegendPlan } from "../overlays/legend-inline.js";

const host = globalThis as { GeoLeaf?: unknown };
const DPI = 300;
const px = (mm: number): number => (mm / 25.4) * DPI;

/** Installs `layers` layers of `entries` entries each. */
function install(layers: number, entries: number, label = "Classe"): void {
    const all = Array.from({ length: layers }, (_, l) => {
        const items = Array.from({ length: entries }, (_e, e) => ({
            symbol: { type: "circle", radius: 6 },
            label: `${label} ${l + 1}.${e + 1}`,
        }));
        const info = {
            label: `Couche ${l + 1}`,
            visible: true,
            legendData: { sections: [{ items }] },
        };
        return [`l${l}`, info] as const;
    });
    host.GeoLeaf = {
        Legend: { getAllLayers: () => new Map(all) },
        I18n: { getLabel: () => "Manquent : {count}" },
    };
}

/** What a plan draws in a band of its own height — or of `bandMm`. */
function draw(plan: LegendPlan, widthMm: number, bandMm = plan.heightMm) {
    const ctx = document.createElement("canvas").getContext("2d") as CanvasRenderingContext2D;
    const zone = { x: px(10), y: px(200), widthPx: px(widthMm), heightPx: px(bandMm) };
    plan.draw(ctx, zone, DPI);
    const texts = vi.mocked(ctx.fillText).mock.calls.map(([text, x, y]) => ({ text, x, y }));
    return { ctx, zone, texts, said: texts.map((t) => t.text) };
}

afterEach(() => {
    delete host.GeoLeaf;
});

describe("prepareLegend", () => {
    it("asks for no height when there is nothing to say", async () => {
        const plan = (await prepareLegend()).plan(190, 250);
        expect(plan.heightMm).toBe(0);
        expect(draw(plan, 190).texts).toEqual([]);
    });

    it("asks for what it needs: little for one layer", async () => {
        install(1, 3);
        const plan = (await prepareLegend()).plan(190, 250);
        expect(plan.heightMm).toBeGreaterThan(8);
        expect(plan.heightMm).toBeLessThan(24);
    });

    // The band was 24 mm whatever the legend, and the fourth row was drawn over the credits.
    it.each([
        ["A4 portrait", 190, 253, 6, 6],
        ["A4 landscape", 277, 166, 8, 5],
        ["A3 landscape", 400, 253, 16, 6],
        ["one layer of many classes", 190, 253, 1, 40],
    ])("🛑 draws every entry inside its band — %s", async (_name, width, page, layers, entries) => {
        install(layers, entries);
        const plan = (await prepareLegend()).plan(width, page);
        const { texts, said, zone } = draw(plan, width);
        for (let l = 1; l <= layers; l++) {
            expect(said).toContain(`Couche ${l}`);
            for (let e = 1; e <= entries; e++) expect(said).toContain(`Classe ${l}.${e}`);
        }
        expect(plan.heightMm).toBeLessThanOrEqual(page / 2);
        for (const { x, y } of texts) {
            expect(y).toBeGreaterThan(zone.y);
            expect(y).toBeLessThan(zone.y + zone.heightPx);
            expect(x).toBeGreaterThanOrEqual(zone.x);
            expect(x).toBeLessThan(zone.x + zone.widthPx);
        }
    });

    it("takes a third of the page, then smaller text, then half the page, in that order", async () => {
        const steps: number[] = [];
        for (let layers = 1; layers <= 40; layers++) {
            install(layers, 2, "Densité de population de la commune en");
            const plan = (await prepareLegend()).plan(190, 250);
            const { ctx, said } = draw(plan, 190);
            // Past the last step: the page says what it lacks (next test).
            if (said.some((t) => t.startsWith("Manquent"))) break;
            expect(plan.heightMm).toBeLessThanOrEqual(125);
            const text = (parseFloat(ctx.font.split(" ")[1] ?? "") / DPI) * 25.4;
            steps.push((plan.heightMm > 250 / 3 ? 2 : 0) + (text < 2 ? 1 : 0));
        }
        // 0: a third, full size · 1: a third, smaller · 2: half, full size · 3: half, smaller.
        expect([...new Set(steps)]).toEqual([0, 1, 2, 3]);
    });

    it("🛑 counts on the page what half of it does not hold", async () => {
        install(30, 10);
        const plan = (await prepareLegend()).plan(190, 250);
        expect(plan.heightMm).toBeLessThanOrEqual(125);
        const { said, texts, zone } = draw(plan, 190);
        const shown = said.filter((t) => t.startsWith("Classe")).length;
        const note = texts.find((t) => t.text.startsWith("Manquent"));
        expect(shown).toBeLessThan(300);
        expect(note?.text).toBe(`Manquent : ${300 - shown}`);
        expect(note?.y).toBeLessThan(zone.y + zone.heightPx);
        // Under everything else, over nothing.
        expect(Math.max(...texts.map((t) => t.y))).toBe(note?.y);
    });

    it("fits the band a third-party format chose, and counts what it leaves out", async () => {
        install(6, 6);
        const plan = (await prepareLegend()).plan(190, 250);
        const { said, texts, zone } = draw(plan, 190, 24);
        const shown = said.filter((t) => t.startsWith("Classe")).length;
        expect(said).toContain(`Manquent : ${36 - shown}`);
        for (const { y } of texts) expect(y).toBeLessThan(zone.y + zone.heightPx);
    });

    it("wraps a long label instead of squeezing it", async () => {
        install(1, 1, "Zone naturelle d'intérêt écologique, faunistique et floristique de type");
        const plan = (await prepareLegend()).plan(190, 250);
        const { said } = draw(plan, 190);
        expect(said.length).toBeGreaterThan(2);
        expect(said.slice(1).join(" ")).toContain("floristique de type 1.1");
    });

    it("has the same layout on the preview and on the sheet, whatever their resolution", async () => {
        install(5, 4);
        const plan = (await prepareLegend()).plan(190, 250);
        const at = (dpi: number) => {
            const ctx = document.createElement("canvas").getContext("2d")!;
            const zone = { x: 0, y: 0, widthPx: (190 / 25.4) * dpi, heightPx: 9999 };
            plan.draw(ctx, zone, dpi);
            return vi
                .mocked(ctx.fillText)
                .mock.calls.map(([t, x, y]) => [
                    t,
                    ((x / dpi) * 25.4).toFixed(3),
                    ((y / dpi) * 25.4).toFixed(3),
                ]);
        };
        expect(at(96)).toEqual(at(300));
    });

    it("sets the texts of a picture above it", async () => {
        const circles = [{ radius: 10, label: "50" }];
        const items = [
            { symbol: { type: "proportional", circles }, label: "50", description: "Habitants" },
        ];
        const info = { label: "Population", visible: true, legendData: { sections: [{ items }] } };
        host.GeoLeaf = { Legend: { getAllLayers: () => new Map([["p", info]]) } };
        const plan = (await prepareLegend()).plan(190, 250);
        expect(draw(plan, 190).said).toEqual(["Population", "Habitants", "50"]);
    });
});
