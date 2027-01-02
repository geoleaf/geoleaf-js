/**
 * A feed whose source is downloaded on demand: opened once it is there, not opened if it was
 * stopped meanwhile, and resumed with the network when the download failed.
 */
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const opened = vi.hoisted(() => vi.fn());
const load = vi.hoisted(() => vi.fn<() => Promise<void> | null>());
vi.mock("../source-factory.js", () => ({
    loadSource: load,
    createSource: () => ({ onData: () => {}, start: opened, stop: () => {} }),
}));

import { getStatus, start, stopAll } from "../realtime-runtime.js";

const layer = {
    id: "live",
    visible: true,
    config: {
        realtime: { enabled: true, source: "sse", url: "https://x.test/s", decoder: "json" },
    },
};
const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

beforeEach(() => {
    opened.mockReset();
    load.mockReset();
    vi.stubGlobal("GeoLeaf", {
        GeoJSON: {
            getLayerData: (id: string) => (id === layer.id ? layer : null),
            getAllLayers: () => [layer],
        },
    });
});
afterEach(() => {
    stopAll();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

it("opens the feed when its source is there, and says it active only then", async () => {
    load.mockReturnValueOnce(Promise.resolve()).mockReturnValue(null);
    start("live");
    expect(getStatus("live").active).toBe(false);
    await vi.waitFor(() => expect(getStatus("live").active).toBe(true));
    expect(opened).toHaveBeenCalledTimes(1);
});

it("does not open a feed stopped during the download", async () => {
    load.mockReturnValueOnce(Promise.resolve()).mockReturnValue(null);
    start("live");
    stopAll();
    await settle();
    expect(opened).not.toHaveBeenCalled();
});

it("says a failed download, and resumes the feed with the network", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    load.mockReturnValueOnce(Promise.reject(new Error("offline"))).mockReturnValue(null);
    start("live");
    await settle();
    expect(error).toHaveBeenCalledTimes(1);
    expect(getStatus("live").active).toBe(false);
    globalThis.dispatchEvent(new Event("online"));
    expect(getStatus("live").active).toBe(true);
});
