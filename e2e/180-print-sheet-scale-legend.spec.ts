/**
 * e2e/180 — the printed sheet, measured on its own pixels: its scale, its symbols, its legend.
 *
 * What a unit test cannot say: the canvas MapLibre really gives, the letters a browser really
 * draws. The sheet is exported, decoded, and measured like a sheet of paper.
 *
 *   - An A3 was drawn under MapLibre's own ceiling of 4 096 px, then stretched into its zone:
 *     17 % less high than wide, under a scale that claimed otherwise.
 *   - Every size a style gives in pixels came out 300/96 times too small, and the images added to
 *     the map at run time did not come out at all.
 *   - The legend had 24 mm whatever it held: the fourth row went over the credits. It named no
 *     layer.
 */
import type { Page } from "@playwright/test";
import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { startTool } from "./helpers/shell.js";
import { bootWithoutServiceWorker } from "./helpers/connector.js";
import { serveBasemapTilesLocally } from "./helpers/basemap.js";
import type { CoreMapApi, PluginsApi, Win } from "./helpers/page-api.js";
import { REFERENCE_PROFILE, positionInExtent } from "./helpers/reference-profile.js";

/** What the sheet of an export is asked with. */
interface SheetOptions {
    bbox: { minLng: number; minLat: number; maxLng: number; maxLat: number };
    format: string;
    orientation: string;
    dpi: number;
    includeLegend: boolean;
    includeAnnotations?: boolean;
    title?: string;
}

/** An entry of the legend, as the host lists it. */
interface LegendInfo {
    label?: string;
    visible?: boolean;
    legendData?: unknown;
}

/** What this spec calls on the page. */
interface Api extends CoreMapApi, PluginsApi {
    Print: {
        captureExtent(
            bbox: SheetOptions["bbox"],
            options: { format: string; orientation: string; dpi: number }
        ): Promise<{ scaleDenominator: number } | null>;
        exportImage(options: SheetOptions): Promise<Blob | null>;
    };
    Legend: { getAllLayers(): Map<string, LegendInfo> };
    Layers: { isVisible(id: string): boolean; getFeatureCount(id: string): number };
}

/** A text drawn on a canvas, how wide it is and may be, and where its middle line is. */
interface DrawnText {
    text: string;
    width: number;
    room: number;
    y: number;
    canvasHeight: number;
}

/** The record laid on `window` before the page's own scripts. */
interface TextRecord {
    __glDrawnTexts?: DrawnText[];
}

/** A patch of one colour on the sheet, in pixels. */
interface Patch {
    x: number;
    y: number;
    width: number;
    height: number;
}

test.use({ baseURL: baseURL("core"), serviceWorkers: "block" });

// The basemap is not this spec's subject: its third-party latency must not decide it.
test.beforeEach(async ({ context }) => {
    await serveBasemapTilesLocally(context, REFERENCE_PROFILE);
});

const CENTRE = positionInExtent(0.5, 0.6);
/** Half the printed extent, in degrees of longitude. */
const HALF = 1;
const BBOX = {
    minLng: CENTRE.lng - HALF,
    maxLng: CENTRE.lng + HALF,
    minLat: CENTRE.lat - HALF / 2,
    maxLat: CENTRE.lat + HALF / 2,
};
/** Distance of each mark from the centre, in degrees of longitude. */
const REACH = 0.3;
/** Radius of the marks and side of the icon, in pixels of the style. */
const RADIUS = 8;
const ICON = 24;
const EARTH = 6_378_137;
const radians = (degrees: number): number => (degrees * Math.PI) / 180;

/** Boots the reference profile with the print plugin, and lays the marks on the live map. */
async function bootWithMarks(page: Page): Promise<void> {
    await bootWithoutServiceWorker(page);
    await page.evaluate(
        async ({ centre, reach, radius, icon }) => {
            const w = window as Win<Api>;
            await w.GeoLeaf.plugins.load("print");
            const map = w.GeoLeaf.Core.getMap().getNativeMap();
            map.jumpTo({ center: [centre.lng, centre.lat], zoom: 7 });
            const point = (dx: number, dy: number) => ({
                type: "Feature" as const,
                properties: {},
                geometry: {
                    type: "Point" as const,
                    coordinates: [centre.lng + dx * reach, centre.lat + dy * reach],
                },
            });
            const add = (id: string, features: ReturnType<typeof point>[]) =>
                map.addSource(id, {
                    type: "geojson",
                    data: { type: "FeatureCollection", features },
                });
            add("e2e-marks", [point(-1, 0), point(1, 0), point(0, -1), point(0, 1)]);
            map.addLayer({
                id: "e2e-marks",
                type: "circle",
                source: "e2e-marks",
                // An expression, as a style writes a size that follows a value.
                paint: {
                    "circle-color": "#ff00ff",
                    "circle-radius": ["interpolate", ["linear"], ["zoom"], 0, radius, 22, radius],
                },
            });
            // Handed over at run time, like the markers' icons: `getStyle()` does not say it.
            const data = new Uint8Array(icon * icon * 4);
            for (let i = 0; i < data.length; i += 4) data.set([0, 255, 0, 255], i);
            map.addImage("e2e-icon", { width: icon, height: icon, data });
            add("e2e-icon", [point(0, 0)]);
            map.addLayer({
                id: "e2e-icon",
                type: "symbol",
                source: "e2e-icon",
                layout: { "icon-image": "e2e-icon", "icon-allow-overlap": true },
            });
        },
        { centre: CENTRE, reach: REACH, radius: RADIUS, icon: ICON }
    );
}

/** Records, from the next page on, every text drawn on a canvas. */
async function recordTexts(page: Page): Promise<void> {
    await page.addInitScript(() => {
        const texts: DrawnText[] = [];
        (window as Window & TextRecord).__glDrawnTexts = texts;
        const { fillText } = CanvasRenderingContext2D.prototype;
        CanvasRenderingContext2D.prototype.fillText = function (...args): void {
            const [text, , y, room = Infinity] = args;
            const { width } = this.measureText(text);
            texts.push({ text, width, room, y, canvasHeight: this.canvas.height });
            fillText.apply(this, args);
        };
    });
}

/** The texts of a sheet, in the order they are written. */
function textsOf(page: Page, asked: Partial<SheetOptions>): Promise<DrawnText[]> {
    return page.evaluate(
        async (options) => {
            const w = window as Win<Api> & TextRecord;
            w.__glDrawnTexts?.splice(0);
            await w.GeoLeaf.Print.exportImage(options);
            return w.__glDrawnTexts ?? [];
        },
        {
            bbox: BBOX,
            format: "A4",
            orientation: "landscape",
            dpi: 96,
            includeLegend: false,
            ...asked,
        } satisfies SheetOptions
    );
}

/** Exports a sheet, decodes it, and finds the marks and the icon on it. */
async function printedPatches(
    page: Page,
    sheet: { format: string; orientation: string; dpi: number }
): Promise<{ scale: number; width: number; height: number; marks: Patch[]; icons: Patch[] }> {
    return page.evaluate(
        async ({ options }) => {
            const { Print } = (window as Win<Api>).GeoLeaf;
            const { format, orientation } = options;
            const framed = await Print.captureExtent(options.bbox, {
                format,
                orientation,
                dpi: 72,
            });
            const blob = await Print.exportImage(options);
            if (!blob || !framed) throw new Error("aucune feuille");
            const bitmap = await createImageBitmap(blob);
            const canvas = document.createElement("canvas");
            canvas.width = bitmap.width;
            canvas.height = bitmap.height;
            const ctx = canvas.getContext("2d");
            if (!ctx) throw new Error("aucun contexte");
            ctx.drawImage(bitmap, 0, 0);
            const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);

            /** The patches of the pixels `isWanted` accepts, merged when they touch. */
            const patches = (isWanted: (r: number, g: number, b: number) => boolean) => {
                const found: { x0: number; x1: number; y0: number; y1: number }[] = [];
                for (let y = 0; y < canvas.height; y++) {
                    for (let x = 0; x < canvas.width; x++) {
                        const i = (y * canvas.width + x) * 4;
                        if (!isWanted(data[i] ?? 0, data[i + 1] ?? 0, data[i + 2] ?? 0)) continue;
                        const near = found.find(
                            (p) => x >= p.x0 - 6 && x <= p.x1 + 6 && y >= p.y0 - 6 && y <= p.y1 + 6
                        );
                        if (near) {
                            near.x0 = Math.min(near.x0, x);
                            near.x1 = Math.max(near.x1, x);
                            near.y1 = Math.max(near.y1, y);
                        } else found.push({ x0: x, x1: x, y0: y, y1: y });
                    }
                }
                return found
                    .map((p) => ({
                        x: (p.x0 + p.x1) / 2,
                        y: (p.y0 + p.y1) / 2,
                        width: p.x1 - p.x0 + 1,
                        height: p.y1 - p.y0 + 1,
                    }))
                    .filter((p) => p.width > 3 && p.height > 3);
            };
            return {
                scale: framed.scaleDenominator,
                width: canvas.width,
                height: canvas.height,
                marks: patches((r, g, b) => r > 200 && g < 70 && b > 200),
                icons: patches((r, g, b) => r < 70 && g > 200 && b < 70),
            };
        },
        { options: { ...sheet, bbox: BBOX, includeLegend: false } satisfies SheetOptions }
    );
}

/** Holds a value to an expected one, as a share of it. */
function expectWithin(value: number, expected: number, share: number, what: string): void {
    expect(Math.abs(value / expected - 1), `${what} : ${value} pour ${expected}`).toBeLessThan(
        share
    );
}

const SHEETS = [
    { format: "A3", orientation: "landscape", dpi: 300, widthMm: 420 },
    { format: "A4", orientation: "portrait", dpi: 150, widthMm: 210 },
];

for (const { widthMm, ...sheet } of SHEETS) {
    test(`[print] ${sheet.format} ${sheet.orientation} : l'échelle et les symboles se mesurent justes`, async ({
        page,
    }) => {
        test.setTimeout(240_000);
        await bootWithMarks(page);
        const { scale, width, marks, icons } = await printedPatches(page, sheet);
        const mm = (px: number): number => (px / width) * widthMm;

        expect(marks, "les quatre repères sont sur la feuille").toHaveLength(4);
        const xs = marks.map((m) => m.x);
        const ys = marks.map((m) => m.y);
        const across = mm(Math.max(...xs) - Math.min(...xs));
        const up = mm(Math.max(...ys) - Math.min(...ys));

        // From the ground to the sheet, at the scale it states. Half a percent, both ways.
        const cos = Math.cos(radians(CENTRE.lat));
        const groundAcross = 2 * radians(REACH) * EARTH * cos;
        const groundUp = 2 * radians(REACH) * EARTH;
        expectWithin(across, (groundAcross / scale) * 1000, 0.005, "largeur, en mm");
        expectWithin(up, (groundUp / scale) * 1000, 0.005, "hauteur, en mm");

        // A pixel of a style is 1/96 inch on paper, as on screen.
        const cssPx = 25.4 / 96;
        for (const m of marks) {
            expectWithin(mm(m.width), RADIUS * 2 * cssPx, 0.1, "diamètre d'un repère, en mm");
        }
        expect(icons, "l'icône ajoutée en marche est imprimée").toHaveLength(1);
        expectWithin(mm(icons[0]?.width ?? 0), ICON * cssPx, 0.1, "côté de l'icône, en mm");
    });
}

test("[print] une carte graphique modeste perd de la résolution, jamais les proportions", async ({
    page,
}) => {
    test.setTimeout(180_000);
    // A graphics card that draws 2 048 px at most: half of what an A3 asks for.
    await page.addInitScript(() => {
        const { getParameter } = WebGL2RenderingContext.prototype;
        WebGL2RenderingContext.prototype.getParameter = function (name: number): unknown {
            const value: unknown = getParameter.call(this, name);
            return name === this.MAX_RENDERBUFFER_SIZE ? 2048 : value;
        };
    });
    await bootWithMarks(page);
    const sheet = { format: "A3", orientation: "landscape", dpi: 300 };
    const { width, height, marks } = await printedPatches(page, sheet);
    // The page itself keeps its resolution: its text is sharp.
    expect(width).toBe(Math.round((420 / 25.4) * 300));
    expect(height).toBe(Math.round((297 / 25.4) * 300));
    expect(marks).toHaveLength(4);
    const xs = marks.map((m) => m.x);
    const ys = marks.map((m) => m.y);
    const across = Math.max(...xs) - Math.min(...xs);
    const up = Math.max(...ys) - Math.min(...ys);
    expectWithin(across / up, Math.cos(radians(CENTRE.lat)), 0.005, "largeur sur hauteur");
});

test("[print] la légende nomme ses couches et ne passe jamais sur les crédits", async ({
    page,
}) => {
    test.setTimeout(180_000);
    await recordTexts(page);
    await bootWithMarks(page);
    const drawn = (): Promise<{ named: string[]; texts: DrawnText[] }> =>
        page.evaluate(
            async (options) => {
                const w = window as Win<Api> & TextRecord;
                const { Print, Legend, Layers } = w.GeoLeaf;
                w.__glDrawnTexts?.splice(0);
                await Print.exportImage(options);
                // A layer that holds nothing — a route not asked for yet — has no place there.
                const named = [...Legend.getAllLayers()]
                    .filter(([id]) => Layers.isVisible(id) && Layers.getFeatureCount(id) > 0)
                    .map(([, info]) => info.label ?? "");
                const page = Math.max(...(w.__glDrawnTexts ?? []).map((t) => t.canvasHeight));
                return {
                    named,
                    texts: (w.__glDrawnTexts ?? []).filter((t) => t.canvasHeight === page),
                };
            },
            {
                bbox: BBOX,
                format: "A4",
                orientation: "portrait",
                dpi: 96,
                includeLegend: true,
            } satisfies SheetOptions
        );

    // The profile's own legend.
    const own = await drawn();
    const said = own.texts.map((t) => t.text).join(" ");
    expect(own.named.length, "le profil affiche des couches").toBeGreaterThan(0);
    for (const label of own.named) expect(said).toContain(label.split(" ")[0]);

    // A legend no profile has yet: fourteen layers of four classes.
    await page.evaluate(() => {
        const { Legend, Layers } = (window as Win<Api>).GeoLeaf;
        const items = ["un", "deux", "trois", "quatre"].map((label) => ({
            label: `Classe ${label}`,
            symbol: { type: "circle", radius: 6, fillColor: "#336699" },
        }));
        const layers = Array.from({ length: 14 }, (_, i): [string, LegendInfo] => [
            `e2e-${i}`,
            { label: `Couche ${i + 1}`, visible: true, legendData: { sections: [{ items }] } },
        ]);
        Legend.getAllLayers = () => new Map(layers);
        Layers.isVisible = () => true;
    });
    const { texts } = await drawn();
    const legend = texts.filter((t) => /^(Couche|Classe) /.test(t.text));
    expect(legend).toHaveLength(14 * 5);
    // What comes after the legend on the page is its footer: the credits.
    const credits = texts.slice(texts.lastIndexOf(legend.at(-1) as DrawnText) + 1);
    expect(credits.length, "les crédits sont imprimés").toBeGreaterThan(0);
    const lowest = Math.max(...legend.map((t) => t.y));
    // Two baselines closer than 2 mm would touch.
    expect(Math.min(...credits.map((t) => t.y)) - lowest).toBeGreaterThan((2 / 25.4) * 96);
});

test("[print] un titre très long passe à la ligne, sans une lettre resserrée", async ({ page }) => {
    test.setTimeout(120_000);
    await recordTexts(page);
    await bootWithMarks(page);
    const title = Array.from({ length: 24 }, (_, i) => `commune numéro ${i + 1}`).join(", ");
    const texts = await textsOf(page, { title });
    const lines = texts.filter((t) => t.text.includes("commune"));
    expect(lines.map((t) => t.text).join(" ")).toBe(title);
    expect(lines.length).toBeGreaterThan(1);
    for (const { text, width, room } of lines) expect(width, text).toBeLessThanOrEqual(room);
});

test("[print] une annotation de mesure s'imprime par l'API, sauf demande contraire", async ({
    page,
}) => {
    test.setTimeout(120_000);
    const NOTE = "Départ du sentier";
    await recordTexts(page);
    await bootWithMarks(page);
    const options = await startTool(page, "measure.tool");
    const tool = options.getByRole("button", { name: /^(Étiquette|Label)$/ });
    await tool.click();
    await expect(tool).toHaveAttribute("aria-pressed", "true");
    // The map is centred on the printed extent.
    const canvas = await page.locator("#geoleaf-map canvas.maplibregl-canvas").boundingBox();
    if (!canvas) throw new Error("aucune carte");
    await page.mouse.click(canvas.x + canvas.width / 2, canvas.y + canvas.height / 2);
    const text = page.locator("#geoleaf-map textarea");
    await text.fill(NOTE);
    // The tool put away, the note is written: a click on the map would lay another one.
    await tool.click();
    await expect(text).toHaveCount(0);

    const noted = async (asked: Partial<SheetOptions>): Promise<string> =>
        (await textsOf(page, asked)).map((t) => t.text).join(" ");
    expect(await noted({}), "par défaut").toContain(NOTE);
    expect(await noted({ includeAnnotations: false }), "écartée").not.toContain(NOTE);
});
