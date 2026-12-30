/*!
 * @geoleaf-plugins/timeline — Features that carry their date
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * A layer whose features appear and go: a filter names those of the step. On clusters a filter would
 * leave the counts wrong; their source is fed the features of the step instead.
 */

import { isUnknownRecord } from "@geoleaf/host-runtime";
import type { AxisStep } from "./axis.js";
import type { FeatureTime } from "./declaration.js";
import type { EngineLayer } from "./engine.js";
import {
    axisPeriods,
    comparedFilter,
    isFeatureShown,
    listedFilter,
    readFeatureDates,
    type FeatureDates,
    type FilterExpression,
} from "./feature-dates.js";
import {
    engineMap,
    filterLayer,
    isLayerOn,
    layerEntry,
    subLayers,
    type HeldFeature,
} from "./host.js";
import type { PlaneContent } from "./plane.js";
import type { Period } from "./time-value.js";
import { Track, type Complain } from "./track.js";

/** Replaces this plugin's own filter where the core has composed it with the others. */
function swapFilter(filter: unknown, from: string, to: FilterExpression): unknown {
    if (JSON.stringify(filter) === from) return to;
    if (!Array.isArray(filter) || filter[0] !== "all") return filter;
    return filter.map((part: unknown, i) => (i === 0 ? part : swapFilter(part, from, to)));
}

interface Fed {
    readonly whole: readonly HeldFeature[];
    readonly part: readonly HeldFeature[];
}

const isSameList = (a: readonly HeldFeature[], b: readonly HeldFeature[]): boolean =>
    a.length === b.length && a[0] === b[0] && a.at(-1) === b.at(-1);

function isCollection(data: unknown): data is { features: HeldFeature[] } {
    return isUnknownRecord(data) && Array.isArray(data["features"]);
}

/** Features by date. */
export class FeatureTrack extends Track {
    override readonly isSameShape = false;
    private read: { from: unknown; dates: FeatureDates } | null = null;
    private current: FilterExpression | null = null;
    private fed: Fed | null = null;
    private known: { step: AxisStep; filter: FilterExpression } | null = null;

    /**
     * @param id - The layer's id.
     * @param declaration - What it declares.
     * @param complain - Says what does not read.
     */
    constructor(
        id: string,
        private readonly declaration: FeatureTime,
        private readonly complain: Complain
    ) {
        super(id);
    }

    isOn(): boolean {
        return isLayerOn(this.id);
    }

    periods(): readonly Period[] {
        if (this.declaration.dates.length > 0) return this.declaration.dates.map((d) => d.period);
        const dates = this.dates();
        return dates ? axisPeriods(dates) : [];
    }

    /** The dates of the features, read once per collection; `null` for tiles. */
    private dates(): FeatureDates | null {
        const entry = layerEntry(this.id);
        if (!entry || entry.isVectorTile) {
            if (entry && this.declaration.dates.length === 0) {
                this.complain(this.id, "time.dates is missing: tiles do not say which dates exist");
            }
            return null;
        }
        const features = entry.features ?? [];
        if (this.read?.from !== features) {
            this.read = { from: features, dates: readFeatureDates(features, this.declaration) };
            const { count, property, example } = this.read.dates.unreadable;
            if (count > 0) {
                const why = example === "" ? "is empty" : `reads ${JSON.stringify(example)}`;
                this.complain(this.id, `${count} feature(s) not shown: "${property}" ${why}`);
            }
        }
        return this.read.dates;
    }

    private filterAt(step: AxisStep): FilterExpression {
        if (this.known?.step === step) return this.known.filter;
        const dates = this.dates();
        const filter = dates
            ? listedFilter(this.declaration, dates, step)
            : comparedFilter(this.declaration, step);
        this.known = { step, filter };
        return filter;
    }

    stateAt(step: AxisStep): string {
        return JSON.stringify(this.filterAt(step));
    }

    override refresh(): void {
        this.known = null;
        if (this.read !== null && this.read.from !== layerEntry(this.id)?.features) {
            this.shown = null;
        }
        const live = this.liveFeed();
        // The core has fed the source again — a filter, new data: that is the whole now.
        if (live && this.fed && !isSameList(live, this.fed.part)) {
            this.fed = null;
            this.shown = null;
        }
    }

    layers(): readonly string[] {
        return subLayers(this.id);
    }

    /** The source of a clustered layer, or `null`. */
    private clustered(): { id: string; spec: Record<string, unknown> } | null {
        const map = engineMap();
        for (const id of this.sources()) {
            const spec = map?.getSource(id)?.serialize?.();
            if (spec?.["cluster"] === true) return { id, spec };
        }
        return null;
    }

    private liveFeed(): readonly HeldFeature[] | null {
        const data = this.clustered()?.spec["data"];
        return isCollection(data) ? data.features : null;
    }

    private partAt(step: AxisStep): Fed {
        const whole = this.fed?.whole ?? this.liveFeed() ?? [];
        const dates = this.dates();
        const part = dates
            ? whole.filter((f) => isFeatureShown(this.declaration, dates, step, f.properties))
            : whole;
        return { whole, part };
    }

    protected draw(step: AxisStep): void {
        const clusters = this.clustered();
        if (clusters) {
            this.fed = this.partAt(step);
            engineMap()
                ?.getSource(clusters.id)
                ?.setData?.({ type: "FeatureCollection", features: [...this.fed.part] });
            return;
        }
        this.current = this.filterAt(step);
        filterLayer(this.id, this.current);
    }

    planeAt(step: AxisStep): PlaneContent {
        const layers = this.layers();
        const clusters = this.clustered();
        if (clusters) {
            const data = { type: "FeatureCollection", features: this.partAt(step).part };
            return {
                layers,
                sources: { [clusters.id]: { ...clusters.spec, data } },
                change: () => ({}),
            };
        }
        const from = JSON.stringify(this.current);
        const to = this.filterAt(step);
        return {
            layers,
            sources: {},
            change: (layer: EngineLayer) => ({ filter: swapFilter(layer.filter, from, to) }),
        };
    }

    release(): void {
        const clusters = this.clustered();
        if (clusters && this.fed) {
            engineMap()
                ?.getSource(clusters.id)
                ?.setData?.({ type: "FeatureCollection", features: [...this.fed.whole] });
        }
        if (this.current) filterLayer(this.id, null);
        this.shown = this.current = this.fed = null;
    }
}
