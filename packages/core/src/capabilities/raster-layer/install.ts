/*!
 * @geoleaf/core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Capability installer for the in-core `raster-layer` capability — presets build.
 *
 * The installer only mounts `_RasterLayer`, an underscore seam read back lazily by the GeoJSON
 * loader (`_loaderDeps.getRasterLayer()`), and subscribes the opacity slider to the layer
 * manager's row seam (`geoleaf:layer-item:controls`): an entry
 * that leaves the capability out has no writer, and a layer declaring `data.raster` is then
 * refused by the loader with a message naming the capability — never drawn as something else.
 */
import type { CapabilityInstaller } from "../../contracts/preset.contract.js";
import { RASTER_LAYER_CAPABILITY } from "./raster-layer-capability.js";
import { RasterLayer } from "./raster-layer.js";
import { opacityControlsListener } from "./opacity-control.js";

/** The layer manager's row listener, subscribed once whatever the number of installs. */
let _rowListener: ((e: Event) => void) | null = null;

/** Self-sufficient installer for the RasterLayer capability. */
export const RASTER_LAYER_INSTALLER: CapabilityInstaller = {
    declaration: RASTER_LAYER_CAPABILITY,

    registerGlobals(gl: Record<string, unknown>): void {
        gl._RasterLayer = RasterLayer;
        // The opacity slider under a raster layer's row: through the manager's row seam, so
        // the manager knows nothing of raster layers.
        if (_rowListener === null && typeof document !== "undefined") {
            _rowListener = opacityControlsListener(RasterLayer);
            document.addEventListener("geoleaf:layer-item:controls", _rowListener);
        }
    },
};
