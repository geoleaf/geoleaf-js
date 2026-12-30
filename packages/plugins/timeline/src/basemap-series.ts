/*!
 * @geoleaf-plugins/timeline — Basemaps for one period each
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Several basemaps that stand for one period each — aerial photographs, old maps. While one of them is
 * on screen, the timeline shows that of the date, or the nearest when none has begun; choosing a
 * basemap without a period leaves the series.
 */

import { lastIndexWhere, type AxisStep } from "./axis.js";
import type { LayerTime } from "./declaration.js";
import type { EngineLayer } from "./engine.js";
import { basemaps, engineMap } from "./host.js";
import { BASEMAP_LAYER, BASEMAP_SOURCE } from "./image-track.js";
import type { PlaneContent } from "./plane.js";
import type { Period } from "./time-value.js";
import { Track } from "./track.js";

/** One basemap of the series. */
export interface DatedBasemap {
    readonly key: string;
    readonly time: LayerTime;
}

/** The dated basemaps, as one layer. */
export class BasemapSeries extends Track {
    private readonly known = new Map<string, Record<string, unknown> | null>();
    private readonly members: readonly DatedBasemap[];

    /**
     * @param members - The basemaps, in any order.
     * @param onKnown - Called once their sources are known.
     */
    constructor(
        members: readonly DatedBasemap[],
        private readonly onKnown: () => void
    ) {
        super("basemaps");
        this.members = [...members].sort((a, b) => a.time.period.start - b.time.period.start);
    }

    private active(): string | null {
        const key = basemaps().getActiveKey?.() ?? null;
        return this.members.some((m) => m.key === key) ? key : null;
    }

    isOn(): boolean {
        if (this.active() === null) return false;
        if (this.known.size === 0) this.ask();
        return this.known.size === this.members.length;
    }

    private ask(): void {
        const pending = this.members.map(async ({ key }) => {
            const source = (await basemaps().resolveSource?.(key)) ?? null;
            return [key, source] as const;
        });
        void Promise.all(pending).then((found) => {
            if (this.known.size > 0) return;
            for (const [key, source] of found) this.known.set(key, source);
            this.onKnown();
        });
    }

    override refresh(): void {
        if (this.active() !== this.shown) this.shown = null;
    }

    periods(): readonly Period[] {
        return this.members.map((m) => m.time.period);
    }

    stateAt(step: AxisStep): string {
        const begun = lastIndexWhere(this.members, (m) => m.time.period.start < step.end);
        return this.members[Math.max(0, begun)]?.key ?? "";
    }

    override ownerAt(step: AxisStep): string {
        return this.stateAt(step);
    }

    protected draw(step: AxisStep): void {
        const key = this.stateAt(step);
        if (this.active() !== key) basemaps().setBaseLayer?.(key);
    }

    layers(): readonly string[] {
        return engineMap()?.getLayer(BASEMAP_LAYER) ? [BASEMAP_LAYER] : [];
    }

    planeAt(step: AxisStep): PlaneContent | null {
        const source = this.known.get(this.stateAt(step));
        if (!source) return null;
        return {
            layers: this.layers(),
            sources: { [BASEMAP_SOURCE]: source },
            change: (_layer: EngineLayer) => ({}),
        };
    }

    release(): void {
        this.shown = null;
    }
}
