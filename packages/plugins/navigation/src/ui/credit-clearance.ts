/*!
 * @geoleaf-plugins/navigation — Room for the map's credits
 *
 * Keeps the session's bottom controls off the credits, whatever their height.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The credits are a licence obligation, and their height is not a constant: one line on a desk,
 * six on a phone over an aerial basemap. The session's buttons sat at a fixed distance from the
 * bottom edge and covered the first two of those six.
 *
 * Measured on the engine's bottom-right CORNER rather than on one credit: it holds the map's own
 * and whatever else is owed there — the routing engine's, stacked under it.
 */

/** The custom property the stylesheet reads, on the map container. */
const CLEARANCE_VAR = "--gl-nav-credit-clearance";

/**
 * Publishes the height of the bottom-right corner until the returned function is called.
 *
 * @param container The map container, or `null` when there is no map.
 * @returns Stops measuring and removes the property. Idempotent, and a no-op without a map.
 */
export function watchCreditClearance(container: HTMLElement | null): () => void {
    const corner = container?.querySelector<HTMLElement>(".maplibregl-ctrl-bottom-right");
    if (!container || !corner || typeof ResizeObserver === "undefined") return () => {};

    const observer = new ResizeObserver(() => {
        container.style.setProperty(CLEARANCE_VAR, `${Math.ceil(corner.offsetHeight)}px`);
    });
    observer.observe(corner);
    return () => {
        observer.disconnect();
        container.style.removeProperty(CLEARANCE_VAR);
    };
}
