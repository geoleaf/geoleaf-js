/*!
 * @geoleaf-plugins/spatial-join — The points of a layer the map has not loaded
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Keeps, for a while, what the core read of a layer that is not on the map.
 *
 * A join runs again at every write of its contours, and the points did not move for all that:
 * asking the source each time would download the whole collection once per edited contour. One
 * read serves the runs that follow it, and those that start while it is in progress.
 *
 * It ends — and the next run asks the source again — as soon as the points layer is built or
 * written on the map ({@link DeclaredPoints.forget}), when a host asks for a run by hand, when
 * the read fails, and after five minutes: a change made at the source by someone else gives no
 * event, so the age is the only thing that can end it.
 */

import type { FeatureLike } from "./engine/pack.js";

/** How long a read may serve the runs that follow it, in milliseconds. */
const MAX_AGE_MS = 5 * 60_000;

/** One read, in progress or done, and the timer that ends it. */
interface KeptRead {
    features: Promise<FeatureLike[]>;
    timer: ReturnType<typeof setTimeout>;
}

/** The reads kept, by layer. */
export class DeclaredPoints {
    private readonly _kept = new Map<string, KeptRead>();

    /**
     * The features of a layer: those of the read kept, or of a new one.
     *
     * @param layerId - The points layer.
     * @param ask - Reads the layer through the core.
     * @returns The features. A rejected read is not kept.
     * @example
     * const points = await kept.read("sites", () => layers.readDeclared("sites"));
     */
    read(layerId: string, ask: () => Promise<FeatureLike[]>): Promise<FeatureLike[]> {
        const known = this._kept.get(layerId);
        if (known) return known.features;
        const features = ask();
        const timer = setTimeout(() => this.forget(layerId), MAX_AGE_MS);
        this._kept.set(layerId, { features, timer });
        features.catch(() => {
            // Only its own entry: a newer read may have taken the place.
            if (this._kept.get(layerId)?.features === features) this.forget(layerId);
        });
        return features;
    }

    /**
     * Drops what is kept of a layer: the next run asks the source.
     *
     * @param layerId - The layer, one that nothing is kept of included.
     * @example
     * kept.forget("sites");
     */
    forget(layerId: string): void {
        clearTimeout(this._kept.get(layerId)?.timer);
        this._kept.delete(layerId);
    }

    /**
     * Drops everything: the plugin stops.
     *
     * @example
     * kept.clear();
     */
    clear(): void {
        for (const layerId of [...this._kept.keys()]) this.forget(layerId);
    }
}
