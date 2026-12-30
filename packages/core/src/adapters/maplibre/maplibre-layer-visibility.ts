/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Whether a layer is drawn: switched on — by the user, a theme, a zoom range — and muted by no one.
 *
 * The two are kept apart on purpose. A layer that stands for one date is muted out of that date, and
 * its switch must not move: coming back to the date, it is drawn or not as the user left it.
 */
import type { MaplibreMap } from "./maplibre-adapter-types.ts";
import type { MaplibreLayerRegistry } from "./maplibre-layer-registry.js";

/** The visibility of the adapter's layers. */
export class LayerVisibility {
    /** Who keeps each layer off the map. */
    private readonly _muted: Map<string, Set<string>> = new Map();

    /**
     * @param _registry - The adapter's layer registry.
     * @param _map - Gives the underlying `maplibregl.Map`; throws before it exists.
     */
    constructor(
        private readonly _registry: MaplibreLayerRegistry,
        private readonly _map: () => MaplibreMap
    ) {}

    private _paint(id: string, isShown: boolean): void {
        const map = this._map();
        for (const subId of this._registry.getSubLayerIds(id)) {
            if (map.getLayer(subId)) {
                map.setLayoutProperty(subId, "visibility", isShown ? "visible" : "none");
            }
        }
    }

    /**
     * Switches a layer on or off.
     *
     * @param id - GeoLeaf layer id.
     * @param isOn - Whether it is switched on; a muted layer stays off the map.
     */
    set(id: string, isOn: boolean): void {
        this._paint(id, isOn && !this._muted.has(id));
        this._registry.setVisible(id, isOn);
    }

    /**
     * Mutes a layer, or lets it go — see `IMapAdapter.setLayerMuted`.
     *
     * @param id - GeoLeaf layer id; one that is not loaded yet is muted when it comes.
     * @param isMuted - `true` to mute.
     * @param owner - Who mutes.
     */
    mute(id: string, isMuted: boolean, owner: string): void {
        const owners = this._muted.get(id) ?? new Set<string>();
        if (isMuted) owners.add(owner);
        else owners.delete(owner);
        if (owners.size > 0) this._muted.set(id, owners);
        else this._muted.delete(id);
        this.refresh(id);
    }

    /**
     * Draws a layer as it stands: called once a layer is created, which may have been muted before.
     *
     * @param id - GeoLeaf layer id.
     */
    refresh(id: string): void {
        const entry = this._registry.get(id);
        if (entry) this._paint(id, entry.visible && !this._muted.has(id));
    }
}
