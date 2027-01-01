/*!
 * @geoleaf-plugins/offline-ui — The basemaps this map can keep on the device
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Names the basemaps a preparation can store.
 *
 * Somebody about to lose the network has to have one of them on screen when they leave: the others
 * go blank, and the window used to say what it stored without saying which one to choose.
 */

import { coreConfigGet, tLabel as t } from "@geoleaf/host-runtime";
import { originRefusal } from "./layer-selector/row-rendering.js";
import type { BasemapLike } from "./layer-selector/layer-selector-types.js";

/** Whether the preparation would store a basemap: declared for it, from an origin that allows it. */
const _isKeepable = (basemap: BasemapLike | null): basemap is BasemapLike =>
    basemap?.offline === true && originRefusal(basemap) === null;

/**
 * The sentence that names the basemaps to choose from before leaving.
 *
 * @returns The sentence, or `""` when there is nothing to choose: no basemap can be stored (the
 *   zone says so itself), or every one of them can.
 */
export function keepableBasemapsLabel(): string {
    const declared = coreConfigGet<Record<string, BasemapLike | null> | null>("basemaps", {});
    const basemaps = Object.values(declared ?? {});
    const names = basemaps.filter(_isKeepable).map(({ label, id }) => label || id || "");
    if (names.length === 0 || names.length === basemaps.length) return "";
    const key = names.length === 1 ? "storage.zone.keepable_one" : "storage.zone.keepable";
    return t(key).replace("{0}", () => names.join(", "));
}
