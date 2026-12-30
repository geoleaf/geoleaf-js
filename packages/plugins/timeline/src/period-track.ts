/*!
 * @geoleaf-plugins/timeline — A layer for one period
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * A whole layer that stands for one date or one period: a photograph of 1950, a plan in force for
 * five years. Out of its period, an image layer is muted — its tiles do not load — and a layer of
 * features is filtered to nothing, which its labels follow. The legend follows both.
 */

import { isShownAt, type AxisStep } from "./axis.js";
import type { LayerTime } from "./declaration.js";
import type { EngineLayer } from "./engine.js";
import { filterLayer, isLayerOn, layerEntry, muteLayer, muteLegend, subLayers } from "./host.js";
import type { PlaneContent } from "./plane.js";
import type { Period } from "./time-value.js";
import { Track } from "./track.js";

const NOTHING = ["==", ["literal", 0], 1];
const HIDDEN = JSON.stringify(NOTHING);

/** The filter without this plugin's own. */
function without(filter: unknown): unknown {
    if (JSON.stringify(filter) === HIDDEN) return ["literal", true];
    if (!Array.isArray(filter) || filter[0] !== "all") return filter;
    return filter.map((part: unknown, i) => (i === 0 ? part : without(part)));
}

/** A layer shown for its period. */
export class PeriodTrack extends Track {
    /**
     * @param id - The layer's id.
     * @param declaration - Its period.
     * @param isImage - Whether it is an image or tiles of images.
     */
    constructor(
        id: string,
        private readonly declaration: LayerTime,
        private readonly isImage: boolean
    ) {
        super(id);
    }

    isOn(): boolean {
        return isLayerOn(this.id);
    }

    periods(): readonly Period[] {
        return [this.declaration.period];
    }

    stateAt(step: AxisStep): string {
        return isShownAt(this.declaration.period, step, this.declaration.cumulative) ? "on" : "off";
    }

    override park(): void {
        if (this.isImage && layerEntry(this.id) === null) muteLayer(this.id, true);
    }

    protected draw(step: AxisStep): void {
        const isShown = this.stateAt(step) === "on";
        if (this.isImage) muteLayer(this.id, !isShown);
        else filterLayer(this.id, isShown ? null : NOTHING);
        muteLegend(this.id, !isShown);
    }

    layers(): readonly string[] {
        return subLayers(this.id);
    }

    planeAt(step: AxisStep): PlaneContent | null {
        if (this.stateAt(step) === "off") return null;
        return {
            layers: this.layers(),
            sources: {},
            change: (layer: EngineLayer) =>
                this.isImage
                    ? { layout: { ...layer.layout, visibility: "visible" } }
                    : { filter: without(layer.filter) },
        };
    }

    release(): void {
        if (this.isImage) muteLayer(this.id, false);
        else filterLayer(this.id, null);
        muteLegend(this.id, false);
        this.shown = null;
    }
}
