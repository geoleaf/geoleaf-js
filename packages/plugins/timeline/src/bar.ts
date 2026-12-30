/*!
 * @geoleaf-plugins/timeline — The bar
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The bar: the date, the way to the next and the previous one, playback, and a cursor over every
 * date. The interface gives it its place (`registerPane`, `isBand`); without one it stays unseen.
 */

import {
    announce,
    createEl,
    createShapesIcon,
    holdButton,
    parkElements,
    tLabel,
    type SvgShape,
} from "@geoleaf/host-runtime";
import { finer, presentOn } from "./axis.js";
import type { AxisStep, Present } from "./axis.js";
import { SPEEDS } from "./clock.js";
import { dateText } from "./date-text.js";
import type { TimelineState } from "./timeline.js";

/** What the bar asks for. */
interface BarActions {
    stepBy(count: number): void;
    scrubTo(index: number): void;
    togglePlay(): void;
    setSpeed(speed: number): void;
    toggleLoop(): void;
    openSettings(): void;
}

const TRIANGLE = (d: string): SvgShape => ["path", { d, fill: "currentColor" }];
const ICONS = {
    previous: [TRIANGLE("M18 6v12l-9-6z"), ["path", { d: "M6 6v12" }]],
    next: [TRIANGLE("M6 6v12l9-6z"), ["path", { d: "M18 6v12" }]],
    play: [TRIANGLE("M8 5v14l11-7z")],
    settings: [
        ["rect", { x: "3.5", y: "5", width: "17", height: "15.5", rx: "2" }],
        ["path", { d: "M3.5 10h17M8 2.5v4M16 2.5v4" }],
    ],
    loop: [
        ["path", { d: "M17 2.5l3.5 3.5L17 9.5M20.5 6H8a4.5 4.5 0 0 0-4.5 4.5v1" }],
        ["path", { d: "M7 21.5L3.5 18 7 14.5M3.5 18H16a4.5 4.5 0 0 0 4.5-4.5v-1" }],
    ],
    pause: [["path", { d: "M8 5v14M16 5v14", "stroke-width": "4" }]],
} satisfies Record<string, readonly SvgShape[]>;

/** At most one date drawn in this time while the cursor is dragged. */
const SCRUB_MS = 80;
/** Under this width, a day and its hour would take three lines: the month is shortened. */
const NARROW = 350;
/** How much smaller « forecast » is written than the date above it. */
const FORECAST_SCALE = 0.7;
/** The room a written mark takes under the cursor, in pixels; a mark for each date up to a count. */
const MARK_WIDTH = { year: 52, month: 84, day: 104, minute: 150, second: 170 } as const;
const MAX_DOTS = 80;

function button(action: string, icon: readonly SvgShape[]): HTMLButtonElement {
    const el = createEl("button", "gl-timeline__button", {
        type: "button",
        "data-gl-timeline": action,
    });
    el.append(createShapesIcon(20, 20, icon));
    return el;
}

function name(el: HTMLElement, label: string): void {
    el.setAttribute("aria-label", label);
    el.title = label;
}

/** The bar. */
export class Bar {
    private readonly root = createEl("div", "gl-timeline", { role: "group" });
    private readonly previous = button("previous", ICONS.previous);
    private readonly play = button("play", ICONS.play);
    private readonly next = button("next", ICONS.next);
    private readonly date = createEl("output", "gl-timeline__date");
    private readonly cursor = createEl("input", "gl-timeline__cursor", {
        type: "range",
        min: "0",
        step: "1",
    });
    private readonly marks = createEl("div", "gl-timeline__marks", { "aria-hidden": "true" });
    private readonly now = createEl("span", "gl-timeline__now", { "aria-hidden": "true" });
    private readonly nowLabel = createEl("span", "gl-timeline__now-label");
    private readonly track = createEl("div", "gl-timeline__track");
    /** One button for the speed: each press takes the next one, and the last goes back to the first. */
    private readonly speed = createEl("button", "gl-timeline__speed", { type: "button" });
    private readonly loop = button("loop", ICONS.loop);
    private readonly settings = button("settings", ICONS.settings);
    private readonly resized: ResizeObserver | null;
    private steps: readonly AxisStep[] = [];
    /** Where the present is; `null` when nothing is forecast, or when the profile hides it. */
    private present: Present | null = null;
    private isPlaying: boolean | null = null;
    private scrub: ReturnType<typeof setTimeout> | undefined;

    /**
     * Draws the bar.
     *
     * @param actions - What the bar asks for.
     */
    constructor(private readonly actions: BarActions) {
        const moves = createEl("div", "gl-timeline__moves");
        moves.append(this.previous, this.play, this.next);
        this.now.append(this.nowLabel);
        this.track.append(this.now, this.cursor, this.marks);
        const tools = createEl("div", "gl-timeline__moves");
        tools.append(this.settings, this.loop, this.speed);
        this.root.append(moves, this.date, this.track, tools);
        this.previous.addEventListener("click", () => this.move(-1));
        this.next.addEventListener("click", () => this.move(1));
        this.play.addEventListener("click", () => actions.togglePlay());
        this.loop.addEventListener("click", () => actions.toggleLoop());
        this.settings.addEventListener("click", () => actions.openSettings());
        this.cursor.addEventListener("input", () => this.scrubbed());
        // Out of sight until the interface takes it.
        parkElements(this.root);
        this.label();
        this.resized =
            typeof ResizeObserver === "function" ? new ResizeObserver(() => this.mark()) : null;
        this.resized?.observe(this.root);
        this.mark();
    }

    private label(): void {
        name(this.root, tLabel("timeline.bar"));
        this.root.removeAttribute("title");
        name(this.previous, tLabel("timeline.previous"));
        name(this.next, tLabel("timeline.next"));
        name(this.loop, tLabel("timeline.loop"));
        name(this.settings, tLabel("timeline.settings"));
        this.cursor.setAttribute("aria-label", tLabel("timeline.cursor"));
        this.nowLabel.textContent = tLabel("timeline.now");
    }

    private move(count: number): void {
        this.actions.stepBy(count);
        const step = this.steps[Number(this.cursor.value) + count];
        if (step) announce(this.said(step), { key: "timeline" });
    }

    private scrubbed(): void {
        const index = Number(this.cursor.value);
        this.place(index);
        if (this.scrub !== undefined) return;
        this.scrub = setTimeout(() => {
            this.scrub = undefined;
            this.actions.scrubTo(Number(this.cursor.value));
        }, SCRUB_MS);
    }

    /** Writes the marks that fit in the bar. */
    private mark(): void {
        const count = this.steps.length;
        const width = this.marks.clientWidth;
        const first = this.steps[0];
        if (!first || count < 2) return this.marks.replaceChildren();
        // Days, then hours: the widest words decide for all.
        const finest = this.steps.reduce((p, step) => finer(p, step.precision), first.precision);
        const room = Math.max(2, Math.floor(width / MARK_WIDTH[finest]));
        const every = Math.max(1, Math.ceil((count - 1) / (room - 1)));
        const items = this.steps.flatMap((step, i) => {
            const isLast = i === count - 1;
            // The last date is always written: the one before it gives way when too close.
            const isWritten = isLast || (i % every === 0 && count - 1 - i >= every);
            if (!isWritten && count > MAX_DOTS) return [];
            const el = createEl("span", "gl-timeline__mark");
            el.style.setProperty("left", `${(100 * i) / (count - 1)}%`);
            if (isWritten) el.textContent = dateText(step, "short");
            if (i === 0) el.classList.add("gl-timeline__mark--first");
            if (isLast) el.classList.add("gl-timeline__mark--last");
            return [el];
        });
        this.marks.replaceChildren(...items);
    }

    private isForecast(step: AxisStep): boolean {
        return this.present !== null && step.start > Date.now();
    }

    /** A date as a screen reader says it. */
    private said(step: AxisStep): string {
        const text = dateText(step);
        return this.isForecast(step) ? `${text}, ${tLabel("timeline.forecast")}` : text;
    }

    /** Marks the present on the axis, and what comes after it. */
    private markPresent(hasNow: boolean): void {
        this.present = hasNow ? presentOn(this.steps, Date.now()) : null;
        this.now.hidden = !this.present?.isWithin;
        this.track.toggleAttribute("data-ahead", this.present !== null);
        this.track.style.setProperty("--gl-timeline-present", String(this.present?.share ?? 1));
    }

    /** Puts the cursor and the written date on a step. */
    private place(index: number): void {
        const step = this.steps[index];
        const width = this.root.offsetWidth;
        const isNarrow = width > 0 && width < NARROW;
        this.date.textContent = step ? dateText(step, isNarrow ? "short" : "long") : "";
        if (step && this.present) {
            // Its line is always there: the bar keeps its height when the forecast begins.
            const line = createEl("span", "gl-timeline__forecast");
            line.textContent = this.isForecast(step) ? tLabel("timeline.forecast") : "\u00a0";
            this.date.append(line);
        }
        this.cursor.setAttribute("aria-valuetext", step ? this.said(step) : "");
        const share = this.steps.length > 1 ? (100 * index) / (this.steps.length - 1) : 0;
        this.cursor.style.setProperty("--gl-timeline-done", `${share}%`);
    }

    /**
     * Draws a state.
     *
     * @param state - What the timeline shows.
     */
    show(state: TimelineState): void {
        if (this.steps !== state.steps) {
            this.steps = state.steps;
            this.cursor.max = String(Math.max(0, state.steps.length - 1));
            // The longest date sets the width, so that nothing moves while playing.
            this.markPresent(state.hasNow);
            const words = this.present ? tLabel("timeline.forecast").length * FORECAST_SCALE : 0;
            const longest = state.steps.reduce(
                (max, s) => Math.max(max, dateText(s).length),
                words
            );
            this.date.style.setProperty("--gl-timeline-date", `${longest}ch`);
            this.mark();
        }
        // While the cursor is dragged, it is ahead of what the map shows.
        if (this.scrub === undefined) {
            this.cursor.value = String(state.index);
            this.place(state.index);
        }
        this.root.toggleAttribute("data-waiting", state.isWaiting);
        this.date.setAttribute("aria-busy", String(state.isWaiting));
        const isAlone = state.steps.length < 2;
        holdButton(this.previous, state.index <= 0);
        holdButton(this.next, state.index >= state.steps.length - 1);
        holdButton(this.play, isAlone);
        this.cursor.disabled = isAlone;
        this.settings.hidden = !state.hasSettings;
        // Among the settings, when there are any.
        this.loop.hidden = state.hasSettings;
        this.showPlaying(state.isPlaying);
        this.showSpeed(state.speed);
        // The name stays, the state changes: a reader says « loop, pressed ».
        this.loop.setAttribute("aria-pressed", String(state.isLooping));
    }

    private showPlaying(isPlaying: boolean): void {
        if (isPlaying === this.isPlaying) return;
        this.isPlaying = isPlaying;
        const icon = isPlaying ? ICONS.pause : ICONS.play;
        this.play.replaceChildren(createShapesIcon(20, 20, icon));
        name(this.play, tLabel(isPlaying ? "timeline.pause" : "timeline.play"));
    }

    private showSpeed(speed: number): void {
        this.speed.textContent = `×${speed}`;
        name(this.speed, `${tLabel("timeline.speed")} ×${speed}`);
        this.speed.onclick = () => this.actions.setSpeed((speed % SPEEDS.length) + 1);
    }

    /** Takes the bar away. */
    remove(): void {
        clearTimeout(this.scrub);
        this.resized?.disconnect();
        this.root.remove();
    }
}
