/*!
 * @geoleaf/core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Keeps the bottom-left controls clear of the basemap credit while it is expanded.
 *
 * The credit is shown expanded at load (the core's credit control, `maplibre-attribution-control.ts`:
 * at most 640 px wide it opens at load and folds at the first drag), which is what the providers'
 * terms ask for. On a phone, expanded, it spans the whole width of the bottom edge — measured on a
 * 412-px screen: x 10 → 402, y 785 → 829 — and covered the scale bar and the branding overlay of
 * the bottom-left corner until the user's first drag.
 *
 * Rather than fold the credit, the corner moves up: while the expanded credit overlaps the
 * corner horizontally, the map container carries `--gl-attrib-clearance` — the distance from
 * the bottom of the credit's corner to the credit's top, plus a gap — and `geoleaf-controls.css`
 * lifts `.maplibregl-ctrl-bottom-left` by it. Measured, not guessed: the credit's text — hence its
 * height — depends on the basemap.
 *
 * The map's credit is not always alone in its corner: a plugin owes one for the data it draws
 * (the routing engine's, for a route) and stacks it there. Everything the bottom-right corner
 * holds is measured, so a wide notice is cleared even under a folded credit.
 */

import { trackMapCleanup } from "./maplibre-event-subscriptions.js";

/** The CSS custom property the stylesheet reads. */
const ATTRIB_CLEARANCE_VAR = "--gl-attrib-clearance";

/** Breathing room between the credit and the lifted corner, in CSS px. */
const GAP_PX = 6;

interface MapLike {
    getContainer(): HTMLElement;
    on(type: string, listener: () => void): unknown;
    off(type: string, listener: () => void): unknown;
}

/** The height the bottom-left corner must clear, in CSS px — `0` when nothing overlaps. */
function _clearance(container: HTMLElement): number {
    const right = container.querySelector<HTMLElement>(".maplibregl-ctrl-bottom-right");
    const corner = container.querySelector<HTMLElement>(".maplibregl-ctrl-bottom-left");
    if (!right || !corner) return 0;
    const c = corner.getBoundingClientRect();
    if (c.width === 0) return 0;
    let top = Infinity;
    for (const child of right.children) {
        const a = child.getBoundingClientRect();
        // Horizontal overlap only: the two corners share the bottom edge by construction.
        if (a.height > 0 && a.left < c.right && a.right > c.left) top = Math.min(top, a.top);
    }
    if (top === Infinity) return 0;
    // From the bottom of the credit's corner to the credit's top — not the credit's height: the
    // credit floats above the edge (10 px on a phone), and a corner lifted by the height alone
    // still overlapped it by those pixels. Never from the left corner: this value moves it, and
    // measuring it would feed the lift back into itself. Nor from the map's bottom edge: what
    // stands at the bottom of the map lifts both corners, and its height would count twice — then
    // stay once it has gone, since the credit does not change and nothing measures it again.
    return Math.ceil(right.getBoundingClientRect().bottom - top) + GAP_PX;
}

/**
 * Starts keeping the bottom-left corner clear of the expanded credit, for the life of `map`.
 *
 * Re-measures when the credit opens or folds (its `class` changes), when it or its corner
 * changes size — another notice stacked there —, when a side panel opens or closes, and on map
 * resize. A panel moves the credit towards the other corner without changing its size; the
 * stylesheet decides it from a class on the body or on the right panel, so both are watched.
 *
 * The credit is watched from this call when it is already in the map, and no later than the map's
 * `load`: `load` waits for every source, and until then a credit that folded or grew was not
 * measured again. A credit that is not there yet is waited for, then watched the same way.
 * Everything is torn down with the map's tracked cleanups (`flushMapCleanups` on destroy).
 *
 * @param map - The native MapLibre map.
 *
 * @example
 * ```ts
 * watchAttributionClearance(nativeMap);
 * ```
 */
export function watchAttributionClearance(map: MapLike): void {
    const container = map.getContainer();
    // The map's HOST carries it too: the application lays controls BESIDE the map, not in it —
    // the mobile toolbar is a sibling of the map container. Lifted with the corner it must clear,
    // its bottom chevron stayed at a fixed 80 px and covered the scale bar the credit had pushed up.
    const host = container.parentElement;
    const update = (): void => {
        const px = _clearance(container);
        for (const el of [container, host]) {
            if (!el) continue;
            if (px > 0) el.style.setProperty(ATTRIB_CLEARANCE_VAR, `${px}px`);
            else el.style.removeProperty(ATTRIB_CLEARANCE_VAR);
        }
    };

    const classes = { attributes: true, attributeFilter: ["class"] };
    let classObserver: MutationObserver | null = null;
    let sizeObserver: ResizeObserver | null = null;
    let arrivalObserver: MutationObserver | null = null;
    const attach = (): void => {
        update();
        if (classObserver || sizeObserver) return;
        const attrib = container.querySelector(".maplibregl-ctrl-attrib");
        if (!attrib) {
            // No credit yet: wait for it in the map, then come back here to watch it.
            if (!arrivalObserver && typeof MutationObserver !== "undefined") {
                arrivalObserver = new MutationObserver(attach);
                arrivalObserver.observe(container, { childList: true, subtree: true });
            }
            return;
        }
        arrivalObserver?.disconnect();
        arrivalObserver = null;
        if (typeof MutationObserver !== "undefined") {
            classObserver = new MutationObserver(update);
            const movers = [attrib, document.body, document.getElementById("gl-right-panel")];
            for (const el of movers) if (el) classObserver.observe(el, classes);
        }
        if (typeof ResizeObserver !== "undefined") {
            sizeObserver = new ResizeObserver(update);
            sizeObserver.observe(attrib);
            if (attrib.parentElement) sizeObserver.observe(attrib.parentElement);
        }
    };

    // Now, not at `load` alone: `load` waits for every source and tile, and may come long after
    // the credit is on screen and has started to change.
    attach();
    map.on("load", attach);
    map.on("resize", update);
    trackMapCleanup(map, () => {
        map.off("load", attach);
        map.off("resize", update);
        arrivalObserver?.disconnect();
        classObserver?.disconnect();
        sizeObserver?.disconnect();
        container.style.removeProperty(ATTRIB_CLEARANCE_VAR);
        host?.style.removeProperty(ATTRIB_CLEARANCE_VAR);
    });
}
