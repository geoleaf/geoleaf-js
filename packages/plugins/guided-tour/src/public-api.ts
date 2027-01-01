/*!
 * @geoleaf-plugins/guided-tour — Public API facade
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Façade only (INV-FACADE): thin wrappers over the internal modules, no logic here.
 */
import { followChapters, isTourRunning, listChapters, openSummary, stopTour } from "./on-demand.js";

/** A chapter that has something to show on the open map. */
export interface ChapterSummary {
    readonly id: string;
    /** Its title, in the language displayed. */
    readonly label: string;
    /** Whether this device followed it to its end. */
    readonly isSeen: boolean;
}

/**
 * Builds the object mounted on `GeoLeaf.GuidedTour`.
 *
 * @returns The public API.
 */
export function buildPublicApi() {
    return {
        /**
         * Follows one or several chapters, in the order of the list, then opens the list. The first
         * call fetches the tour. What the tour changes on the map is put back at its end.
         *
         * @param chapters The ids of the chapters, or one id. Without it: every chapter.
         * @returns `false` when the profile switches the tour off, when it cannot be fetched, or when
         *   none of these chapters has anything to show on the open map.
         * @example
         * ```ts
         * await GeoLeaf.GuidedTour.start("essentials");
         * ```
         */
        start(chapters?: string | readonly string[]): Promise<boolean> {
            return followChapters(chapters);
        },
        /**
         * Opens the list of chapters, as the function of the settings does.
         *
         * @returns `false` when there is nothing to show.
         */
        openSummary(): Promise<boolean> {
            return openSummary();
        },
        /**
         * The chapters that have something to show on the open map.
         *
         * @returns Their ids and titles, in order; an empty list when the tour is switched off.
         */
        listChapters(): Promise<readonly ChapterSummary[]> {
            return listChapters();
        },
        /** Ends the running tour. Resolves once the map is as it was before it. */
        stop(): Promise<void> {
            return stopTour();
        },
        /** Whether a tour is running. */
        isRunning(): boolean {
            return isTourRunning();
        },
    };
}
