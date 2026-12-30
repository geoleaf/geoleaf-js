/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Map-access capability — the map's pointer to its detailed description.
 *
 * The map is a complex image whose detailed description is the entity list, opened from a
 * button of the interface far from the map in the reading order. Nothing tied the two: a screen reader
 * user on the map heard its name and no way to the list (RGAA 1.6, WCAG 1.1.1). A short text,
 * visually hidden next to the map's canvas and referenced by its `aria-describedby`, says where
 * the description is and which button opens it.
 */

import type { IMapAdapter } from "../../contracts/map-adapter.contract.js";
import { getLabel } from "../../utils/i18n/i18n.js";

/** Id of the description element; one map per page carries it. */
const MAP_DESCRIPTION_ID = "gl-map-access-description";

/**
 * Lays the description next to the map's canvas and points the canvas at it.
 *
 * @param adapter The map adapter; one without a canvas (a test double) gets nothing.
 * @returns What undoes it: the element removed, the reference taken off the canvas.
 */
export function describeMap(adapter: IMapAdapter): () => void {
    const canvas = adapter.getCanvas?.();
    const host = canvas?.parentElement;
    if (!canvas || !host || typeof document === "undefined") return () => undefined;
    document.getElementById(MAP_DESCRIPTION_ID)?.remove();
    const text = document.createElement("p");
    text.id = MAP_DESCRIPTION_ID;
    text.className = "gl-sr-only";
    text.textContent = getLabel("map_access.map.description", getLabel("aria.toolbar.map_access"));
    host.appendChild(text);
    // Added to what the canvas already references, never in place of it.
    const before = canvas.getAttribute("aria-describedby");
    const ids = new Set((before ?? "").split(/\s+/).filter(Boolean));
    ids.add(MAP_DESCRIPTION_ID);
    canvas.setAttribute("aria-describedby", [...ids].join(" "));
    return () => {
        text.remove();
        const left = (canvas.getAttribute("aria-describedby") ?? "")
            .split(/\s+/)
            .filter((id) => id && id !== MAP_DESCRIPTION_ID);
        if (left.length) canvas.setAttribute("aria-describedby", left.join(" "));
        else canvas.removeAttribute("aria-describedby");
    };
}
