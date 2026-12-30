/*!
 * @geoleaf-plugins/timeline — One column per date
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Areas that stay while their value changes: one property per date, and one name — `as` — that the
 * style, the legend, the card and the table read. While the date moves, only the style is told which
 * column to read; once it rests, the value of the date is written under that name, so that everything
 * that reads the layer follows, and nothing has to know of the timeline.
 */

import { stateAt, type AxisStep } from "./axis.js";
import { ColumnStyle } from "./column-style.js";
import type { ColumnTime } from "./declaration.js";
import type { EngineLayer } from "./engine.js";
import { engineMap, isLayerOn, layerEntry, subLayers, writeFeatures } from "./host.js";
import type { PlaneContent } from "./plane.js";
import type { Period } from "./time-value.js";
import { Track, type Complain } from "./track.js";

/** The value of a column, or `null` — no date, no value. */
function valueOf(properties: Readonly<Record<string, unknown>> | null, column: string | null) {
    return column === null ? null : (properties?.[column] ?? null);
}

/** Values by date. */
export class ColumnTrack extends Track {
    private readonly states: readonly Period[];
    private readonly style: ColumnStyle;
    /** The features as last read, and the column written into them at rest. */
    private known: unknown = null;
    private written: string | null = null;

    /**
     * @param id - The layer's id.
     * @param declaration - Its columns.
     * @param complain - Says which column no feature carries.
     */
    constructor(
        id: string,
        private readonly declaration: ColumnTime,
        private readonly complain: Complain
    ) {
        super(id);
        this.style = new ColumnStyle(declaration.as);
        this.states = declaration.columns.map((c) => c.period);
    }

    isOn(): boolean {
        return isLayerOn(this.id) && (layerEntry(this.id)?.features?.length ?? 0) > 0;
    }

    periods(): readonly Period[] {
        return this.states;
    }

    private columnAt(step: AxisStep): string | null {
        const { columns, hold: isHeld } = this.declaration;
        return columns[stateAt(this.states, step, isHeld)]?.column ?? null;
    }

    stateAt(step: AxisStep): string {
        return this.columnAt(step) ?? "";
    }

    private engineLayers(): EngineLayer[] {
        const map = engineMap();
        return this.layers().flatMap((id) => map?.getLayer(id)?.serialize() ?? []);
    }

    override refresh(): void {
        if (this.shown !== null && this.engineLayers().some((l) => this.style.isFresh(l))) {
            this.shown = null;
        }
        const features = layerEntry(this.id)?.features;
        if (features === this.known) return;
        this.known = features;
        this.written = this.shown = null;
        const absent = this.declaration.columns.find(
            ({ column }) => !features?.some((f) => f.properties && column in f.properties)
        );
        if (absent && features && features.length > 0) {
            this.complain(
                this.id,
                `no feature carries "${absent.column}", said for ${absent.text}`
            );
        }
    }

    protected draw(step: AxisStep): void {
        const map = engineMap();
        if (!map) return;
        const column = this.columnAt(step);
        for (const layer of this.engineLayers()) this.style.draw(map, layer, column);
    }

    override rest(step: AxisStep): void {
        const state = this.stateAt(step);
        const features = layerEntry(this.id)?.features;
        if (state === this.written || !features) return;
        this.written = state;
        writeFeatures(
            this.id,
            features.map((feature) => {
                const properties = { ...feature.properties };
                this.complete(properties, step);
                return { ...feature, properties };
            })
        );
        this.known = layerEntry(this.id)?.features;
    }

    override complete(properties: Record<string, unknown>, step: AxisStep): void {
        properties[this.declaration.as] = valueOf(properties, this.columnAt(step));
    }

    layers(): readonly string[] {
        return subLayers(this.id);
    }

    planeAt(step: AxisStep): PlaneContent {
        const column = this.columnAt(step);
        return {
            layers: this.engineLayers()
                .filter((layer) => this.style.isDated(layer))
                .map((layer) => layer.id),
            sources: {},
            change: (layer: EngineLayer) => this.style.at(layer, column),
        };
    }

    release(): void {
        const map = engineMap();
        if (map) this.style.release(map);
        this.shown = null;
    }
}
