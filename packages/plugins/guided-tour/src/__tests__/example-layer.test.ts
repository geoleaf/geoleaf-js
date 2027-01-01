// @vitest-environment happy-dom
/** The layer a step is about: the one on the map, or a theme that has one, given back after. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { showLayerLike, showing } from "../parts/example-layer.js";
import type { TourHost } from "../tour/host-view.js";
import type { Stage } from "../tour/stage.js";

const isLive = ({ id }: { id: string }): boolean => id.startsWith("live");
const undo: (() => unknown)[] = [];
const setView = vi.fn();
let theme: string;
let shown: Record<string, string[]>;

function stage(): Stage {
    const themes = [
        { id: "plain", layers: [{ id: "roads" }] },
        { id: "off", layers: [{ id: "live-1", visible: false }] },
        { id: "live", layers: [{ id: "live-1" }] },
    ];
    const host = {
        Config: {
            getActiveProfile: () => ({ layers: [{ id: "roads" }, { id: "live-1" }] }),
        },
        Layers: { isVisible: (id: string) => shown[theme]?.includes(id) ?? false },
        ThemeSelector: {
            getOfferedThemes: () => themes,
            getCurrentTheme: () => theme,
            setTheme: (id: string) => Promise.resolve(void (theme = id)),
        },
    } as unknown as TourHost;
    return {
        host,
        onLeave: (back) => void undo.push(back),
        isOver: () => false,
        until: (read) => Promise.resolve(read() || null),
    };
}

beforeEach(() => {
    theme = "plain";
    shown = { plain: ["roads"], live: ["live-1"] };
    undo.length = 0;
    const map = {
        getCenter: () => ({ lat: 1, lng: 2 }),
        getZoom: () => 7,
        getBearing: () => 0,
        getPitch: () => 30,
        setView,
    };
    vi.stubGlobal("GeoLeaf", { Core: { getMap: () => map } });
});
afterEach(() => {
    vi.unstubAllGlobals();
    setView.mockClear();
});

describe("showLayerLike", () => {
    it("takes the layer already on the map", async () => {
        theme = "live";
        expect(await showLayerLike(stage(), isLive)).toBe("live-1");
        expect(undo).toEqual([]);
    });

    it("goes to the first theme that shows one, and gives back the theme and the view", async () => {
        expect(await showLayerLike(stage(), isLive)).toBe("live-1");
        expect(theme).toBe("live");
        for (const back of undo) await back();
        expect(theme).toBe("plain");
        expect(setView).toHaveBeenCalledWith({ lat: 1, lng: 2 }, 7, { bearing: 0, pitch: 30 });
    });

    it("has none when no theme shows one", async () => {
        expect(await showing(({ id }) => id === "absent")(stage())).toBe(false);
        expect(theme).toBe("plain");
    });
});
