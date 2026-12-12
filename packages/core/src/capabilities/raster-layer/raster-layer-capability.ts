/*!
 * @geoleaf/core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Declaration of the in-core `raster-layer` capability — an image (XYZ or TMS tiles, WMS, WMTS,
 * or one georeferenced image) drawn as a LAYER, ranked among the vector layers.
 *
 * Activated per layer, by a `data.raster` block, like `vector-tiles` by its tile block: no
 * global gate. Embarked by its installer appearing in a preset manifest: no loader.
 */
import type { ICapabilityDeclaration } from "../../contracts/capability.contract.js";

/** Declaration of the `raster-layer` capability. */
export const RASTER_LAYER_CAPABILITY: ICapabilityDeclaration = {
    id: "raster-layer",
    label: "Raster Layer",
    description:
        "Raster overlay layers — XYZ/TMS tiles, WMS, WMTS or one georeferenced image — ranked by zIndex among the vector layers, switched by themes, shown in the layer manager and the legend. Activated per layer by a `data.raster` block.",
};
