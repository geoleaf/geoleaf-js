/*!
 * Tests — `modal/layer-dropdown.ts`, a layer whose write address is refused.
 *
 * The core judges a layer's write address when it sends. A capture on a layer whose address
 * is refused was accepted, queued, and set aside at the next pass: the form let the user enter
 * what would not leave. The address is now asked for when the layer is chosen, and said there.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../config.js", async (importActual) => ({
    ...(await importActual()),
    getEditableLayers: vi.fn(() => [
        { id: "sound", label: "Routes" },
        { id: "refused", label: "Sites" },
    ]),
}));

import { createLayerDropdown } from "../modal/layer-dropdown.js";
import { EDITOR_CONFIG_DEFAULTS } from "../config.js";
import type { EditorConfig } from "../types.js";

const CFG = { ...EDITOR_CONFIG_DEFAULTS } as EditorConfig;
const scope = globalThis as { GeoLeaf?: unknown };

/** The warnings shown, in order. */
let warned: string[];

function install(refusal: ((layerId: string) => string | null) | undefined): void {
    warned = [];
    scope.GeoLeaf = {
        Storage: refusal ? { getWriteAddressRefusal: refusal } : {},
        UI: { notify: { warn: (message: string) => warned.push(message) } },
    };
}

function pick(el: HTMLElement, layerId: string): void {
    const select = el.querySelector("select");
    if (!select) throw new Error("no select in the dropdown");
    select.value = layerId;
    select.dispatchEvent(new Event("change", { bubbles: true }));
}

describe("createLayerDropdown — a layer whose write address is refused", () => {
    beforeEach(() => install((id) => (id === "refused" ? "fragment" : null)));
    afterEach(() => {
        delete scope.GeoLeaf;
    });

    it("🛑 says it when the layer is picked", () => {
        const dd = createLayerDropdown(CFG);
        pick(dd.el, "refused");
        expect(warned).toHaveLength(1);
    });

    it("🛑 says it for a layer selected from the start", () => {
        createLayerDropdown({ ...CFG, defaultLayer: "refused" });
        expect(warned).toHaveLength(1);
    });

    it("says it when the layer is set from code, which fires no change", () => {
        const dd = createLayerDropdown(CFG);
        dd.setValue("refused");
        expect(warned).toHaveLength(1);
    });

    it("says nothing for a layer whose address is sound", () => {
        const dd = createLayerDropdown(CFG);
        pick(dd.el, "sound");
        expect(warned).toHaveLength(0);
    });

    it("says nothing when the core cannot be asked", () => {
        install(undefined);
        const dd = createLayerDropdown(CFG);
        pick(dd.el, "refused");
        expect(warned).toHaveLength(0);
    });
});
