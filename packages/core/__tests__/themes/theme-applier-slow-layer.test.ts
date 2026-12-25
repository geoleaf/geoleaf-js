/**
 * A layer whose server takes its time holds neither the theme, nor the bar that waits for it:
 * the theme is applied without it, and the layer joins the map when it lands.
 */
import { afterEach, beforeEach, expect, it, vi } from "vitest";

vi.mock("../../src/kernel/config/config-primitives.js", () => ({
    Config: { Profile: { getActiveProfileConfig: () => ({}) } },
}));
vi.mock("../../src/api/geoleaf.legend.js", () => ({ Legend: {} }));
vi.mock("../../src/api/geoleaf.layer-manager.js", () => ({ LayerManager: { refresh: vi.fn() } }));
vi.mock("../../src/kernel/geojson/core.js", () => ({ GeoJSONCore: {} }));
const notify = vi.hoisted(() => vi.fn());
vi.mock("../../src/utils/notify/notify.primitive.js", () => ({ notifyPrimitive: { notify } }));

import { recordLayerLoad } from "../../src/kernel/geojson/loader/load-failures.js";
import { ThemeApplierCore } from "../../src/kernel/themes/theme-applier/core.js";

const applied = vi.fn();
const listen = (event: Event) => applied((event as CustomEvent).detail);
const theme = { id: "t", layers: [{ id: "sites" }, { id: "image" }] };
let land: () => void;

beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    const image = new Promise<void>((resolve) => {
        land = resolve;
    });
    ThemeApplierCore._hideAllLayers = vi.fn();
    ThemeApplierCore._syncLegendVisibility = vi.fn();
    ThemeApplierCore._applyLayerConfig = vi.fn((cfg: { id?: string }) =>
        cfg.id === "image" ? image : Promise.resolve()
    );
    document.addEventListener("geoleaf:theme:applied", listen);
});

afterEach(async () => {
    land();
    await vi.runAllTimersAsync();
    document.removeEventListener("geoleaf:theme:applied", listen);
    vi.useRealTimers();
    recordLayerLoad("image", "Image", true);
});

it("applies the theme without the layer that is still waited for, and does not count it", async () => {
    void ThemeApplierCore.applyTheme(theme);
    await vi.advanceTimersByTimeAsync(3_100);
    expect(applied).toHaveBeenCalledTimes(1);
    expect(applied.mock.calls[0]?.[0]).toMatchObject({ layerCount: 1, totalLayersInTheme: 2 });
});

it("does not wait a second time for a layer already left behind", async () => {
    void ThemeApplierCore.applyTheme(theme);
    await vi.advanceTimersByTimeAsync(3_100);
    void ThemeApplierCore.applyTheme(theme);
    await vi.advanceTimersByTimeAsync(50);
    expect(applied).toHaveBeenCalledTimes(2);
});

it("says the failure of a late layer when it fails, not before", async () => {
    void ThemeApplierCore.applyTheme(theme);
    await vi.advanceTimersByTimeAsync(3_100);
    expect(notify).not.toHaveBeenCalled();
    recordLayerLoad("image", "Image", false);
    land();
    await vi.advanceTimersByTimeAsync(0);
    expect(notify).toHaveBeenCalledTimes(1);
});

it("puts a late layer in the legend and the layer list once it lands", async () => {
    void ThemeApplierCore.applyTheme(theme);
    await vi.advanceTimersByTimeAsync(3_100);
    vi.mocked(ThemeApplierCore._syncLegendVisibility).mockClear();
    land();
    await vi.advanceTimersByTimeAsync(0);
    expect(ThemeApplierCore._syncLegendVisibility).toHaveBeenCalledTimes(1);
});
