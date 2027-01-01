/*!
 * @geoleaf-plugins/guided-tour — The tour
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The course of a tour: the question, the chapters one after the other, the list in between, and the
 * map put back at the end.
 */
import { registerLang, tLabel } from "@geoleaf/host-runtime";
import { keepAnswer, keepSeen, noteResumePoint, readMemory, type ResumePoint } from "../memory.js";
import { noteState, profileId, isNoted, restoreState, watchView, type Before } from "./before.js";
import { playChapter, type ChapterRun } from "./chapter-run.js";
import { LANGS } from "./lang/index.js";
import { FIRST_CHAPTER, type PlannedChapter } from "./model.js";
import { planChapters, stepName } from "./plan.js";
import { askChapter, askWelcome, type ListedChapter } from "./windows.js";

type EndReason = "finished" | "quit" | "stopped";

let run: ChapterRun | null = null;
let openWindow: { close(): void } | null = null;
/** Why the running tour was asked to end from outside; `null` when it was not. */
let stopReason: "stopped" | null = null;
let over: Promise<unknown> = Promise.resolve();

const texts = (): Promise<void> => registerLang("guided-tour.ui", LANGS);

function emit(type: string, detail: object): void {
    document.dispatchEvent(new CustomEvent(type, { detail }));
}

function labelOf(chapter: string): string {
    return tLabel(`guided-tour.chapter.${chapter}`);
}

/** Escape leaves the tour before it closes anything else. A window opened over it goes first. */
function onKeyDown(e: KeyboardEvent): void {
    if (e.key !== "Escape" || !run || document.querySelector('[aria-modal="true"]')) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    run.quit();
}

function noteStep(before: Before, chapters: readonly PlannedChapter[], step: string): void {
    const ids = chapters.map(({ id }) => id);
    noteResumePoint({ profile: profileId(), chapters: ids, step, before });
}

/** Plays chapters in a row, then puts the map back. */
async function play(
    chapters: readonly PlannedChapter[],
    before: Before,
    from?: string
): Promise<EndReason> {
    const ids = chapters.map(({ id }) => id);
    // A chapter with nothing to show in the end changes nothing; all of them: nobody followed any.
    let end: EndReason = "quit";
    const view = watchView(before);
    window.addEventListener("keydown", onKeyDown, { capture: true });
    emit("geoleaf:guided-tour:started", { chapters: ids });
    for (const [i, chapter] of chapters.entries()) {
        const left = chapters.slice(i);
        run = playChapter(
            chapter,
            {
                isFollowed: left.length > 1,
                onPlay: view.note,
                onStep(step, rank, count) {
                    noteStep(before, left, stepName(step));
                    emit("geoleaf:guided-tour:step", {
                        chapter: chapter.id,
                        step: stepName(step),
                        rank,
                        count,
                    });
                },
            },
            i === 0 ? from : undefined
        );
        const chapterEnd = await run.ended;
        if (chapterEnd !== "empty") end = chapterEnd;
        if (chapterEnd === "finished") keepSeen(chapter.id);
        if (chapterEnd === "quit" || stopReason) break;
    }
    run = null;
    window.removeEventListener("keydown", onKeyDown, { capture: true });
    view.stop();
    await restoreState(before);
    noteResumePoint(null);
    const reason = stopReason ?? end;
    stopReason = null;
    emit("geoleaf:guided-tour:ended", { chapters: ids, reason });
    return reason;
}

/** Plays chapters, then shows the list again when they were followed to their end. */
async function course(
    chapters: readonly PlannedChapter[],
    before = noteState(),
    from?: string
): Promise<void> {
    if ((await play(chapters, before, from)) === "finished") await openSummary();
}

function start(next: Promise<void>): void {
    over = next;
}

/** Whether a tour runs. */
export function isRunning(): boolean {
    return run !== null;
}

/** The chapters the open map has something for. */
export async function listChapters(): Promise<ListedChapter[]> {
    await texts();
    const seen = new Set(readMemory().seen);
    return planChapters().map(({ id, steps }) => ({
        id,
        label: labelOf(id),
        count: steps.length,
        isSeen: seen.has(id),
    }));
}

/**
 * Follows chapters; every one of them when none is named.
 *
 * @returns `false` when none of them has anything to show here.
 */
export async function follow(ids?: readonly string[]): Promise<boolean> {
    await stop("stopped");
    await texts();
    const planned = planChapters();
    const chosen = ids ? planned.filter(({ id }) => ids.includes(id)) : planned;
    if (chosen.length === 0) return false;
    keepAnswer();
    start(course(chosen));
    return true;
}

/** Opens the list of chapters. */
export async function openSummary(): Promise<boolean> {
    await stop("stopped");
    keepAnswer();
    const chapters = await listChapters();
    if (chapters.length === 0) return false;
    openWindow?.close();
    const window_ = askChapter(chapters);
    openWindow = window_;
    void window_.answer.then(async (ids) => {
        if (openWindow === window_) openWindow = null;
        if (ids && ids.length > 0) await follow(ids);
    });
    return true;
}

/** Asks the question of the first visit. */
export async function openWelcome(): Promise<void> {
    await texts();
    if (planChapters().length === 0) return;
    const window_ = askWelcome();
    openWindow = window_;
    const answer = await window_.answer;
    if (openWindow === window_) openWindow = null;
    if (answer === null) return;
    keepAnswer();
    if (answer === "chapters") await openSummary();
    else if (answer === "start" && !(await follow([FIRST_CHAPTER]))) await openSummary();
}

/** Goes on after a reload: a change of language, of profile, or a plain refresh. */
export async function resume(point: ResumePoint): Promise<void> {
    await texts();
    const planned = planChapters();
    const chosen = planned.filter(({ id }) => point.chapters.includes(id));
    const isSameProfile = point.profile === profileId();
    const before = isSameProfile && isNoted(point.before) ? point.before : noteState();
    if (chosen.length === 0) {
        noteResumePoint(null);
        await openSummary();
    } else start(course(chosen, before, point.step));
}

/** Ends the running tour. Settles once the map is put back. */
export async function stop(reason: "stopped"): Promise<void> {
    if (!run) return;
    stopReason = reason;
    run.quit();
    await over;
}

/** Takes everything down with the application: there is no map left to put back. */
export function destroy(): void {
    openWindow?.close();
    openWindow = null;
    void stop("stopped");
}
