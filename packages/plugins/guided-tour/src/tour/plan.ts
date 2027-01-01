/*!
 * @geoleaf-plugins/guided-tour — The chapters of the open map
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Which chapters, and which steps of each, the open map has to show. A step whose function is not
 * drawn leaves; a sub-tutorial without a step too, then the chapter it was alone in.
 */
import { PARTS } from "../parts/index.js";
import {
    CHAPTERS,
    type PlannedChapter,
    type PlannedStep,
    type TourPart,
    type TourStep,
} from "./model.js";
import { withProfileSteps } from "./profile-steps.js";
import { readScene, type Scene } from "./scene.js";

function isOffered(step: TourStep, module: string | undefined, scene: Scene): boolean {
    const functions = [step.fn, step.opens].filter((fn) => fn !== undefined);
    if (!functions.every((fn) => scene.hasFunction(fn))) return false;
    // A function drawn proves its module, fetched or not: many plugins wait for the first press.
    if (functions.length === 0 && module !== undefined && !scene.hasModule(module)) return false;
    return step.isOffered?.(scene) ?? true;
}

function stepsOf(part: TourPart, scene: Scene): PlannedStep[] {
    return part.steps
        .filter((step) => isOffered(step, part.module, scene))
        .map((step) => ({ part, step }));
}

/** Every chapter that has something to show, in order. */
export function planChapters(): PlannedChapter[] {
    const scene = readScene();
    const all = withProfileSteps(PARTS);
    const planned: PlannedChapter[] = [];
    for (const id of CHAPTERS) {
        const steps = all
            .filter(({ chapter }) => chapter === id)
            .flatMap((part) => stepsOf(part, scene));
        const parts = [...new Set(steps.map(({ part }) => part))];
        if (steps.length > 0) planned.push({ id, steps, parts });
    }
    return planned;
}

/** The name of a step for the outside: `<sub-tutorial>.<step>`. */
export function stepName({ part, step }: PlannedStep): string {
    return `${part.id}.${step.id}`;
}
