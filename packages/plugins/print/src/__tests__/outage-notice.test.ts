/**
 * The sheet says which live layers stopped: the notification of the screen is not on the paper.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { installMockGeoLeaf, uninstallMockGeoLeaf } from "./setup.js";
import { readOutageNotices } from "../outage-notice.js";
import { buildComposeArgs } from "../page-args.js";
import { drawFooter } from "../overlays/page-texts.js";

const LAST = new Date(2027, 0, 1, 14, 5).getTime();

/** Mounts the live layers as the plugin that feeds them does. */
function mountOutages(...outages: { layerId: string; lastUpdateAt: number | null }[]): void {
    const gl = (globalThis as unknown as { GeoLeaf: Record<string, unknown> }).GeoLeaf;
    const ids = outages.map(({ layerId }) => layerId);
    gl["Layers"] = { listLayerIds: () => ["still", ...ids] };
    gl["RealtimeLayer"] = {
        getStatus: (id: string) => ({
            active: true,
            isOut: ids.includes(id),
            lastUpdateAt: outages.find(({ layerId }) => layerId === id)?.lastUpdateAt ?? null,
        }),
    };
    gl["I18n"] = {
        getActiveLang: () => "fr",
        getLabel: (key: string) =>
            ({ "print.outage": "{layer} : interrompu.", "print.outageSince": "Reçu : {time}." })[
                key
            ] ?? key,
    };
    (gl["Config"] as Record<string, unknown>)["getActiveProfile"] = () => ({
        layers: [{ id: "probes", label: "Sondes" }],
    });
}

const INPUTS: Parameters<typeof buildComposeArgs>[0] = {
    format: "A4",
    orientation: "portrait",
    lockedScale: 25_000,
    center: { lng: 2.35, lat: 48.875 },
    dpi: 300,
    capture: { width: 2244 },
    title: "",
    description: "",
    legend: null,
    includeScale: false,
    includeNorthArrow: false,
    includeAnnotations: false,
};

beforeEach(() => void installMockGeoLeaf());
afterEach(() => uninstallMockGeoLeaf());

describe("readOutageNotices", () => {
    it("🛑 names the layer, with the day and time of its last data", () => {
        mountOutages({ layerId: "probes", lastUpdateAt: LAST });
        expect(readOutageNotices()).toEqual(["Sondes : interrompu. Reçu : 01/01/2027 14:05."]);
    });

    it("says no time when nothing ever came, and the id of a layer without a label", () => {
        mountOutages({ layerId: "other", lastUpdateAt: null });
        expect(readOutageNotices()).toEqual(["other : interrompu."]);
    });

    it("🛑 without network, every live layer may be out of date", () => {
        mountOutages();
        expect(readOutageNotices()).toEqual([]);
        const onLine = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
        expect(readOutageNotices()).toEqual(["still : interrompu."]);
        onLine.mockRestore();
    });

    it("says nothing without the plugin, nor with an older one", () => {
        expect(readOutageNotices()).toEqual([]);
        (globalThis as unknown as { GeoLeaf: Record<string, unknown> }).GeoLeaf["RealtimeLayer"] =
            {};
        expect(readOutageNotices()).toEqual([]);
    });
});

describe("the footer of a sheet", () => {
    it("🛑 opens for a notice alone, and grows so that no credit is lost to it", () => {
        expect(buildComposeArgs(INPUTS)?.zones.footer.height).toBe(0);
        mountOutages({ layerId: "probes", lastUpdateAt: LAST });
        const one = buildComposeArgs(INPUTS);
        expect(one?.composeOpts.notices).toHaveLength(1);
        mountOutages(
            { layerId: "probes", lastUpdateAt: LAST },
            { layerId: "other", lastUpdateAt: null }
        );
        const two = buildComposeArgs(INPUTS);
        expect(two?.zones.footer.height).toBeGreaterThan(one?.zones.footer.height ?? Infinity);
    });

    it("🛑 draws the notices first, in bold, then the description", () => {
        const drawn: [string, string][] = [];
        const ctx = {
            font: "",
            save: vi.fn(),
            restore: vi.fn(),
            measureText: (text: string) => ({ width: text.length * 10 }),
            fillText: (text: string) => void drawn.push([text, ctx.font.split(" ")[0] ?? ""]),
        };
        drawFooter(
            ctx as unknown as CanvasRenderingContext2D,
            { x: 0, y: 0, widthPx: 2000, heightPx: 165 },
            { description: "Tournée", notices: ["Sondes : interrompu."] },
            300
        );
        expect(drawn).toEqual([
            ["Sondes : interrompu.", "bold"],
            ["Tournée", "24px"],
        ]);
    });
});
