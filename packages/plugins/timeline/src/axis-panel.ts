/*!
 * @geoleaf-plugins/timeline — The scale and the period
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The settings of the timeline: its scale — day to year, or the dates of the data —, the two dates it
 * runs between, whether playback starts again, and the way back to the present. A choice applies at
 * once; one that cannot be says why, and the map stays as it is.
 */

import { createEl, parkElements, tLabel } from "@geoleaf/host-runtime";
import { presentOn } from "./axis.js";
import type { AxisRefusal, AxisSettings } from "./axis.js";
import { readTime } from "./time-value.js";
import type { TimelineState } from "./timeline.js";

/** What the panel asks for. */
interface AxisActions {
    setAxis(change: Partial<AxisSettings>): AxisRefusal | null;
    resetAxis(): void;
    toggleLoop(): void;
    goToNow(): void;
}

/** The scales offered, finest first. */
const SCALES = ["P1D", "P1W", "P1M", "P3M", "P6M", "P1Y"] as const;
/** The refusals that have words of their own; a date half typed says nothing. */
const SAID: ReadonlySet<AxisRefusal> = new Set(["outside", "reversed", "too-many"]);

/** A day as a date field holds it. */
function dayOf(instant: number): string {
    return new Date(instant).toISOString().slice(0, 10);
}

function option(value: string, label: string): HTMLOptionElement {
    const el = createEl("option", undefined, { value });
    el.textContent = label;
    return el;
}

/** The panel. */
export class AxisPanel {
    /** The panel itself, out of sight until the interface takes it. */
    readonly root = createEl("div", "gl-timeline__panel");
    private readonly scale = createEl("select", "gl-timeline__field");
    private readonly start = createEl("input", "gl-timeline__field", { type: "date" });
    private readonly end = createEl("input", "gl-timeline__field", { type: "date" });
    private readonly loop = createEl("input", undefined, { type: "checkbox" });
    private readonly now = createEl("button", "gl-timeline__now-button", { type: "button" });
    private axis: AxisSettings | null = null;
    private steps: TimelineState["steps"] = [];
    private readonly refusal = createEl("p", "gl-timeline__refusal", { role: "alert" });

    /**
     * Builds the panel.
     *
     * @param actions - What it asks for.
     */
    constructor(private readonly actions: AxisActions) {
        parkElements(this.root);
        const reset = createEl("button", "gl-timeline__reset", { type: "button" });
        reset.textContent = tLabel("timeline.reset");
        this.refusal.hidden = true;
        this.root.append(
            this.labelled("timeline.scale", this.scale),
            this.labelled("timeline.start", this.start),
            this.labelled("timeline.end", this.end),
            this.labelled("timeline.loop", this.loop, "gl-timeline__check"),
            this.now,
            reset,
            this.refusal
        );
        this.now.textContent = tLabel("timeline.now");
        this.now.addEventListener("click", () => actions.goToNow());
        this.loop.addEventListener("change", () => actions.toggleLoop());
        this.scale.addEventListener("change", () => this.ask({ step: this.scale.value || null }));
        this.start.addEventListener("change", () => this.ask({ start: this.start.value || null }));
        this.end.addEventListener("change", () => this.ask({ end: this.end.value || null }));
        reset.addEventListener("click", () => {
            this.say(null);
            actions.resetAxis();
        });
    }

    private labelled(
        key: string,
        field: HTMLElement,
        look = "gl-timeline__setting"
    ): HTMLLabelElement {
        const label = createEl("label", look);
        const text = createEl("span");
        text.textContent = tLabel(key);
        label.append(text, field);
        return label;
    }

    private ask(change: Partial<AxisSettings>): void {
        this.say(this.actions.setAxis(change));
    }

    private say(refusal: AxisRefusal | null): void {
        const isSaid = refusal !== null && SAID.has(refusal);
        this.refusal.textContent = isSaid ? tLabel(`timeline.refused.${refusal}`) : "";
        this.refusal.hidden = !isSaid;
    }

    /**
     * Writes the settings in force, but not over the field being filled in.
     *
     * @param state - What the timeline shows.
     */
    show({ axis, steps, isLooping, hasNow }: TimelineState): void {
        this.loop.checked = isLooping;
        // Nothing forecast: the present is not on the axis.
        this.now.hidden = !hasNow || presentOn(steps, Date.now()) === null;
        const first = steps[0];
        const last = steps.at(-1);
        if (!first || !last || (axis === this.axis && steps === this.steps)) return;
        this.axis = axis;
        this.steps = steps;
        const isOwn = axis.step !== null && !SCALES.some((scale) => scale === axis.step);
        this.scale.replaceChildren(
            option("", tLabel("timeline.scale.data")),
            ...SCALES.map((scale) => option(scale, tLabel(`timeline.scale.${scale}`))),
            // A step of the profile's own, such as PT6H, stays one of the choices.
            ...(isOwn ? [option(axis.step ?? "", axis.step ?? "")] : [])
        );
        this.scale.value = axis.step ?? "";
        const from = axis.start === null ? null : readTime(axis.start);
        const to = axis.end === null ? null : readTime(axis.end);
        this.write(this.start, from?.start ?? first.start);
        // The end is excluded inside, and included for whoever reads it.
        this.write(this.end, (to?.end ?? last.end) - 1);
    }

    private write(field: HTMLInputElement, instant: number): void {
        if (document.activeElement !== field) field.value = dayOf(instant);
    }

    /** Takes the panel away. */
    remove(): void {
        this.root.remove();
    }
}
