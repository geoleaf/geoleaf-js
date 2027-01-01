/*!
 * @geoleaf-plugins/navigation — Credit of the altitudes
 *
 * The credit the elevation data requires, for as long as the guidance shows an altitude.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import { stripMarkup } from "@geoleaf/host-runtime";

/**
 * Shows the credits of an elevation profile in the corner where the map's own are read.
 *
 * ⚠️ A licence obligation: the altitude is on screen, so is where it comes from. It goes LAST in the
 * engine's corner, as the routing credit does — stacked by the layout, it covers neither.
 *
 * @param credits The credits; they may hold markup, and come out as text.
 * @param container The map's element, or `null` without a map.
 * @returns Removes them. Idempotent, and a no-op when there is nothing to credit or no map.
 */
export function showElevationCredit(
    credits: readonly string[],
    container: HTMLElement | null
): () => void {
    const text = credits
        .map((credit) => stripMarkup(credit).replace(/\s+/g, " ").trim())
        .filter(Boolean)
        .join(" · ");
    if (!text || !container) return () => {};
    const element = document.createElement("div");
    element.className = "gl-map-credit gl-nav-elevation-credit";
    element.textContent = text;
    (container.querySelector(".maplibregl-ctrl-bottom-right") ?? container).append(element);
    return () => element.remove();
}
