/*!
 * @geoleaf-plugins/guided-tour — One chapter, step by step
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Plays the steps of a chapter: opens what the step shows, finds the thing it points at, draws the
 * bubble. A thing that cannot be found takes its step with it, and the rank counts what is left.
 */
import { registerLang, tLabel } from "@geoleaf/host-runtime";
import { hostMap } from "./host-view.js";
import { findMark } from "./marks.js";
import type { PlannedChapter, PlannedStep, TourPart, TourStep } from "./model.js";
import { stepName } from "./plan.js";
import type { Box } from "./placement.js";
import { createStage, waitFor, type Stage, type StageControl } from "./stage.js";
import { boxesOf, createStepView, type StepText, type Target } from "./step-view.js";

/** How a chapter ended: its last step passed, the user left, or nothing could be shown. */
type ChapterEnd = "finished" | "quit" | "empty";

/** One chapter being played. */
export interface ChapterRun {
    /** Settles once the chapter is over and its examples are taken back. */
    readonly ended: Promise<ChapterEnd>;
    quit(): void;
}

/** What the player tells. */
interface ChapterEvents {
    /** Whether more chapters follow: the last button then says « Next ». */
    readonly isFollowed: boolean;
    /** Called before the map is changed for an example. */
    onPlay(): void;
    onStep(step: PlannedStep, rank: number, count: number): void;
}

/** A mark may come with a panel that is still sliding in. */
const MARK_TIMEOUT = 6000;
/** How often a step looks again for what it shows, when the interface is drawn again under it. */
const MAX_RETRIES = 3;

/** The map, without what the panels cover. */
function mapRegion(): Box | null {
    const map = hostMap()?.getContainer().getBoundingClientRect();
    if (!map) return null;
    let { left, right, bottom } = map;
    for (const box of boxesOf(".gl-shell__pane")) {
        const isOnSide = box.height > map.height * 0.7;
        if (isOnSide && box.x <= map.left + 1) left = Math.max(left, box.x + box.width);
        else if (isOnSide) right = Math.min(right, box.x);
        else if (box.y + box.height >= map.bottom - 1) bottom = Math.min(bottom, box.y);
    }
    const width = right - left;
    const height = bottom - map.top;
    return width > 0 && height > 0 ? { x: left, y: map.top, width, height } : null;
}

/** Where a step points, once its example and its panel are there. */
function locate(
    { mark, fn, isOnMap }: TourStep,
    control: StageControl,
    isOver: () => boolean
): Promise<Target | null> | Target | null {
    if (mark !== undefined) return waitFor(() => findMark(mark), isOver, MARK_TIMEOUT);
    if (isOnMap) return mapRegion() && mapRegion;
    return fn === undefined ? null : control.reveal(fn);
}

async function loadTexts(parts: readonly TourPart[]): Promise<void> {
    await Promise.all(
        parts.map(async ({ id, langs }) => {
            if (langs) await registerLang(`guided-tour.${id}`, langs);
        })
    );
}

function textOf({ part, step }: PlannedStep): { title: string; text: string } {
    const key = `guided-tour.${part.id}.${step.id}`;
    return step.texts ?? { title: tLabel(`${key}.title`), text: tLabel(`${key}.text`) };
}

/** Whether its text came: without a network, the file of a language may be missing. */
function hasText(planned: PlannedStep): boolean {
    return !textOf(planned).title.startsWith("guided-tour.");
}

/** Plays one example of a step. `false`: it could not be, and the step is nothing without it. */
async function playExample(
    example: TourStep["play"],
    { needsExample }: TourStep,
    stage: Stage
): Promise<boolean> {
    return !example || (await example(stage)) || !needsExample;
}

/**
 * Plays a chapter.
 *
 * @param chapter - The chapter and its steps.
 * @param events - Who to tell.
 * @param from - The step to start at, by its name: after a reload.
 * @returns The chapter being played.
 */
export function playChapter(
    chapter: PlannedChapter,
    events: ChapterEvents,
    from?: string
): ChapterRun {
    const steps = [...chapter.steps];
    let index = Math.max(
        0,
        steps.findIndex((planned) => stepName(planned) === from)
    );
    // Each move takes a number, and waits for the one before to give up: two of them never drive the
    // interface together.
    let move = 0;
    let busy: Promise<unknown> = Promise.resolve();
    let current: TourPart | null = null;
    let retries = 0;
    // A step shown again because the interface was drawn under it is not a new one.
    let told: PlannedStep | null = null;
    let settle: (end: ChapterEnd) => void = () => undefined;
    const ended = new Promise<ChapterEnd>((resolve) => (settle = resolve));
    const control = createStage();

    const view = createStepView(
        {
            next: () => go(index + 1, 1),
            previous: () => go(index - 1, -1),
            quit: () => quit(),
        },
        () => {
            retries += 1;
            if (retries <= MAX_RETRIES) go(index, 1, true);
        }
    );

    const finish = async (end: ChapterEnd): Promise<void> => {
        view.destroy();
        control.hide();
        control.closeBut(undefined);
        await control.leave();
        settle(end);
    };
    function quit(): void {
        move += 1;
        view.clear();
        busy = busy.then(() => finish("quit"));
    }

    /** Takes the example back, unless the step goes on with it. */
    const settleFor = async ({ part, step }: PlannedStep): Promise<void> => {
        const isSameExample =
            current === part && Boolean(step.needsExample || step.play || step.playInside);
        if (!isSameExample) await control.leave();
        current = part;
    };

    /** What the step points at; `null` when it has nothing to show here. */
    const arrive = async (
        { part, step }: PlannedStep,
        isOver: () => boolean
    ): Promise<Target | null> => {
        control.hide();
        if (step.opens === undefined) control.closeBut(undefined);
        if (!hasText({ part, step })) return null;
        const stage = control.stageFor(isOver);
        if (step.play || step.playInside) events.onPlay();
        if (!(await playExample(step.play, step, stage)) || isOver()) return null;
        if (step.opens !== undefined && !(await control.open(step.opens, isOver))) return null;
        if (!(await playExample(step.playInside, step, stage))) return null;
        return locate(step, control, isOver);
    };

    const textFor = (planned: PlannedStep): StepText => ({
        ...textOf(planned),
        rank: index + 1,
        count: steps.length,
        isLast: index === steps.length - 1 && !events.isFollowed,
    });

    /** Shows a step, or the next one in the same direction when it has nothing to show. */
    const travel = async (to: number, direction: 1 | -1, mine: number): Promise<void> => {
        const isOver = (): boolean => mine !== move;
        index = to;
        while (!isOver()) {
            const planned = steps[index];
            if (!planned) return finish(steps.length > 0 ? "finished" : "empty");
            await settleFor(planned);
            const target = await arrive(planned, isOver);
            if (isOver()) return;
            if (target) {
                view.show(textFor(planned), target);
                if (told !== planned) events.onStep(planned, index + 1, steps.length);
                told = planned;
                return;
            }
            steps.splice(index, 1);
            if (direction < 0 && index > 0) index -= 1;
        }
    };

    function go(to: number, direction: 1 | -1, isAgain = false): void {
        if (to < 0) return;
        const mine = ++move;
        if (!isAgain) {
            retries = 0;
            told = null;
        }
        view.clear();
        busy = busy.then(() => travel(to, direction, mine));
    }

    void loadTexts(chapter.parts).then(() => go(index, 1));
    return { ended, quit };
}
