/**
 * A switch whose style document never arrives is given up past its deadline.
 *
 * The engine sets no deadline on the download of a style document. One that never answered left
 * the switch pending for good: the map kept the previous basemap, the active key named the new
 * one, no `geoleaf:basemap:change` was emitted, and asking for that basemap again was a no-op.
 * Seen in a browser on the IGN plan style, once in five switches under Chromium.
 *
 * The kernel is real; only the engine's style half is faked (`createStyleEngine`): a style given
 * by URL stays pending until delivered, and a newer `setStyle` aborts it.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const Log = vi.hoisted(() => ({
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    debug: vi.fn(),
}));
vi.mock("../../src/utils/log/index.js", () => ({ Log }));

import {
    _baseLayers,
    _resetStateForTesting,
    getActiveKey,
    registerBaseLayer,
    setBaseLayer,
    setMap,
} from "../../src/kernel/basemaps/registry.ts";
import { _resetTerrainStateForTesting } from "../../src/kernel/basemaps/terrain.ts";
import { createStyleEngine, type StyleEngine, type StyleJSON } from "../_helpers/style-engine.ts";

/** The deadline `basemaps-strategies.ts` sets on a style download (not exported). */
const STYLE_CHANGE_DEADLINE_MS = 15_000;
const REMOTE_URL = "https://tiles.test/styles/remote.json";
const DEM = "https://dem.example.com/{z}/{x}/{y}.png";
const TERRAIN = { enabled: true, demUrl: DEM, default3D: true, pitch: 60 };

function style(name: string): StyleJSON {
    return {
        version: 8,
        sources: { base: { type: "vector", url: `https://tiles.test/${name}.json` } },
        layers: [{ id: `${name}-land`, type: "fill", source: "base" }],
    };
}

let engine: StyleEngine;
let changes: string[];
const onChange = (event: Event): void => {
    changes.push((event as CustomEvent<{ key: string }>).detail.key);
};

function register(id: string, styleOrUrl: unknown, extra: Record<string, unknown> = {}): void {
    registerBaseLayer(id, {
        id,
        label: id,
        type: "maplibre",
        style: styleOrUrl,
        ...extra,
    } as never);
}

/** One animation frame: the faked timers render one every 16 ms, and the deadline gives up in one. */
const FRAME = 16;

beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    engine = createStyleEngine();
    setMap(engine as never);
    changes = [];
    document.addEventListener("geoleaf:basemap:change", onChange);
    // The previous basemap carries a relief, so that giving up must put it back.
    register("local", style("local"), { terrain: TERRAIN });
    register("remote", REMOTE_URL);
    setBaseLayer("local");
});

afterEach(() => {
    document.removeEventListener("geoleaf:basemap:change", onChange);
    for (const key of Object.keys(_baseLayers)) delete _baseLayers[key];
    _resetStateForTesting();
    _resetTerrainStateForTesting();
    setMap(null);
    vi.useRealTimers();
});

describe("échéance du téléchargement d'un style", () => {
    it("🔴 sans style à l'échéance, le fond précédent redevient actif, relief compris", () => {
        expect(changes).toEqual(["local"]);
        expect(engine.getTerrain()).not.toBeNull();

        setBaseLayer("remote");
        expect(engine.pendingUrl()).toBe(REMOTE_URL);
        // The relief comes off before the style is replaced.
        expect(engine.getTerrain()).toBeNull();
        expect(getActiveKey()).toBe("remote");

        vi.advanceTimersByTime(STYLE_CHANGE_DEADLINE_MS + FRAME);

        expect(getActiveKey()).toBe("local");
        expect(engine.pendingUrl(), "le téléchargement est abandonné").toBeNull();
        expect(engine.getTerrain(), "le relief du fond précédent est remis").not.toBeNull();
        expect(engine.order()).toEqual(["local-land"]);
        expect(changes).toEqual(["local"]);
        expect(Log.warn).toHaveBeenCalledWith(
            expect.stringContaining('basemap "remote" did not arrive'),
            "local"
        );
    });

    it("🔴 le même fond se redemande après l'échéance, et aboutit", () => {
        setBaseLayer("remote");
        vi.advanceTimersByTime(STYLE_CHANGE_DEADLINE_MS + FRAME);
        const calls = engine.setStyle.mock.calls.length;

        setBaseLayer("remote");
        expect(engine.setStyle, "une nouvelle bascule est lancée").toHaveBeenCalledTimes(calls + 1);
        expect(engine.pendingUrl()).toBe(REMOTE_URL);
        engine.deliver(style("remote"));

        expect(getActiveKey()).toBe("remote");
        expect(changes).toEqual(["local", "remote"]);
        expect(engine.order()).toEqual(["remote-land"]);
    });

    it("un style arrivé avant l'échéance n'est pas défait par elle", () => {
        setBaseLayer("remote");
        vi.advanceTimersByTime(STYLE_CHANGE_DEADLINE_MS - 1);
        engine.deliver(style("remote"));

        vi.advanceTimersByTime(STYLE_CHANGE_DEADLINE_MS);

        expect(getActiveKey()).toBe("remote");
        expect(changes).toEqual(["local", "remote"]);
        expect(Log.warn).not.toHaveBeenCalled();
    });

    it("une bascule remplacée avant l'échéance n'est pas défaite par elle", () => {
        setBaseLayer("remote");
        setBaseLayer("local");

        vi.advanceTimersByTime(STYLE_CHANGE_DEADLINE_MS);

        expect(getActiveKey()).toBe("local");
        expect(changes).toEqual(["local", "local"]);
        expect(Log.warn).not.toHaveBeenCalled();
    });
});

/** Makes the page hidden or visible, and tells it as a browser does. */
function setHidden(hidden: boolean): void {
    Object.defineProperty(document, "hidden", { configurable: true, get: () => hidden });
    document.dispatchEvent(new Event("visibilitychange"));
}

describe("échéance en onglet masqué", () => {
    afterEach(() => setHidden(false));

    it("🔴 une bascule faite onglet masqué n'est pas abandonnée : son délai court une fois l'onglet affiché", () => {
        setHidden(true);
        setBaseLayer("remote");
        vi.advanceTimersByTime(STYLE_CHANGE_DEADLINE_MS * 4);
        expect(getActiveKey(), "abandonnée dans un onglet masqué").toBe("remote");
        expect(engine.pendingUrl()).toBe(REMOTE_URL);

        setHidden(false);
        vi.advanceTimersByTime(STYLE_CHANGE_DEADLINE_MS - 1);
        expect(getActiveKey()).toBe("remote");
        vi.advanceTimersByTime(1 + FRAME);
        expect(getActiveKey()).toBe("local");
        expect(Log.warn).toHaveBeenCalledTimes(1);
    });

    it("un style arrivé au retour de l'onglet n'est pas défait", () => {
        setHidden(true);
        setBaseLayer("remote");
        vi.advanceTimersByTime(STYLE_CHANGE_DEADLINE_MS * 2);
        setHidden(false);
        engine.deliver(style("remote"));
        vi.advanceTimersByTime(STYLE_CHANGE_DEADLINE_MS * 2);

        expect(getActiveKey()).toBe("remote");
        expect(changes).toEqual(["local", "remote"]);
        expect(Log.warn).not.toHaveBeenCalled();
    });
});
