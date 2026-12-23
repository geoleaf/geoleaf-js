/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * The loader's hand-over of a `plugin:` layer to the loader that plugin registered
 * (`GeoLeaf.plugins.registerLayerLoader`). Kept out of `single-layer.ts`, which is at the
 * file-size ceiling. The core stays plugin-agnostic: the lookup is by id, never by name.
 */

import type { LoaderDependencies } from "./loader-types.js";
import type { PluginLayerData } from "../../api/api-types.js";
import { warnJoinNotApplied } from "./layer-enrichment.js";

/** What loading a layer resolves to. */
interface LoadedPluginLayer {
    id: string;
    label: string;
    featureCount: number;
}

/** The layer being served, and how to load it as a layer of the core once its features are read. */
interface PluginLayerRequest {
    layerId: string;
    layerLabel: string;
    /** Loads the definition through the ordinary path — store, style, legend, themes. */
    loadOwn(def: Record<string, unknown>): Promise<LoadedPluginLayer>;
}

/** A plugin loader's answer that carries features, as opposed to the id of a layer it drew. */
function isPluginLayerData(out: unknown): out is PluginLayerData {
    return typeof out === "object" && out !== null && "data" in out;
}

/**
 * Plugin-backed layers being loaded, by layer id. The boot and the start theme both ask for a
 * layer the theme shows, and until the first load lands nothing says it is on its way: the
 * second request joins the first instead of reading the file again.
 */
const _loads = new Map<string, Promise<LoadedPluginLayer>>();

/**
 * Loads a plugin-backed layer (e.g. flatgeobuf) through the loader its plugin registered.
 *
 * A loader that hands back FEATURES sends the layer on through the ordinary path, with those
 * features in place of a fetch: the layer is then a layer like any other. A loader that hands
 * back a layer id drew the layer by itself: the result carries that id and no feature, and the
 * layer is in no store.
 *
 * @param deps - The loader's dependencies; the plugin registry is read through them.
 * @param pluginId - The `plugin` field of the layer definition.
 * @param def - The layer definition, handed to the plugin as is (it carries `_profileId`).
 * @param request - The layer's id and label, and the ordinary load to continue with.
 * @returns The loaded layer; a request for a layer already being loaded joins that load. The
 *   promise REJECTS when no loader is registered for `pluginId` or when the loader fails — as an
 *   ordinary layer whose data cannot be fetched does: every caller reports it the same way, and
 *   the layer manager leaves the toggle off. A 0-feature placeholder made the failure look like
 *   a success.
 */
export function dispatchPluginLayer(
    deps: LoaderDependencies | null,
    pluginId: string,
    def: Record<string, unknown>,
    request: PluginLayerRequest
): Promise<LoadedPluginLayer> {
    const inFlight = _loads.get(request.layerId);
    if (inFlight) return inFlight;
    const load = loadThroughPlugin(deps, pluginId, def, request).finally(() => {
        _loads.delete(request.layerId);
    });
    _loads.set(request.layerId, load);
    return load;
}

async function loadThroughPlugin(
    deps: LoaderDependencies | null,
    pluginId: string,
    def: Record<string, unknown>,
    { layerId, layerLabel, loadOwn }: PluginLayerRequest
): Promise<LoadedPluginLayer> {
    // Resolution is SYNCHRONOUS, yet a lazily-registered plugin has not run its
    // `registerLayerLoader()` yet: without this prerequisite, a `plugin:` layer of a lazy
    // plugin always fails. The seam loads the plugin when a resolver exists for this id, and
    // does nothing otherwise.
    await deps?.ensurePluginLoaded?.(pluginId);
    const loader = deps?.getPluginLayerLoader?.(pluginId);
    if (!loader) {
        throw new Error(
            `[GeoLeaf.GeoJSON] Layer "${layerId}" declares plugin "${pluginId}" but no loader is registered.`
        );
    }
    const out = await loader({ ...def });
    if (isPluginLayerData(out)) {
        const own: Record<string, unknown> = { ...def };
        delete own.plugin;
        own._cachedData = out.data;
        return loadOwn(own);
    }
    warnJoinNotApplied(def, layerId, "plugin");
    return { id: out || layerId, label: layerLabel, featureCount: 0 };
}
