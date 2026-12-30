/**
 * `MapAccessLifecycle` — its pane opens the list, loaded on demand, and closes it; a destroyed
 * capability no longer reads the map.
 */
import { afterEach, describe, expect, it, vi } from "vitest";

const openFeatureList = vi.fn();
const closeFeatureList = vi.fn();
vi.mock("../../../src/capabilities/map-access/panel/feature-list.js", () => ({
    openFeatureList,
    closeFeatureList,
}));

const { MapAccessLifecycle, MAP_ACCESS_PANE } =
    await import("../../../src/capabilities/map-access/lifecycle.js");
const { preparePane, settlePane } = await import("../../../src/kernel/ui/panel-panes.js");
const { runLifecycleTeardowns } = await import("../../../src/kernel/shared/lifecycle.js");
const { getMapAccessConfig } = await import("../../../src/capabilities/map-access/config.js");

const ADAPTER = { id: "map" } as never;

const flush = () => new Promise((r) => setTimeout(r, 0));

afterEach(() => {
    MapAccessLifecycle._reset();
    vi.clearAllMocks();
});

describe("MapAccessLifecycle — its pane in the interface", () => {
    it("builds the list when the pane opens, and closes it with the pane", async () => {
        MapAccessLifecycle.init(ADAPTER);
        preparePane(MAP_ACCESS_PANE);
        await vi.waitFor(() => expect(openFeatureList).toHaveBeenCalledOnce());
        expect(closeFeatureList).not.toHaveBeenCalled();
        settlePane(MAP_ACCESS_PANE);
        await vi.waitFor(() => expect(closeFeatureList).toHaveBeenCalledOnce());
    });

    it("does not build a list whose pane closed while its module was loading", async () => {
        MapAccessLifecycle.init(ADAPTER);
        preparePane(MAP_ACCESS_PANE);
        settlePane(MAP_ACCESS_PANE);
        await import("../../../src/capabilities/map-access/panel/feature-list.js");
        await flush();
        expect(openFeatureList).not.toHaveBeenCalled();
    });
});

/**
 * A destroy run from inside an `app:ready` listener laid before the capability's own: by the
 * time the teardown runs, the adapter has lost its map, and detaching the orientation watch
 * threw « map is not ready ». The teardown stopped there, the capability stayed started, and its
 * orientation check — still to run in that same dispatch — read the destroyed map, uncaught on
 * the page.
 */
describe("MapAccessLifecycle — a destroy before the app is ready", () => {
    it("the orientation check no longer reads a map whose adapter refuses every call", () => {
        const gone = () => {
            throw new Error("MaplibreAdapter: map is not ready. Call init() first.");
        };
        const getBearing = vi.fn(() => 30);
        const adapter = {
            getBearing,
            getPitch: () => 0,
            resetNorthPitch: () => undefined,
            on: () => undefined,
            off: gone,
        } as never;
        MapAccessLifecycle.init(adapter);
        runLifecycleTeardowns();
        getBearing.mockImplementation(gone);
        document.dispatchEvent(new CustomEvent("geoleaf:app:ready"));
        expect(getBearing).not.toHaveBeenCalled();
    });
});

/**
 * The map points to its detailed description, the entity list (RGAA 1.6). Measured before:
 * the canvas carried its name and nothing else — no `aria-describedby`, no text naming the
 * list or the button that opens it.
 */
describe("MapAccessLifecycle — the map's description", () => {
    function mapWithCanvas(): { adapter: never; canvas: HTMLCanvasElement } {
        const host = document.createElement("div");
        const canvas = document.createElement("canvas");
        canvas.setAttribute("aria-describedby", "host-note");
        host.appendChild(canvas);
        document.body.appendChild(host);
        return { adapter: { getCanvas: () => canvas } as never, canvas };
    }

    afterEach(() => {
        document.body.innerHTML = "";
    });

    it("init lays a hidden text next to the canvas, which the canvas references", () => {
        const { adapter, canvas } = mapWithCanvas();
        MapAccessLifecycle.init(adapter);

        const desc = document.getElementById("gl-map-access-description");
        expect(desc?.parentElement).toBe(canvas.parentElement);
        expect(desc?.classList.contains("gl-sr-only")).toBe(true);
        // It names the list and the very button that opens it.
        expect(desc?.textContent).toContain("Entités de la carte");
        // Added to the host's own reference, not in place of it.
        expect(canvas.getAttribute("aria-describedby")).toBe("host-note gl-map-access-description");
    });

    it("the teardown takes it away and gives the canvas its own reference back", () => {
        const { adapter, canvas } = mapWithCanvas();
        MapAccessLifecycle.init(adapter);
        runLifecycleTeardowns();

        expect(document.getElementById("gl-map-access-description")).toBeNull();
        expect(canvas.getAttribute("aria-describedby")).toBe("host-note");
    });
});

describe("getMapAccessConfig", () => {
    it("defaults: enabled, 200 listed, 100 px steps", () => {
        expect(getMapAccessConfig()).toEqual({ enabled: true, maxListed: 200, panStepPx: 100 });
    });
});
