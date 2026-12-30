/*!
 * @geoleaf-plugins/timeline — From one date to the next
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * One change of date, in four moves: draw the next date on the second plane, unseen; wait for it;
 * fade; then bring the layers themselves to that date underneath, and take the plane away. The layers
 * and the plane change hands in one frame, so that nothing blinks.
 */

import type { AxisStep } from "./axis.js";
import { watchFailures, whenLoaded, type EngineMap } from "./engine.js";
import { cutTransition, drawAt, fadesOf, remaining, restore, type Fade } from "./fade.js";
import { Plane } from "./plane.js";
import type { Track } from "./track.js";

interface Leaving extends Fade {
    readonly isSameShape: boolean;
    /** The next date draws nothing of this layer: it fades out alone. */
    readonly isAlone: boolean;
}

/** The dated layers the next date did not come for, by their ids. */
interface Unready {
    /** Still loading after the longest wait. */
    readonly late: readonly string[];
    /** Refused, or missing on the server. */
    readonly missing: readonly string[];
}

/** Above this time between two images, a fade is cut short: it would only look broken. */
const SLOW_FRAME_MS = 120;
const SLOW_FRAMES = 4;

/** A change of date under way. */
export class Transition {
    private readonly plane: Plane;
    private readonly tracks: readonly Track[];
    /** The engine layers of each track that leave: those the plane replaces, or all of them. */
    private readonly replaced = new Map<Track, readonly string[]>();
    private readonly alone = new Set<Track>();
    private leaving: Leaving[] = [];
    private readonly abort = new AbortController();

    /** Settles once the next date is drawn unseen; gives the layers that did not come. */
    readonly ready: Promise<Unready>;

    /**
     * Starts drawing the next date.
     *
     * @param map - The map.
     * @param tracks - The dated layers on screen.
     * @param step - The next step.
     * @param maxWaitMs - The longest wait for a source.
     */
    constructor(
        private readonly map: EngineMap,
        tracks: readonly Track[],
        readonly step: AxisStep,
        private readonly maxWaitMs: number
    ) {
        this.plane = new Plane(map);
        this.tracks = tracks.filter((track) => track.changesAt(step));
        for (const track of this.tracks) {
            const content = track.planeAt(step);
            this.replaced.set(track, content?.layers ?? track.layers());
            if (content) this.plane.add(track.ownerAt(step), content);
            else this.alone.add(track);
        }
        this.ready = this.load();
    }

    private async load(): Promise<Unready> {
        const failures = watchFailures(this.map, this.plane.ownSources);
        const late = await whenLoaded(
            this.map,
            this.plane.sources,
            this.abort.signal,
            this.maxWaitMs
        );
        const missing = failures();
        return { late: this.plane.ownersOf(late), missing: this.plane.ownersOf(missing) };
    }

    /** Whether it was given up. */
    get isOver(): boolean {
        return this.abort.signal.aborted;
    }

    /**
     * Fades from one date to the other.
     *
     * @param duration - In milliseconds; 0 changes at once.
     */
    async fade(duration: number): Promise<void> {
        this.leaving = this.tracks.flatMap((track) =>
            (this.replaced.get(track) ?? []).flatMap((id) => {
                const layer = this.map.getLayer(id)?.serialize();
                const fades = layer ? (fadesOf(layer) ?? []) : [];
                return fades.map((fade) => ({
                    ...fade,
                    isSameShape: track.isSameShape,
                    isAlone: this.alone.has(track),
                }));
            })
        );
        for (const fade of this.leaving) cutTransition(this.map, fade);
        const drawShare = (share: number): void => {
            for (const fade of this.plane.fades) drawAt(this.map, fade, share);
            for (const fade of this.leaving) {
                const left = fade.isAlone
                    ? 1 - share
                    : remaining(share, fade.level, fade.isSameShape);
                drawAt(this.map, fade, left);
            }
        };
        if (duration > 0) await this.animate(duration, drawShare);
        if (!this.isOver) drawShare(1);
    }

    private animate(duration: number, drawShare: (share: number) => void): Promise<void> {
        return new Promise((resolve) => {
            let start: number | null = null;
            let previous = 0;
            let slow = 0;
            const frame = (now: number): void => {
                if (this.isOver) return resolve();
                start ??= now;
                if (now - previous > SLOW_FRAME_MS && now !== start) slow++;
                previous = now;
                const time = Math.min(1, (now - start) / duration);
                if (time >= 1 || slow >= SLOW_FRAMES) return resolve();
                drawShare(time * time * (3 - 2 * time));
                requestAnimationFrame(frame);
            };
            requestAnimationFrame(frame);
        });
    }

    /** Brings the layers themselves to the date, under the plane, then takes it away. */
    async settle(): Promise<void> {
        if (this.isOver) return;
        for (const track of this.tracks) track.apply(this.step);
        const sources = [...new Set(this.tracks.flatMap((track) => track.sources()))];
        await whenLoaded(this.map, sources, this.abort.signal, this.maxWaitMs);
        this.end();
    }

    /** Gives it up, or ends it: the layers get their own opacity back and the plane goes. */
    end(): void {
        if (this.isOver) return;
        this.abort.abort();
        for (const fade of this.leaving) restore(this.map, fade);
        this.plane.remove();
    }
}
