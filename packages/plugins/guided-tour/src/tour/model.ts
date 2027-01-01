/*!
 * @geoleaf-plugins/guided-tour — What a tour is made of
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The shape of a sub-tutorial. The engine knows none of them: each one says which module it is
 * about, and what it needs on screen.
 */
import type { LangLoaders } from "@geoleaf/host-runtime";
import type { Scene } from "./scene.js";
import type { Stage } from "./stage.js";

/** The chapters, in the order the list shows them. */
export const CHAPTERS = [
    "essentials",
    "map",
    "profiles",
    "themes",
    "find",
    "cards",
    "routes",
    "relief",
    "table",
    "tools",
    "time",
    "share",
    "settings",
] as const;

/** The id of a chapter. */
type ChapterId = (typeof CHAPTERS)[number];

/** The chapter « Start » follows. */
export const FIRST_CHAPTER: ChapterId = "essentials";

/**
 * One step: what the drop points at, and what is done before.
 *
 * Its texts are `guided-tour.<sub-tutorial>.<step>.title` and `.text`.
 */
export interface TourStep {
    readonly id: string;
    /** A function of the interface, whose button is shown. */
    readonly fn?: string;
    /** A function whose content is open during the step. */
    readonly opens?: string;
    /** A mark inside what is open, see `marks.ts`. Without it, the button of `fn`. */
    readonly mark?: string;
    /** The gesture is made on the map itself. */
    readonly isOnMap?: boolean;
    /** Whether the step has something to show. Read when the chapter starts. */
    isOffered?(scene: Scene): boolean;
    /** Plays an example first. `false`: there is none here, the step is left out. */
    play?(stage: Stage): Promise<boolean>;
    /** Plays an example inside what the step opens, once it is open. Same answer as `play`. */
    playInside?(stage: Stage): Promise<boolean>;
    /** The step explains its example, and is left out without it. Else the text stands alone. */
    readonly needsExample?: boolean;
    /** Texts of a profile, in place of the keys. */
    readonly texts?: { readonly title: string; readonly text: string };
}

/** The sub-tutorial of one module. */
export interface TourPart {
    /** The id of the module: a capability, a plugin, or a part of the interface. */
    readonly id: string;
    readonly chapter: ChapterId;
    /** For the steps without a function: the module must be there and switched on. */
    readonly module?: string;
    readonly steps: readonly TourStep[];
    /** Its texts, one file per language, fetched when the chapter starts. */
    readonly langs?: LangLoaders;
}

/** A chapter with what it shows on the open map. */
export interface PlannedChapter {
    readonly id: ChapterId;
    readonly steps: readonly PlannedStep[];
    readonly parts: readonly TourPart[];
}

/** A step and the sub-tutorial it comes from. */
export interface PlannedStep {
    readonly part: TourPart;
    readonly step: TourStep;
}
