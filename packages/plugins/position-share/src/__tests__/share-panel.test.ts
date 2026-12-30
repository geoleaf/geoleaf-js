/**
 * The panel of position sharing: its switch says whether the position leaves this device, and
 * changes it.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createFakeInterface } from "@geoleaf/build-config/vitest/fake-interface.mjs";

const emitter = vi.hoisted(() => ({ isOn: false, isRefused: false }));
vi.mock("../emitter.js", () => ({
    isEmitting: () => emitter.isOn,
    toggleEmission: () => {
        if (!emitter.isRefused) emitter.isOn = !emitter.isOn;
        return emitter.isOn;
    },
}));

import { SHARE_PANEL, destroySharePanel, registerSharePanel } from "../share-panel.js";

let page: ReturnType<typeof createFakeInterface>;

/** The switch of the panel shown. */
function toggle(): HTMLButtonElement {
    const el = page.holder.querySelector<HTMLButtonElement>('[role="switch"]');
    if (!el) throw new Error("no switch");
    return el;
}
const isChecked = (): string | null => toggle().getAttribute("aria-checked");

beforeEach(() => {
    emitter.isOn = false;
    emitter.isRefused = false;
    page = createFakeInterface();
    vi.stubGlobal("GeoLeaf", { UI: page.UI });
    registerSharePanel();
    page.UI.openPane(SHARE_PANEL);
});

afterEach(() => {
    destroySharePanel();
    vi.unstubAllGlobals();
    document.body.replaceChildren();
});

describe("the switch", () => {
    it("starts and stops the emission", () => {
        expect(isChecked()).toBe("false");
        toggle().click();
        expect(emitter.isOn).toBe(true);
        expect(isChecked()).toBe("true");
        toggle().click();
        expect(isChecked()).toBe("false");
    });

    it("🛑 stays off when the start is refused", () => {
        emitter.isRefused = true;
        toggle().click();
        expect(isChecked()).toBe("false");
    });

    it("follows an emission that starts or stops elsewhere", () => {
        emitter.isOn = true;
        document.dispatchEvent(new CustomEvent("geoleaf:position-share:status"));
        expect(isChecked()).toBe("true");
    });

    it("is read again at each opening", () => {
        page.UI.closePane();
        emitter.isOn = true;
        page.UI.openPane(SHARE_PANEL);
        expect(isChecked()).toBe("true");
    });
});

it("leaves the page with the application, and comes back with the next one", () => {
    destroySharePanel();
    expect(document.querySelector(".gl-position-share-panel")).toBeNull();
    page.UI.openPane(SHARE_PANEL);
    expect(isChecked()).toBe("false");
});
