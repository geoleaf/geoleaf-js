/*!
 * @geoleaf-plugins/timeline — Public API facade
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Façade only: exposes the plugin's public surface (INV-FACADE). Methods are thin wrappers that
 * delegate to internal modules — no logic here.
 */

import {
    goToDate,
    pause,
    play,
    readAxis,
    readDates,
    readState,
    setAxis,
    setLoop,
    setSpeed,
    type TimelineSnapshot,
} from "./timeline-api.js";
import type { AxisSettings } from "./axis.js";

/**
 * Builds the object mounted on `GeoLeaf.Timeline`.
 */
export function buildPublicApi() {
    return {
        /**
         * What the timeline shows now.
         *
         * @returns The date, its place, how many there are, whether it plays, the speed, and whether it loops.
         * @example
         * GeoLeaf.Timeline.getState();
         * // → { date: "2010", index: 2, count: 4, isPlaying: false, speed: 1, isLooping: false }
         */
        getState(): TimelineSnapshot {
            return readState();
        },

        /**
         * The dates of the timeline: those of every dated layer switched on.
         *
         * @returns The dates in order, in ISO 8601 at the precision they were declared with.
         */
        getDates(): string[] {
            return readDates();
        },

        /**
         * How the timeline is cut, and between which dates.
         *
         * @returns `step`, `start` and `end`; `null` for what follows the data.
         */
        getAxis(): AxisSettings {
            return readAxis();
        },

        /**
         * Cuts the timeline another way, or between other dates. Playback stops; the date shown
         * stays when it is still there.
         *
         * @param axis - What changes: `step`, an ISO 8601 duration of one unit (`"P1D"`, `"P1W"`,
         *   `"P1M"`, `"P3M"`, `"P6M"`, `"P1Y"`); `start` and `end`, two dates, both included,
         *   which may be written from now (`"now-P7D"`). `null` gives a setting back to the data.
         * @returns `false` when a setting does not read, when no date falls between the bounds, or
         *   when there would be too many; nothing changes then.
         * @example
         * GeoLeaf.Timeline.setAxis({ step: "P3M", start: "2016", end: "2020-06" }); // → true
         */
        setAxis(axis: Partial<AxisSettings>): boolean {
            return setAxis(axis);
        },

        /**
         * Goes to the date that holds a moment, with the profile's fade. Playback stops.
         *
         * @param date - A date as a profile writes it: `"2010"`, `"2010-03"`, `"2010-03-05"`, a
         *   date and time, a year as a number, or a date from now (`"now"`, `"now-P7D"`).
         * @returns `true` once it is shown; `false` when it is not a date, when no dated layer is
         *   on the map, or when another move took over.
         * @example
         * await GeoLeaf.Timeline.goTo("2010"); // → true
         */
        goTo(date: string | number): Promise<boolean> {
            return goToDate(date);
        },

        /**
         * Plays from the date shown, or from the first when the last one is shown.
         *
         * @returns `false` when there are not two dates to play.
         */
        play(): boolean {
            return play();
        },

        /** Stops playing, on the date shown. */
        pause(): void {
            pause();
        },

        /**
         * Sets the speed of playback.
         *
         * @param speed - 1, 2, 3 or 4; anything else is ignored.
         */
        setSpeed(speed: number): void {
            setSpeed(speed);
        },

        /**
         * Starts again from the first date after the last, or stops on the last. Playback goes on;
         * `modules.timeline.loop` says how a visit starts.
         *
         * @param isLooping - Whether it starts again; anything but `true` stops on the last date.
         */
        setLoop(isLooping: boolean): void {
            setLoop(isLooping === true);
        },
    };
}
