/*!
 * @geoleaf-plugins/timeline — The timeline
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The one date of the map: which it is, how to reach another, and playback. The bar and the public
 * API ask here and draw what they are told; neither knows the layers.
 */

import { Log } from "@geoleaf/host-runtime";
import {
    WHOLE,
    buildAxis,
    readStride,
    stepIndexAt,
    type AxisRefusal,
    type AxisSettings,
    type AxisStep,
} from "./axis.js";
import { Clock } from "./clock.js";
import { getPluginConfig, type PluginConfig } from "./config.js";
import { activeProfile, engineMap } from "./host.js";
import { tracksOf } from "./profile-tracks.js";
import { readTime, type Period } from "./time-value.js";
import type { Track } from "./track.js";
import { Transition } from "./transition.js";

/** What the timeline shows, for the bar and the public API. */
export interface TimelineState {
    readonly steps: readonly AxisStep[];
    /** How the axis is cut, and between which dates. */
    readonly axis: AxisSettings;
    /** Whether the profile lets a visitor change the axis in the bar. */
    readonly hasSettings: boolean;
    /** Whether the bar tells what is past from what is forecast. */
    readonly hasNow: boolean;
    /** The index of the date shown; `-1` without an axis. */
    readonly index: number;
    readonly isPlaying: boolean;
    readonly speed: number;
    /** Whether playback starts again after the last date. */
    readonly isLooping: boolean;
    /** Waiting for a source to draw the next date. */
    readonly isWaiting: boolean;
}

/** Below this wait, saying that the map is loading would only flicker. */
const SAY_WAIT_MS = 400;
/** How long the date must stay before the features are brought to it. */
const REST_MS = 300;

function periodsOf(tracks: readonly Track[]): Period[] {
    return tracks.flatMap((track) => [...track.periods()]);
}

/** The timeline of the active profile. */
export class Timeline {
    private config: PluginConfig = getPluginConfig();
    private profile: unknown = null;
    private tracks: Track[] = [];
    private steps: readonly AxisStep[] = [];
    private axis: AxisSettings = WHOLE;
    private axisKey = "";
    private onKey = "";
    private index = -1;
    private isWaiting = false;
    private isLooping = false;
    private hasMoved = false;
    /** The moment last shown, kept while no dated layer is: a theme hides them all to show its own. */
    private leftAt: number | undefined;
    private isDrawing = false;
    private ahead: Transition | null = null;
    private current: Transition | null = null;
    private turn = 0;
    private restTimer: ReturnType<typeof setTimeout> | undefined;
    private clock: Clock;
    private readonly said = new Set<string>();

    /**
     * @param onChange - Called at every change of state.
     * @param onMissing - Called once per layer, at the first date nothing came for.
     */
    constructor(
        private readonly onChange: (state: TimelineState) => void,
        private readonly onMissing: (layerId: string, step: AxisStep) => void = () => undefined
    ) {
        this.clock = this.newClock();
    }

    private newClock(): Clock {
        return new Clock(this.config.stepSeconds * 1000, {
            advance: () => this.advance(),
            changed: () => {
                if (!this.clock.isPlaying) this.dropAhead();
                this.restSoon();
                this.tell();
            },
        });
    }

    /** What is shown now. */
    get state(): TimelineState {
        return {
            steps: this.steps,
            axis: this.axis,
            hasSettings: this.config.showSettings,
            hasNow: this.config.showNow,
            index: this.index,
            isPlaying: this.clock.isPlaying,
            speed: this.clock.speed,
            isLooping: this.isLooping,
            isWaiting: this.isWaiting,
        };
    }

    private tell(): void {
        this.onChange(this.state);
    }

    private readonly complain = (id: string, message: string): boolean => {
        const line = `[GeoLeaf.Timeline] "${id}": ${message}`;
        if (this.said.has(line)) return false;
        this.said.add(line);
        Log.warn(line);
        return true;
    };

    /**
     * Follows the map: a layer loaded, switched on or off, filtered, another basemap. The date shown
     * stays; what it means for the layers is drawn again.
     *
     * @param isForced - Whether what is drawn ahead no longer holds: a filter or a style changed.
     */
    sync(isForced = false): void {
        // Writing a layer's features announces it: that echo is ours.
        if (this.isDrawing) return;
        const profile = activeProfile();
        if (profile !== this.profile) this.open(profile);
        if (!this.config.enabled || this.tracks.length === 0) return;
        for (const track of this.tracks) track.refresh();
        const on = this.on();
        const key = on.map((track) => track.id).join("\n");
        const isSame = key === this.onKey && !on.some((track) => track.isStale);
        // Most events change nothing here: a fade under way goes on.
        if (isSame && !isForced) return;
        this.onKey = key;
        this.interrupt();
        this.readAxis(on);
        this.drawOrPark(on);
        this.restSoon();
        this.tell();
    }

    /** Draws the date shown; without one, every dated layer waits. */
    private drawOrPark(on: readonly Track[]): void {
        const step = this.steps[this.index];
        if (step) this.drawNow(on, step);
        else for (const track of this.tracks) track.park();
    }

    private open(profile: Readonly<Record<string, unknown>> | null): void {
        this.close();
        this.profile = profile;
        this.config = getPluginConfig();
        this.isLooping = this.config.loop;
        this.clock = this.newClock();
        if (!profile || !this.config.enabled) return;
        this.axis = this.declaredAxis();
        this.tracks = tracksOf(profile, this.complain, () => this.sync());
        for (const track of this.tracks) track.park();
    }

    /** The axis of the profile; what does not read is said, and left out. */
    private declaredAxis(): AxisSettings {
        const { step, start, end } = this.config;
        const isStep = step === null || readStride(step) !== null;
        if (!isStep) {
            this.complain("modules.timeline.step", "is not a duration such as P1Y, P1M or P1D");
        }
        const readable = (name: string, date: string | number | null) => {
            if (date === null || readTime(date)) return date;
            this.complain(`modules.timeline.${name}`, "is not a date");
            return null;
        };
        return {
            step: isStep ? step : null,
            start: readable("start", start),
            end: readable("end", end),
        };
    }

    /** Gives every layer back, and forgets the profile. */
    close(): void {
        this.clock.pause();
        clearTimeout(this.restTimer);
        this.interrupt();
        for (const track of this.tracks) track.release();
        this.tracks = [];
        this.steps = [];
        this.axisKey = this.onKey = "";
        this.axis = WHOLE;
        this.index = -1;
        this.hasMoved = false;
        this.leftAt = undefined;
        this.profile = null;
        this.said.clear();
    }

    private on(): Track[] {
        return this.tracks.filter((track) => track.isOn());
    }

    /** The steps of the layers shown; what keeps the settings from holding is said. */
    private stepsFor(on: readonly Track[]): readonly AxisStep[] {
        const periods = periodsOf(on);
        let axis = buildAxis(periods, this.axis);
        if (!axis.ok && (axis.reason === "outside" || axis.reason === "reversed")) {
            // The layers of a theme may hold no date there: a bar over all of theirs beats none.
            this.complain("axis", "no date between start and end: every date is shown");
            axis = buildAxis(periods, { ...this.axis, start: null, end: null });
        }
        if (!axis.ok && axis.reason === "too-many") {
            this.complain(
                "axis",
                `${axis.count} dates or more: set a regular modules.timeline.step`
            );
        }
        return axis.ok ? axis.steps : [];
    }

    private readAxis(on: readonly Track[]): void {
        const instant = this.steps[this.index]?.start ?? this.leftAt;
        this.leftAt = instant;
        const steps = this.stepsFor(on);
        const key = steps.map((s) => s.start).join();
        if (key !== this.axisKey) {
            this.axisKey = key;
            this.steps = steps;
        }
        if (this.steps.length === 0) this.index = -1;
        else if (this.hasMoved && instant !== undefined) {
            this.index = stepIndexAt(this.steps, instant);
        } else this.index = this.firstIndex();
    }

    /**
     * Cuts the axis another way, or between other dates. The date shown stays when it is still there.
     *
     * @param change - What changes; `null` gives a setting back to the data.
     * @returns Why it cannot be, and then nothing changes; `null` once done.
     */
    setAxis(change: Partial<AxisSettings>): AxisRefusal | null {
        const axis = { ...this.axis, ...change };
        const outcome = buildAxis(periodsOf(this.on()), axis);
        if (!outcome.ok) return outcome.reason;
        this.pause();
        this.axis = axis;
        this.sync(true);
        return null;
    }

    /** Gives the axis of the profile back. */
    resetAxis(): void {
        this.pause();
        this.axis = this.declaredAxis();
        this.sync(true);
    }

    private firstIndex(): number {
        const { initialDate } = this.config;
        if (initialDate === "first") return 0;
        if (initialDate === "last") return this.steps.length - 1;
        const period = readTime(initialDate);
        if (period) return stepIndexAt(this.steps, period.start);
        this.complain("modules.timeline.initialDate", "is neither first, last nor a date");
        return 0;
    }

    /** Draws a step on the layers themselves, without a fade. */
    private drawNow(tracks: readonly Track[], step: AxisStep): void {
        this.draw(() => {
            for (const track of tracks) track.apply(step);
        });
    }

    /** Changes the layers: what they announce meanwhile is our own echo. */
    private draw<T>(change: () => T): T {
        this.isDrawing = true;
        try {
            return change();
        } finally {
            this.isDrawing = false;
        }
    }

    private restSoon(): void {
        clearTimeout(this.restTimer);
        if (this.clock.isPlaying) return;
        this.restTimer = setTimeout(() => {
            const step = this.steps[this.index];
            // A move under way ends by asking again.
            if (!step || this.current) return;
            this.draw(() => {
                for (const track of this.on()) track.rest(step);
            });
        }, REST_MS);
    }

    /**
     * Completes the properties of a feature the user points at, before anyone reads them.
     *
     * @param id - Its layer.
     * @param properties - Its properties, changed in place.
     */
    complete(id: string, properties: Record<string, unknown>): void {
        const step = this.steps[this.index];
        if (step)
            for (const track of this.on()) if (track.id === id) track.complete(properties, step);
    }

    private dropAhead(): void {
        this.ahead?.end();
        this.ahead = null;
    }

    private interrupt(): void {
        this.turn++;
        this.current?.end();
        this.current = null;
        this.isWaiting = false;
        this.dropAhead();
    }

    /**
     * Shows a date at once, as the cursor passes over it.
     *
     * @param index - Its index.
     */
    scrubTo(index: number): void {
        const step = this.steps[index];
        if (!step || (index === this.index && !this.current)) return;
        this.interrupt();
        this.hasMoved = true;
        this.index = index;
        this.drawNow(this.on(), step);
        this.restSoon();
        this.tell();
    }

    /**
     * Goes to a date, with a fade.
     *
     * @param index - Its index.
     * @returns `false` when there is no such date, or when another move took over.
     */
    async goTo(index: number): Promise<boolean> {
        const step = this.steps[index];
        const map = engineMap();
        if (!step || !map) return false;
        if (index === this.index && !this.current) return true;
        const prepared = this.ahead?.step === step ? this.ahead : null;
        this.ahead = prepared ? null : this.ahead;
        this.interrupt();
        const turn = this.turn;
        this.hasMoved = true;
        const { maxWaitSeconds } = this.config;
        const move = prepared ?? new Transition(map, this.on(), step, maxWaitSeconds * 1000);
        this.current = move;
        const timer = setTimeout(() => this.wait(true), SAY_WAIT_MS);
        const { late, missing } = await move.ready;
        clearTimeout(timer);
        if (turn !== this.turn) return false;
        this.isWaiting = false;
        for (const id of late) this.complain(id, "still loading: shown as it is");
        for (const id of missing) {
            if (this.complain(id, "nothing came for a date")) this.onMissing(id, step);
        }
        this.index = index;
        this.tell();
        await move.fade(this.fadeMs());
        if (turn !== this.turn) return false;
        await this.draw(() => move.settle());
        if (turn !== this.turn) return false;
        this.current = null;
        this.restSoon();
        return true;
    }

    private wait(isWaiting: boolean): void {
        this.isWaiting = isWaiting;
        this.tell();
    }

    private fadeMs(): number {
        if (globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return 0;
        const whole = this.config.fadeSeconds * 1000;
        return this.clock.isPlaying ? Math.min(whole, this.clock.interval / 2) : whole;
    }

    private nextIndex(): number {
        if (this.index + 1 < this.steps.length) return this.index + 1;
        return this.isLooping ? 0 : -1;
    }

    private async advance(): Promise<boolean> {
        const next = this.nextIndex();
        if (next < 0) return false;
        // Overtaken — a layer switched on meanwhile —, playback goes on from the date shown.
        if (await this.goTo(next)) this.prepare();
        return true;
    }

    /** Draws the next date ahead, while this one is read. */
    private prepare(): void {
        const step = this.steps[this.nextIndex()];
        const map = engineMap();
        if (!step || !map || !this.clock.isPlaying) return;
        this.ahead = new Transition(map, this.on(), step, this.config.maxWaitSeconds * 1000);
    }

    /**
     * Goes a number of dates forward, or back.
     *
     * @param count - How many; negative goes back.
     */
    stepBy(count: number): void {
        const last = this.steps.length - 1;
        void this.goTo(Math.min(last, Math.max(0, this.index + count)));
    }

    /** Plays from the date shown; from the first when the last one is. */
    play(): boolean {
        if (this.steps.length < 2) return false;
        if (this.clock.isPlaying) return true;
        const isAtEnd = this.index === this.steps.length - 1;
        this.clock.play();
        if (isAtEnd) void this.goTo(0);
        else this.prepare();
        return true;
    }

    /** Stops on the date shown. */
    pause(): void {
        this.clock.pause();
    }

    /**
     * Sets the speed.
     *
     * @param speed - 1, 2, 3 or 4.
     */
    setSpeed(speed: number): void {
        this.clock.setSpeed(speed);
    }

    /**
     * Starts again after the last date, or stops there. Playback goes on.
     *
     * @param isLooping - Whether it starts again.
     */
    setLoop(isLooping: boolean): void {
        if (isLooping === this.isLooping) return;
        this.isLooping = isLooping;
        // On the last date, what comes next is no longer the same.
        if (this.index === this.steps.length - 1 && !this.current) {
            this.dropAhead();
            this.prepare();
        }
        this.tell();
    }
}
