/*!
 * @geoleaf-plugins/timeline — The timeline on its page
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Puts the timeline on the page: it follows the map's events, draws the bar, says every change of
 * date, and stops playing when nobody watches.
 */

import {
    getUINotifications,
    hidePane,
    isPaneShown,
    registerPane,
    showPane,
    tLabel,
} from "@geoleaf/host-runtime";
import { AxisPanel } from "./axis-panel.js";
import { Bar } from "./bar.js";
import { dateText } from "./date-text.js";
import { getPluginConfig } from "./config.js";
import type { EngineMap } from "./engine.js";
import { engineMap, fromNow, layerEntry, nameOf } from "./host.js";
import { BASEMAP_SOURCE } from "./image-track.js";
import { readTime, writtenAt } from "./time-value.js";
import { Timeline, type TimelineState } from "./timeline.js";
import { stepIndexAt, type AxisRefusal, type AxisSettings, type AxisStep } from "./axis.js";

/** What the timeline shows, as the public API and `geoleaf:timeline:change` say it. */
export interface TimelineSnapshot {
    /** The date shown, in ISO 8601 at the precision it was declared with; `null` without one. */
    readonly date: string | null;
    /** Its place among the dates, from 0; `-1` without one. */
    readonly index: number;
    /** How many dates the timeline holds. */
    readonly count: number;
    /** Whether the timeline is playing. */
    readonly isPlaying: boolean;
    /** The speed: 1, 2, 3 or 4. */
    readonly speed: number;
    /** Whether playback starts again after the last date. */
    readonly isLooping: boolean;
}

const CHANGE = "geoleaf:timeline:change";

/** What draws nothing new unless a layer changed. */
const FOLLOWED = [
    "geoleaf:profile:loaded",
    "geoleaf:map:ready",
    "geoleaf:app:ready",
    "geoleaf:layer:updated",
    "geoleaf:layer:toggle",
    "geoleaf:geojson:visibility-changed",
    "geoleaf:basemap:change",
] as const;

/** What makes a date drawn ahead out of date. */
const REDRAWN = ["geoleaf:theme:applied", "geoleaf:filters:applied"] as const;

/** How long the bar outlives the last dated layer: a theme hides every layer, then shows its own. */
const GONE_MS = 300;

/** The ids of the bar and of its settings, in the interface. */
const BAR_PANE = "timeline";
const SETTINGS_PANE = "timeline-settings";

let bar: Bar | null = null;
let panel: AxisPanel | null = null;
let goneTimer: ReturnType<typeof setTimeout> | undefined;
let said = "";

function snapshot(state: TimelineState): TimelineSnapshot {
    const step = state.steps[state.index];
    return {
        date: step ? writtenAt(step) : null,
        index: state.index,
        count: state.steps.length,
        isPlaying: state.isPlaying,
        speed: state.speed,
        isLooping: state.isLooping,
    };
}

/** Tells the interface about the bar and its settings. */
function declarePanes(): void {
    const isAvailable = (): boolean => timeline.state.steps.length > 0;
    registerPane({
        id: BAR_PANE,
        labelKey: "timeline.bar",
        selector: ".gl-timeline",
        isBand: true,
        isAvailable,
        // Out of sight, a date must not go on moving.
        onClose: () => timeline.pause(),
    });
    registerPane({
        id: SETTINGS_PANE,
        labelKey: "timeline.settings",
        selector: ".gl-timeline__panel",
        isAvailable: () => isAvailable() && timeline.state.hasSettings,
    });
}

function takeAway(): void {
    hidePane(SETTINGS_PANE);
    hidePane(BAR_PANE);
    bar?.remove();
    panel?.remove();
    bar = null;
    panel = null;
}

function show(state: TimelineState): void {
    clearTimeout(goneTimer);
    if (state.steps.length === 0 && bar) goneTimer = setTimeout(() => render(state), GONE_MS);
    else render(state);
}

function render(state: TimelineState): void {
    if (state.steps.length === 0) {
        takeAway();
    } else {
        const isNew = bar === null;
        bar ??= new Bar(ACTIONS);
        panel ??= new AxisPanel(ACTIONS);
        bar.show(state);
        panel.show(state);
        // Shown once: a user who has closed it does not see it come back at every layer.
        if (isNew) {
            declarePanes();
            showPane(BAR_PANE);
        }
    }
    const { date, index, count, isPlaying } = snapshot(state);
    const detail = { date, index, count, isPlaying };
    const key = JSON.stringify(detail);
    if (key === said) return;
    said = key;
    document.dispatchEvent(new CustomEvent(CHANGE, { detail }));
}

/** An empty date would read as « nothing happened »: the page says the image is what is missing. */
function sayMissing(layerId: string, step: AxisStep): void {
    // The name comes last: it is the profile's text, and may hold a mark of its own.
    const message = tLabel("timeline.missing")
        .replace("{1}", dateText(step))
        .replace("{0}", () => nameOf(layerId));
    getUINotifications()?.warning(message);
}

const timeline = new Timeline(show, sayMissing);

const ACTIONS = {
    stepBy(count: number): void {
        timeline.pause();
        timeline.stepBy(count);
    },
    scrubTo(index: number): void {
        timeline.pause();
        timeline.scrubTo(index);
    },
    togglePlay(): void {
        if (timeline.state.isPlaying) timeline.pause();
        else timeline.play();
    },
    setSpeed: (speed: number): void => timeline.setSpeed(speed),
    toggleLoop: (): void => timeline.setLoop(!timeline.state.isLooping),
    setAxis: (change: Partial<AxisSettings>): AxisRefusal | null => timeline.setAxis(change),
    resetAxis: (): void => timeline.resetAxis(),
    openSettings(): void {
        if (isPaneShown(SETTINGS_PANE)) hidePane(SETTINGS_PANE);
        else showPane(SETTINGS_PANE);
    },
    goToNow(): void {
        timeline.pause();
        void timeline.goTo(stepIndexAt(timeline.state.steps, Date.now()));
    },
};

/**
 * What the map itself says once the layers of a profile without themes are loaded: the one word on
 * its image layers, which the core announces nowhere else.
 */
const DEFERRED_LOADED = "geoleaf:geojson:deferred-layers-loaded";
let heard: EngineMap | null = null;

/**
 * The basemap a map opens on is announced by nobody: only a later change is. Its source says when it
 * is there, once; without it, a map whose basemap alone has dates would never get its bar.
 */
function firstBasemap(event: unknown): void {
    if (typeof event !== "object" || event === null || !("sourceId" in event)) return;
    if (event.sourceId !== BASEMAP_SOURCE) return;
    heard?.off("sourcedata", firstBasemap);
    follow();
}

/** Hears the map there is now; the one before is left alone. */
function hear(map: EngineMap | null): void {
    if (map === heard) return;
    heard?.off(DEFERRED_LOADED, follow);
    heard?.off("sourcedata", firstBasemap);
    heard = map;
    heard?.on(DEFERRED_LOADED, follow);
    heard?.on("sourcedata", firstBasemap);
}

function follow(): void {
    hear(engineMap());
    timeline.sync();
}
const redraw = (): void => timeline.sync(true);

/** Waits between two looks at a layer just added, ms — about six seconds in all. */
const STORE_WAITS_MS = [0, 50, 100, 200, 400, 800, 1600, 3200] as const;
const waits = new Set<ReturnType<typeof setTimeout>>();

/**
 * Follows a layer the map has just built. The core announces it before it holds its features, and
 * says nothing once it does: its dates are read when they are there.
 */
function followAdded(id: string, attempt = 0): void {
    timeline.sync();
    const wait = STORE_WAITS_MS[attempt];
    if (wait === undefined || layerEntry(id)?.features !== undefined) return;
    const timer = setTimeout(() => {
        waits.delete(timer);
        followAdded(id, attempt + 1);
    }, wait);
    waits.add(timer);
}

const added = (event: Event): void => {
    const { layerId } = (event as CustomEvent<{ layerId?: string }>).detail ?? {};
    if (layerId) followAdded(layerId);
};
const stop = (): void => timeline.pause();
const stopWhenHidden = (): void => {
    if (document.hidden) timeline.pause();
};

const POINTED = ["geoleaf:feature:click", "geoleaf:feature:hover"] as const;

/** Heard before the card and the tooltip: they read the value of the date shown. */
function complete(event: Event): void {
    const { layerId, properties } = (event as CustomEvent<PointedFeature>).detail ?? {};
    if (layerId && properties) timeline.complete(layerId, properties);
}

interface PointedFeature {
    readonly layerId?: string;
    readonly properties?: Record<string, unknown>;
}

/** Follows the map from now on. */
export function startTimeline(): void {
    for (const event of FOLLOWED) document.addEventListener(event, follow);
    for (const event of REDRAWN) document.addEventListener(event, redraw);
    for (const event of POINTED) globalThis.addEventListener(event, complete, true);
    document.addEventListener("geoleaf:layer:added", added);
    // Reading a feature's card while the map moves on would show the card of another date.
    document.addEventListener("geoleaf:feature:click", stop);
    document.addEventListener("visibilitychange", stopWhenHidden);
    follow();
}

/** Stops following the map, and gives every layer back. */
export function stopTimeline(): void {
    for (const event of FOLLOWED) document.removeEventListener(event, follow);
    for (const event of REDRAWN) document.removeEventListener(event, redraw);
    for (const event of POINTED) globalThis.removeEventListener(event, complete, true);
    document.removeEventListener("geoleaf:layer:added", added);
    hear(null);
    waits.forEach(clearTimeout);
    waits.clear();
    document.removeEventListener("geoleaf:feature:click", stop);
    document.removeEventListener("visibilitychange", stopWhenHidden);
    timeline.close();
    clearTimeout(goneTimer);
    takeAway();
    said = "";
}

/** What the timeline shows now. */
export function readState(): TimelineSnapshot {
    return snapshot(timeline.state);
}

/** The dates of the timeline, in order, as `date` writes them. */
export function readDates(): string[] {
    return timeline.state.steps.map(writtenAt);
}

/**
 * Goes to the date that holds a moment, with the fade of the profile.
 *
 * @param date - A date as a profile writes it.
 * @returns `true` once it is shown; `false` when it does not read, when there is no timeline, or
 *   when another move took over.
 */
export async function goToDate(date: string | number): Promise<boolean> {
    const period = readTime(fromNow(date));
    const { steps } = timeline.state;
    if (!period || steps.length === 0) return false;
    timeline.pause();
    return timeline.goTo(stepIndexAt(steps, period.start));
}

/** How the axis is cut, and between which dates. */
export function readAxis(): AxisSettings {
    return { ...timeline.state.axis };
}

/** A bound as given, one written from now as the date it stands for. */
function read(bound: AxisSettings["start"]): AxisSettings["start"] {
    const date = fromNow(bound);
    return typeof date === "string" || typeof date === "number" ? date : bound;
}

/** Cuts the axis another way; `false` when it cannot be, and then nothing changes. */
export function setAxis({ step, start, end }: Partial<AxisSettings>): boolean {
    return (
        timeline.setAxis({
            ...(step !== undefined && { step }),
            ...(start !== undefined && { start: read(start) }),
            ...(end !== undefined && { end: read(end) }),
        }) === null
    );
}

/** Starts playing. */
export function play(): boolean {
    return getPluginConfig().enabled && timeline.play();
}

/** Stops playing. */
export function pause(): void {
    timeline.pause();
}

/** Sets the speed. */
export function setSpeed(speed: number): void {
    timeline.setSpeed(speed);
}

/** Starts again after the last date, or stops there. */
export function setLoop(isLooping: boolean): void {
    timeline.setLoop(isLooping);
}
