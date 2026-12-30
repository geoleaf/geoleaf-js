/*!
 * @geoleaf-plugins/timeline — Images by date
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Images whose address holds the date: a WMS with its `TIME`, tiles by year, one picture per date.
 * An image layer and the basemap on screen work alike; only how each is found and hidden differs.
 */

import { stateAt, type AxisStep } from "./axis.js";
import type { AddressTime } from "./declaration.js";
import type { EngineLayer, EngineSource } from "./engine.js";
import { basemaps, engineMap, isLayerOn, layerEntry, muteLayer, subLayers } from "./host.js";
import { addressAt, addressesOf, holdsDate } from "./image-address.js";
import type { PlaneContent } from "./plane.js";
import type { Period } from "./time-value.js";
import { Track, type Complain } from "./track.js";

/** The engine layer of the basemap, as the core names it. */
export const BASEMAP_LAYER = "__geoleaf_basemap_layer__";
/** The engine source of the basemap, as the core names it. */
export const BASEMAP_SOURCE = "__geoleaf_basemap__";

/** Images by date. */
abstract class ImageTrack extends Track {
    private readonly states: readonly Period[];

    /**
     * @param id - The id of the layer, or of the basemap.
     * @param declaration - Its dates and where they go.
     * @param complain - Says that the address has no place for a date.
     */
    constructor(
        id: string,
        protected readonly declaration: AddressTime,
        private readonly complain: Complain
    ) {
        super(id);
        this.states = declaration.dates.map((d) => d.period);
    }

    /** The addresses as declared; `null` until they are known. */
    protected abstract template(): readonly string[] | null;

    /** Hides or shows the images, for a date that has none. */
    protected abstract mute(isMuted: boolean): void;

    periods(): readonly Period[] {
        return this.states;
    }

    stateAt(step: AxisStep): string {
        const index = stateAt(this.states, step, this.declaration.hold);
        return this.declaration.dates[index]?.text ?? "";
    }

    private addressesAt(step: AxisStep): string[] {
        const { param } = this.declaration;
        const template = this.template() ?? [];
        if (param === null && !template.some(holdsDate)) {
            this.complain(this.id, "the address holds no {time}, and time.param is missing");
        }
        return template.map((url) => addressAt(url, this.stateAt(step), param));
    }

    private source(): { id: string; live: EngineSource } | null {
        const [id] = this.sources();
        const live = id === undefined ? undefined : engineMap()?.getSource(id);
        return id !== undefined && live ? { id, live } : null;
    }

    protected draw(step: AxisStep): void {
        const isBlank = this.stateAt(step) === "";
        this.mute(isBlank);
        const source = this.source();
        const [first, ...others] = isBlank ? [] : this.addressesAt(step);
        if (!source || first === undefined) return;
        if (source.live.setTiles) source.live.setTiles([first, ...others]);
        else source.live.updateImage?.({ url: first });
    }

    planeAt(step: AxisStep): PlaneContent | null {
        const source = this.source();
        const spec = source?.live.serialize?.();
        if (!source || !spec || this.stateAt(step) === "") return null;
        const urls = this.addressesAt(step);
        const at = Array.isArray(spec["tiles"]) ? { tiles: urls } : { url: urls[0] };
        return {
            layers: this.layers(),
            sources: { [source.id]: { ...spec, ...at } },
            change: (layer: EngineLayer) => ({
                layout: { ...layer.layout, visibility: "visible" },
            }),
        };
    }

    release(): void {
        this.mute(false);
        this.shown = null;
    }
}

/** A layer of images by date. */
export class ImageLayerTrack extends ImageTrack {
    isOn(): boolean {
        return isLayerOn(this.id);
    }

    layers(): readonly string[] {
        return subLayers(this.id);
    }

    protected template(): readonly string[] | null {
        return layerEntry(this.id)?.rasterTemplate ?? null;
    }

    protected mute(isMuted: boolean): void {
        muteLayer(this.id, isMuted);
    }
}

/** A basemap by date. */
export class BasemapTrack extends ImageTrack {
    private addresses: readonly string[] | null = null;
    private isAsked = false;

    isOn(): boolean {
        if (basemaps().getActiveKey?.() !== this.id) return false;
        if (!this.isAsked) this.ask();
        return this.addresses !== null && this.layers().length > 0;
    }

    /** Asks the core for the address as declared; the axis is built again once it is known. */
    private ask(): void {
        this.isAsked = true;
        void basemaps()
            .resolveSource?.(this.id)
            .then((source) => {
                this.addresses = addressesOf(source ?? undefined);
                this.onKnown?.();
            });
    }

    /** Called once the address is known. */
    onKnown: (() => void) | null = null;

    override refresh(): void {
        // Another basemap may have been drawn meanwhile: the source is a new one.
        const live = addressesOf(engineMap()?.getSource(BASEMAP_SOURCE)?.serialize?.());
        if (live.join() !== this.drawn) this.shown = null;
    }

    private drawn = "";

    protected override draw(step: AxisStep): void {
        super.draw(step);
        this.drawn = addressesOf(engineMap()?.getSource(BASEMAP_SOURCE)?.serialize?.()).join();
    }

    layers(): readonly string[] {
        return engineMap()?.getLayer(BASEMAP_LAYER) ? [BASEMAP_LAYER] : [];
    }

    protected template(): readonly string[] | null {
        return this.addresses;
    }

    // A map keeps a basemap: a date without one shows the last drawn.
    protected mute(): void {}
}
