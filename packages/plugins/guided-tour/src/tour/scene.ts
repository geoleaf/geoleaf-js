/*!
 * @geoleaf-plugins/guided-tour — What is on screen, read before choosing the steps
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * What the open map has to show, read from two sources: the functions the interface draws, which
 * already follow the profile; and the modules that show something without a button.
 */
import { capabilityAvailability, coreConfigGet } from "@geoleaf/host-runtime";
import { host, type LayerConfig, type TourHost } from "./host-view.js";

/** Says whether a layer is of the kind looked for, from its configuration. */
export type LayerTest = (layer: LayerConfig) => boolean;

/** What is there, at the moment it is read. */
export interface Scene {
    readonly host: TourHost;
    /** Whether the interface draws this function. */
    hasFunction(id: string): boolean;
    /** Whether the module is there and the profile leaves it on. */
    hasModule(id: string): boolean;
    /** Whether the map shows such a layer, or a theme on offer would. */
    canShow(test: LayerTest): boolean;
}

/** Whether the page has the plugin, fetched already or kept for its first use. */
function hasPlugin(id: string): boolean {
    return (
        host().plugins?.getAvailableModules().includes(id) === true &&
        coreConfigGet<unknown>(`modules.${id}.enabled`, true) !== false
    );
}

/** The layers of this kind the profile declares. */
export function layersLike(view: TourHost, test: LayerTest): string[] {
    return (view.Config?.getActiveProfile()?.layers ?? []).filter(test).map(({ id }) => id);
}

/** The first theme on offer that shows one of these layers. */
export function themeWith(view: TourHost, layerIds: readonly string[]): string | undefined {
    return view.ThemeSelector?.getOfferedThemes().find(({ layers }) =>
        layers?.some((layer) => layer.visible !== false && layerIds.includes(layer.id))
    )?.id;
}

/** The first theme on offer that shows all of these layers. */
export function themeWithAll(view: TourHost, layerIds: readonly string[]): string | undefined {
    return view.ThemeSelector?.getOfferedThemes().find(({ layers = [] }) =>
        layerIds.every((id) => layers.some((layer) => layer.id === id && layer.visible !== false))
    )?.id;
}

/** Reads the scene. */
export function readScene(): Scene {
    const view = host();
    const drawn = new Set(view.UI?.listFunctions().map(({ id }) => id));
    return {
        host: view,
        hasFunction: (id) => drawn.has(id),
        hasModule: (id) => capabilityAvailability(id) === "on" || hasPlugin(id),
        canShow: (test) => {
            const ids = layersLike(view, test);
            return (
                ids.some((id) => view.Layers?.isVisible(id)) || themeWith(view, ids) !== undefined
            );
        },
    };
}
