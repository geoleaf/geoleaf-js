/*!
 * @geoleaf-plugins/timeline — A dated layer
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * What every dated layer answers, whatever it is made of: its dates, what it shows at a step, and how
 * to draw it there — on the layer itself, or first on the second plane.
 */

import type { AxisStep } from "./axis.js";
import { engineMap } from "./host.js";
import type { PlaneContent } from "./plane.js";
import type { Period } from "./time-value.js";

/** What a layer cannot do with its dates, for the integrator. */
export type Complain = (id: string, message: string) => void;

/** A dated layer, followed through time. */
export abstract class Track {
    /** What the layer shows now; `null` when that is no longer known. */
    protected shown: string | null = null;

    /** Whether every date draws the same shapes: a map of areas, an image. */
    readonly isSameShape: boolean = true;

    /** @param id - The layer's id, or the basemap's. */
    constructor(readonly id: string) {}

    /** Whether it is on the map and switched on. */
    abstract isOn(): boolean;

    /** The periods it brings to the axis. */
    abstract periods(): readonly Period[];

    /** What it shows at a step: two steps with the same answer draw the same thing. */
    abstract stateAt(step: AxisStep): string;

    /**
     * Which layer or basemap a message names, at a step.
     *
     * @param _step - The step.
     */
    ownerAt(_step: AxisStep): string {
        return this.id;
    }

    /** Draws a step on the layer itself. */
    protected abstract draw(step: AxisStep): void;

    /** What to draw of a step on the second plane, or `null` for nothing. */
    abstract planeAt(step: AxisStep): PlaneContent | null;

    /** The engine layers that draw it. */
    abstract layers(): readonly string[];

    /** Gives the layer back as it was without a date. */
    abstract release(): void;

    /** Reads again what may have changed since: features, a filter, a source. */
    refresh(): void {}

    /**
     * The date stays: what was left aside while it moved is done, for those who read the features.
     *
     * @param _step - The step shown.
     */
    rest(_step: AxisStep): void {}

    /**
     * Completes the properties of a feature the user points at, as they are at a step.
     *
     * @param _properties - The properties, changed in place.
     * @param _step - The step shown.
     */
    complete(_properties: Record<string, unknown>, _step: AxisStep): void {}

    /** Keeps the layer off the map until a date is known. */
    park(): void {}

    /** Whether what it shows is no longer known: it is to be drawn again. */
    get isStale(): boolean {
        return this.shown === null;
    }

    /** Whether a step differs from what the layer shows. */
    changesAt(step: AxisStep): boolean {
        return this.stateAt(step) !== this.shown;
    }

    /** Draws a step, when it differs from what the layer shows. */
    apply(step: AxisStep): void {
        const state = this.stateAt(step);
        if (state === this.shown) return;
        this.shown = state;
        this.draw(step);
    }

    /** The sources to wait for once drawn. */
    sources(): string[] {
        const map = engineMap();
        return [
            ...new Set(
                this.layers().flatMap((id) => {
                    const source = map?.getLayer(id)?.serialize().source;
                    return source === undefined ? [] : [source];
                })
            ),
        ];
    }
}
