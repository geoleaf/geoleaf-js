/*!
 * @geoleaf-plugins/guided-tour — The tour, fetched when it is asked for
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The door to the tour itself: the page loads it at the first visit or when someone asks for it,
 * and nothing of it otherwise.
 */
import { getUINotifications, Log, tLabel } from "@geoleaf/host-runtime";
import { hasTargetedArrival } from "./arrival.js";
import { getPluginConfig } from "./config.js";
import { readMemory, readResumePoint } from "./memory.js";

type TourModule = typeof import("./tour/tour.js");

let tour: TourModule | null = null;

async function load(): Promise<TourModule | null> {
    try {
        tour ??= await import("./tour/tour.js");
        return tour;
    } catch (error) {
        Log.warn("[guided-tour] the tour could not be fetched.", error);
        return null;
    }
}

/** Runs an action of the tour for someone who asked for it: a failure is said. */
async function run(action: (module: TourModule) => Promise<boolean>): Promise<boolean> {
    if (!getPluginConfig().enabled) return false;
    const module = await load();
    if (module) return action(module);
    getUINotifications()?.error(tLabel("guided-tour.error.load"));
    return false;
}

/** Opens the list of chapters. */
export function openSummary(): Promise<boolean> {
    return run((module) => module.openSummary());
}

/** Follows one chapter, several, or every one that has something to show. */
export function followChapters(chapters?: string | readonly string[]): Promise<boolean> {
    const ids = typeof chapters === "string" ? [chapters] : chapters;
    return run((module) => module.follow(ids));
}

/** The chapters that have something to show on the open map. */
export async function listChapters(): Promise<{ id: string; label: string; isSeen: boolean }[]> {
    if (!getPluginConfig().enabled) return [];
    return (await load())?.listChapters() ?? [];
}

/** Ends the running tour, and puts back what it changed. */
export async function stopTour(): Promise<void> {
    await tour?.stop("stopped");
}

/** Whether a tour runs. */
export function isTourRunning(): boolean {
    return tour?.isRunning() ?? false;
}

/** At the start of the application: the tour a reload interrupted, else the question, once. */
async function onReady(): Promise<void> {
    if (!getPluginConfig().enabled) return;
    const point = readResumePoint();
    if (point) await (await load())?.resume(point);
    else if (!hasTargetedArrival() && !readMemory().hasAnswered)
        await (await load())?.openWelcome();
}

const READY = "geoleaf:app:ready";
const onAppReady = (): void => void onReady();

/** Waits for the application: each one the page starts, should it start several in turn. */
export function watchStart(): void {
    document.addEventListener(READY, onAppReady);
}

/** Takes everything down with the application. */
export function destroyTour(): void {
    tour?.destroy();
}
