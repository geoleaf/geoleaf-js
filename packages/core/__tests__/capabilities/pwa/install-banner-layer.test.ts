/**
 * The install banners invite; they do not block. Above every panel, the iOS one covered the
 * « Apply » button of the filter and the rows of the table until it was dismissed.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../src/capabilities/pwa/platform.js", async (load) => ({
    ...(await load<object>()),
    isIOSInstallable: () => true,
}));

import { InstallPrompt } from "../../../src/capabilities/pwa/install-prompt.js";
import { IosBanner } from "../../../src/capabilities/pwa/ios-banner.js";

const UNDER_THE_PANELS = "calc(var(--gl-z-panel,1040) - 1)";

function shownIosBanner(): HTMLElement {
    IosBanner.init("GeoLeaf");
    vi.runOnlyPendingTimers();
    return document.getElementById("gl-ios-install-banner")!;
}

describe("install banners", () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => {
        IosBanner._reset();
        InstallPrompt._reset();
        vi.useRealTimers();
    });

    it("the iOS one goes over the map's controls, under every panel", () => {
        expect(shownIosBanner().style.zIndex.replace(/, /g, ",")).toBe(UNDER_THE_PANELS);
    });

    it("so does the Android one", () => {
        InstallPrompt.init("GeoLeaf");
        dispatchEvent(new Event("beforeinstallprompt", { cancelable: true }));
        const banner = document.getElementById("gl-install-banner")!;
        expect(banner.style.zIndex.replace(/, /g, ",")).toBe(UNDER_THE_PANELS);
    });

    it("shows the share icon once, where the sentence names it", () => {
        expect(shownIosBanner().querySelectorAll("svg")).toHaveLength(1);
    });
});
