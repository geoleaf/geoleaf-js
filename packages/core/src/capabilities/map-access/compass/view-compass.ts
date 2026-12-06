/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * The compass — puts north up and the view flat again, with one button.
 *
 * A pointer user turns and tilts the map with a two-finger or right-button drag; nothing gave
 * the way back to anyone who cannot drag. The button shows only while the view is turned or
 * tilted: a north-up, flat map needs no way back. Its name says the angles, so a screen-reader
 * user hears why it is there.
 *
 * Loaded on demand: the lifecycle imports this module the first time the view turns or tilts.
 */

import type { IMapAdapter } from "../../../contracts/map-adapter.contract.js";
import { announce } from "../../../kernel/shared/index.js";
import { getLabel } from "../../../utils/i18n/i18n.js";

/** Below this many degrees, the view counts as north-up and flat. */
const TOLERANCE_DEG = 0.5;

/** `true` when the view is turned or tilted beyond the tolerance. */
function isTurnedOrTilted(adapter: IMapAdapter): boolean {
    const bearing = adapter.getBearing?.() ?? 0;
    const pitch = adapter.getPitch?.() ?? 0;
    return Math.abs(bearing) > TOLERANCE_DEG || Math.abs(pitch) > TOLERANCE_DEG;
}

/**
 * Mounts the compass in the top-right control corner.
 *
 * @param adapter - The map adapter; needs `resetNorthPitch` to be of any use.
 * @returns What removes it.
 */
export function mountCompass(adapter: IMapAdapter): () => void {
    const group = document.createElement("div");
    // Not `maplibregl-ctrl-group`: the engine's sheet paints that group white in both themes,
    // and its rules sit outside any layer, so ours could not repaint it.
    group.className = "maplibregl-ctrl gl-map-compass";
    const button = document.createElement("button");
    button.type = "button";
    button.className = "gl-map-compass__button";
    const needle = document.createElement("span");
    needle.className = "gl-map-compass__needle";
    needle.setAttribute("aria-hidden", "true");
    button.appendChild(needle);
    group.appendChild(button);

    const update = (): void => {
        const bearing = adapter.getBearing?.() ?? 0;
        const pitch = adapter.getPitch?.() ?? 0;
        group.hidden = !isTurnedOrTilted(adapter);
        // The needle points to north: it turns against the map. CSSOM, which a strict style
        // policy allows.
        needle.style.transform = `rotate(${-bearing}deg)`;
        button.setAttribute(
            "aria-label",
            getLabel(
                "map_access.compass.label",
                String(Math.round(((bearing % 360) + 360) % 360)),
                String(Math.round(pitch))
            )
        );
    };

    button.addEventListener("click", () => {
        // The button hides once the view is back: the focus goes to the map first, or it
        // would fall to the page's start.
        const canvas = adapter.getCanvas?.();
        if (canvas && canvas.tabIndex >= 0) canvas.focus();
        adapter.resetNorthPitch?.();
        announce(getLabel("map_access.compass.reset"), { key: "map-access:compass" });
    });

    adapter.on("rotate", update);
    adapter.on("pitch", update);
    adapter.on("moveend", update);
    update();
    const handle = adapter.addControl(group, "topright");

    return () => {
        adapter.off("rotate", update);
        adapter.off("pitch", update);
        adapter.off("moveend", update);
        handle.remove();
    };
}
