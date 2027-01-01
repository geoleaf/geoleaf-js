/*!
 * @geoleaf-plugins/guided-tour — A theme that has something to show
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Shows a layer of a given kind for the steps about it: the one already there, or the first theme on
 * offer that has one. The theme and the view come back when the sub-tutorial is over.
 */
import { hostMap } from "../tour/host-view.js";
import { layersLike, themeWith, themeWithAll, type LayerTest } from "../tour/scene.js";
import type { Stage } from "../tour/stage.js";

/** Goes to a theme, and gives the former one and the view back when the sub-tutorial is over. */
async function visitTheme({ host, onLeave }: Stage, theme: string): Promise<boolean> {
    const { ThemeSelector } = host;
    const before = ThemeSelector?.getCurrentTheme();
    const map = hostMap();
    if (!before || !ThemeSelector || !map) return false;
    const center = map.getCenter();
    const zoom = map.getZoom();
    const angle = { bearing: map.getBearing(), pitch: map.getPitch() };
    onLeave(async () => {
        await ThemeSelector.setTheme(before, { keepView: true, quiet: true });
        map.setView(center, zoom, angle);
    });
    await ThemeSelector.setTheme(theme, { quiet: true });
    return true;
}

/**
 * Puts a layer of a kind on the map.
 *
 * @param stage - The stage of the step.
 * @param tests - Each says whether a layer is of the kind wanted; the first kind the map has to
 *   show is taken.
 * @returns The layer, or `null` when the map has none to show.
 */
export async function showLayerLike(
    stage: Stage,
    ...tests: readonly LayerTest[]
): Promise<string | null> {
    const { host, until } = stage;
    for (const test of tests) {
        const ids = layersLike(host, test);
        const shown = (): string | undefined => ids.find((id) => host.Layers?.isVisible(id));
        const found = shown();
        if (found) return found;
        const theme = themeWith(host, ids);
        if (theme && (await visitTheme(stage, theme))) return until(shown);
    }
    return null;
}

/** The example of a step that only needs such a layer on the map. */
export function showing(...tests: readonly LayerTest[]): (stage: Stage) => Promise<boolean> {
    return async (stage) => (await showLayerLike(stage, ...tests)) !== null;
}

/** The example of a step that needs these layers together. `false`: no theme shows them all. */
export function showingAll(read: () => readonly string[]): (stage: Stage) => Promise<boolean> {
    return async (stage) => {
        const ids = read();
        const isThere = (): boolean => ids.every((id) => stage.host.Layers?.isVisible(id));
        if (isThere()) return true;
        const theme = themeWithAll(stage.host, ids);
        if (!theme || !(await visitTheme(stage, theme))) return false;
        return (await stage.until(isThere)) !== null;
    };
}
