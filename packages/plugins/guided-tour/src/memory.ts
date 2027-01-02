/*!
 * @geoleaf-plugins/guided-tour — What the device remembers
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The answer given at the first visit and the chapters seen, for the whole site; and, for the time
 * of a reload, the tour that was running.
 *
 * Storage may be refused (private browsing, a policy): every access is guarded, and the tour then
 * asks once per page load.
 */
import { isUnknownRecord } from "@geoleaf/host-runtime";

const ANSWER_KEY = "gl-guided-tour";
const RESUME_KEY = "gl-guided-tour-resume";

/** What is kept between two visits. */
interface Memory {
    /** The question was answered, or the tour opened another way. */
    readonly hasAnswered: boolean;
    /** Ids of the chapters followed to their end. */
    readonly seen: readonly string[];
}

/** What a reload needs to go on. */
export interface ResumePoint {
    /** The profile the tour ran on: what was noted of it means nothing on another. */
    readonly profile: string;
    /** The chapters still to follow, the current one first. */
    readonly chapters: readonly string[];
    /** The step shown, as `<sub-tutorial>.<step>`. */
    readonly step: string;
    /** What the tour puts back at its end. */
    readonly before: unknown;
}

function read(storage: () => Storage, key: string): Record<string, unknown> | undefined {
    try {
        const kept: unknown = JSON.parse(storage().getItem(key) ?? "null");
        return isUnknownRecord(kept) ? kept : undefined;
    } catch {
        return undefined;
    }
}

function write(storage: () => Storage, key: string, value: object | null): void {
    try {
        if (value === null) storage().removeItem(key);
        else storage().setItem(key, JSON.stringify(value));
    } catch {
        // Refused or full: the question comes back at the next visit, nothing else is lost.
    }
}

const local = (): Storage => localStorage;
const session = (): Storage => sessionStorage;
const texts = (value: unknown): string[] =>
    Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];

/** What this device remembers of the tour. */
export function readMemory(): Memory {
    const kept = read(local, ANSWER_KEY);
    return { hasAnswered: kept?.["hasAnswered"] === true, seen: texts(kept?.["seen"]) };
}

/** Keeps the answer: the question does not come back, whatever it was. */
export function keepAnswer(): void {
    write(local, ANSWER_KEY, { ...readMemory(), hasAnswered: true });
}

/** Marks a chapter as seen. */
export function keepSeen(chapter: string): void {
    const seen = new Set(readMemory().seen).add(chapter);
    write(local, ANSWER_KEY, { hasAnswered: true, seen: [...seen] });
}

/**
 * Erases all of it: this plugin's part of "forget this device".
 *
 * An erasure the browser refuses is thrown, so that the host's report says what stayed; the other storage
 *   is emptied all the same.
 */
export function forgetMemory(): void {
    try {
        localStorage.removeItem(ANSWER_KEY);
    } finally {
        sessionStorage.removeItem(RESUME_KEY);
    }
}

/** Notes where the tour is, for a reload; `null` once it is over. */
export function noteResumePoint(point: ResumePoint | null): void {
    write(session, RESUME_KEY, point);
}

/** The tour a reload interrupted, or `null`. */
export function readResumePoint(): ResumePoint | null {
    const kept = read(session, RESUME_KEY);
    const { profile, step } = kept ?? {};
    const chapters = texts(kept?.["chapters"]);
    if (typeof profile !== "string" || typeof step !== "string" || chapters.length === 0) {
        return null;
    }
    return { profile, step, chapters, before: kept?.["before"] };
}
