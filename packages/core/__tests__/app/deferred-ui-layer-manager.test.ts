/**
 * Is the layer manager mounted when the profile says nothing of it?
 *
 * `ui.showLayerManager` defaults to `true`: the boot features read it as `!== false`, so the
 * toolbar shows the « Couches » button for a profile without a `ui` block. The deferred panels
 * must read it the same way, or that button opens an empty panel — what four shipped profiles,
 * none of which declares a `ui` block, did. Witness mutation: put back the `cfg.ui &&` guard in
 * `init-deferred-ui.ts`; the first case turns red.
 */
"use strict";

import { describe, it, expect, vi } from "vitest";
import { setupDeferredUIPanels } from "../../src/app/init-deferred-ui.js";
import type { DeferredUIDeps } from "../../src/app/app-types.js";

/**
 * Sets the deferred panels up with `cfg`, fires the reveal, and returns the layer manager's init.
 * @param cfg The configuration the boot would pass.
 */
function revealWith(cfg: Record<string, unknown>) {
    const init = vi.fn();
    const deps = {
        GeoLeaf: { LayerManager: { init } },
        cfg,
        map: {},
        AppLog: { log: vi.fn(), warn: vi.fn() },
        _pm: vi.fn(),
    } as unknown as DeferredUIDeps;
    const cancel = setupDeferredUIPanels(deps);
    document.dispatchEvent(new CustomEvent("geoleaf:app:ready"));
    cancel();
    return init;
}

describe("the deferred layer manager follows ui.showLayerManager, default true", () => {
    it("mounts it for a configuration without a ui block", () => {
        expect(revealWith({})).toHaveBeenCalledOnce();
    });

    it("mounts it when the ui block does not name it", () => {
        expect(revealWith({ ui: { language: "fr" } })).toHaveBeenCalledOnce();
    });

    it("leaves it out when the ui block turns it off", () => {
        expect(revealWith({ ui: { showLayerManager: false } })).not.toHaveBeenCalled();
    });
});
