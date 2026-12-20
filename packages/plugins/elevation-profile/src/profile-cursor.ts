/*!
 * @geoleaf-plugins/elevation-profile — The cursor over the curve
 *
 * A vertical line moved with a mouse, a finger or the keyboard, and the figures of the place it
 * stands on. It is a slider to a screen reader, which hears those figures in words.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import { createEl, tLabel } from "@geoleaf/host-runtime";
import type { LinePoint } from "./chart-scale.js";
import { distanceText, metresText, phrase, slopeText } from "./figure-text.js";
import type { PlotBox } from "./profile-chart.js";

/** Share of the line one arrow covers, and one Page key. */
const STEP = 1 / 100;
const LARGE_STEP = 1 / 10;

/** What the cursor reads and tells. */
interface CursorOptions {
    /** Length of the line, in METRES. */
    readonly length: number;
    /** Where the curve stands in the host. */
    box(): PlotBox;
    /** Height of an altitude in the host, in px. */
    yOf(elevation: number): number;
    /** The line at a distance. */
    pointAt(distance: number): LinePoint;
    /** Told where the cursor stands, on creation and at each move. */
    onMove(point: LinePoint): void;
}

/** The cursor. */
export interface ProfileCursor {
    /** Places it again after the curve has been redrawn. */
    refresh(): void;
    /** Detaches it. */
    dispose(): void;
}

/** The distance a key asks for, or `null` when the key is not ours. */
function distanceForKey(key: string, now: number, length: number): number | null {
    switch (key) {
        case "ArrowRight":
        case "ArrowUp":
            return now + length * STEP;
        case "ArrowLeft":
        case "ArrowDown":
            return now - length * STEP;
        case "PageUp":
            return now + length * LARGE_STEP;
        case "PageDown":
            return now - length * LARGE_STEP;
        case "Home":
            return 0;
        case "End":
            return length;
        default:
            return null;
    }
}

/** The pieces drawn over the curve. */
function build(length: number) {
    const slider = createEl("div", "gl-ep-cursor", {
        role: "slider",
        tabindex: "0",
        "aria-orientation": "horizontal",
        "aria-label": tLabel("elevation-profile.cursor.label"),
        "aria-valuemin": "0",
        "aria-valuemax": String(Math.round(length)),
    });
    const rule = createEl("div", "gl-ep-cursor__rule");
    const dot = createEl("div", "gl-ep-cursor__dot");
    const bubble = createEl("div", "gl-ep-cursor__bubble");
    const distance = createEl("strong");
    const rest = createEl("span");
    bubble.append(distance, rest);
    slider.append(rule, dot, bubble);
    return { slider, rule, dot, bubble, distance, rest };
}

/** Wires the mouse and the finger: `onAt` gets the place pointed at, in px from the slider. */
function wirePointer(slider: HTMLElement, onAt: (px: number) => void): () => void {
    let frame = 0;
    let last = 0;
    const follow = (e: PointerEvent): void => {
        last = e.clientX - slider.getBoundingClientRect().left;
        // Several moves may come within one image: the last one counts.
        if (frame !== 0) return;
        frame = requestAnimationFrame(() => {
            frame = 0;
            onAt(last);
        });
    };
    const onDown = (e: PointerEvent): void => {
        if (e.button !== 0) return;
        // Only a convenience, and it throws on a pointer already gone.
        try {
            slider.setPointerCapture(e.pointerId);
        } catch {
            // The gesture still works, as long as it stays over the curve.
        }
        follow(e);
    };
    slider.addEventListener("pointerdown", onDown);
    slider.addEventListener("pointermove", follow);
    return () => {
        cancelAnimationFrame(frame);
        slider.removeEventListener("pointerdown", onDown);
        slider.removeEventListener("pointermove", follow);
    };
}

/**
 * Puts a cursor over the curve, at the start of the line.
 *
 * @param host The element the curve is drawn in.
 * @param options What it reads and tells.
 * @returns The cursor.
 */
export function createCursor(host: HTMLElement, options: CursorOptions): ProfileCursor {
    const { slider, rule, dot, bubble, distance, rest } = build(options.length);
    let at = 0;

    const place = (): void => {
        const point = options.pointAt(at);
        const box = options.box();
        const x = box.left + (at / options.length) * box.width;
        const figures = [metresText(point.elevation), slopeText(point.slope)] as const;
        rule.style.setProperty("left", `${x}px`);
        dot.style.setProperty("left", `${x}px`);
        dot.style.setProperty("top", `${options.yOf(point.elevation)}px`);
        bubble.style.setProperty("left", `${x}px`);
        // On the side with room.
        bubble.classList.toggle("gl-ep-cursor__bubble--before", at > options.length / 2);
        distance.textContent = distanceText(at, 2);
        rest.textContent = figures.join(" · ");
        slider.setAttribute("aria-valuenow", String(Math.round(at)));
        slider.setAttribute(
            "aria-valuetext",
            phrase("elevation-profile.cursor.value", distanceText(at, 2), ...figures)
        );
        options.onMove(point);
    };
    const moveTo = (metres: number): void => {
        at = Math.min(options.length, Math.max(0, metres));
        place();
    };

    const unwirePointer = wirePointer(slider, (px) => {
        const box = options.box();
        moveTo(((px - box.left) / box.width) * options.length);
    });
    const onKeyDown = (e: KeyboardEvent): void => {
        if (e.altKey || e.ctrlKey || e.metaKey) return;
        const wanted = distanceForKey(e.key, at, options.length);
        if (wanted === null) return;
        e.preventDefault();
        moveTo(wanted);
    };
    slider.addEventListener("keydown", onKeyDown);
    host.append(slider);
    place();

    return {
        refresh: place,
        dispose() {
            unwirePointer();
            slider.removeEventListener("keydown", onKeyDown);
            slider.remove();
        },
    };
}
