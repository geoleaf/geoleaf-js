/*!
 * @geoleaf-plugins/guided-tour — The steps a profile writes itself
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Applies `modules.guided-tour.steps`: a profile names a function of the interface, and takes its
 * steps away, puts one of its own in their place, adds one after them, or opens the short chapter
 * with it: what the map is about, before how it is used. Its texts are in the one
 * language of the profile, and are drawn as text: markup in them is dropped.
 */
import { coreConfigGet, isUnknownRecord, Log, stripMarkup } from "@geoleaf/host-runtime";
import {
    CHAPTERS,
    FIRST_CHAPTER,
    type PlannedChapter,
    type TourPart,
    type TourStep,
} from "./model.js";

/** What an entry does with the steps of its function. */
const ACTIONS = ["replace", "add", "remove", "open"] as const;
/** Where a function no sub-tutorial speaks about goes, such as one of the host application. */
const OWN_CHAPTER = "tools";
/** A bubble is read at a glance. */
const LONGEST = { title: 80, text: 400 };

interface ProfileStep {
    readonly fn: string;
    readonly action: (typeof ACTIONS)[number];
    readonly chapter: PlannedChapter["id"];
    /** Absent for a step taken away. */
    readonly step?: TourStep;
}

const isOneOf = <T extends string>(list: readonly T[], value: unknown): value is T =>
    list.some((item) => item === value);

function readText(value: unknown, longest: number): string {
    return typeof value === "string" ? stripMarkup(value).trim().slice(0, longest) : "";
}

function readTexts(entry: Record<string, unknown>): NonNullable<TourStep["texts"]> | null {
    const title = readText(entry["title"], LONGEST.title);
    const text = readText(entry["text"], LONGEST.text);
    return title === "" || text === "" ? null : { title, text };
}

/** Reads one entry; a string says what is wrong with it. */
function readEntry(entry: unknown, index: number): ProfileStep | string {
    if (!isUnknownRecord(entry)) return "not an object";
    const { function: fn, action = "replace", chapter = OWN_CHAPTER } = entry;
    if (typeof fn !== "string" || fn === "") return "`function` is missing";
    if (!isOneOf(ACTIONS, action)) return `\`action\` is none of ${ACTIONS.join(", ")}`;
    if (!isOneOf(CHAPTERS, chapter)) return "`chapter` is not one of the tour";
    if (action === "remove") return { fn, action, chapter };
    const texts = readTexts(entry);
    if (texts === null) return "`title` and `text` are both needed";
    return { fn, action, chapter, step: { id: `profile-${index + 1}`, fn, texts } };
}

function readEntries(): ProfileStep[] {
    const written = coreConfigGet<unknown>("modules.guided-tour.steps", []);
    return (Array.isArray(written) ? written : [written]).flatMap((entry, index) => {
        const read = readEntry(entry, index);
        if (typeof read !== "string") return [read];
        Log.warn(`[guided-tour] steps[${index}] ignored: ${read}.`);
        return [];
    });
}

const isAbout = (fn: string, step: TourStep): boolean => step.fn === fn || step.opens === fn;

/** Puts `step` where the steps about the function were, or takes them away. */
function replaceIn(part: TourPart, { fn, step }: ProfileStep): TourPart {
    const first = part.steps.findIndex((own) => isAbout(fn, own));
    if (first < 0) return part;
    const steps = part.steps.flatMap((own, index) => {
        if (!isAbout(fn, own)) return [own];
        return index === first && step ? [step] : [];
    });
    return { ...part, steps };
}

/** Adds the step after those about its function, outside the short chapter. */
function addTo(parts: readonly TourPart[], { fn, step, chapter }: ProfileStep): TourPart[] {
    if (!step) return [...parts];
    const home = parts.find(
        (part) => part.chapter !== FIRST_CHAPTER && part.steps.some((own) => isAbout(fn, own))
    );
    if (!home) return [...parts, { id: step.id, chapter, steps: [step] }];
    const at = home.steps.map((own) => isAbout(fn, own)).lastIndexOf(true) + 1;
    const steps = [...home.steps.slice(0, at), step, ...home.steps.slice(at)];
    return parts.map((part) => (part === home ? { ...part, steps } : part));
}

/** Puts the step at the head of the short chapter. */
function openWith(parts: readonly TourPart[], { step }: ProfileStep): TourPart[] {
    if (!step) return [...parts];
    return [{ id: step.id, chapter: FIRST_CHAPTER, steps: [step] }, ...parts];
}

/**
 * The sub-tutorials of the open profile.
 *
 * @param parts - Those of the plugin.
 * @returns The same, with what the profile changes.
 */
export function withProfileSteps(parts: readonly TourPart[]): readonly TourPart[] {
    return readEntries().reduce<readonly TourPart[]>((current, entry) => {
        if (entry.action === "open") return openWith(current, entry);
        const isKnown = current.some(({ steps }) => steps.some((own) => isAbout(entry.fn, own)));
        // Nothing to replace: the host application wrote the function, and its step is added.
        if (entry.action === "add" || (entry.step && !isKnown)) return addTo(current, entry);
        return current.map((part) => replaceIn(part, entry));
    }, parts);
}
