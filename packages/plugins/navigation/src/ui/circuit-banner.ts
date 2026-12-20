/*!
 * @geoleaf-plugins/navigation — Circuit banner
 *
 * A circuit has no manoeuvre to announce. On it, the banner says what is left and what is done;
 * off it, which way the nearest point of the circuit is, and how far.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import { announce, tLabel } from "@geoleaf/host-runtime";
import type { CircuitProgress } from "../guidance-contract.js";
import { formatApproachDistance } from "./maneuver-labels.js";

/** The eight directions, clockwise from north: the tail of their label key. */
const COMPASS = ["n", "ne", "e", "se", "s", "sw", "w", "nw"] as const;

/** A circuit banner, for the caller to place. */
interface CircuitBanner {
    /** The element, for the caller to place. */
    readonly element: HTMLElement;
    /**
     * Redraws for a fix.
     *
     * @param progress What to show, or `null` to hide the banner.
     * @param up The direction the top of the map faces, in degrees clockwise from north: the arrow
     *           points on the screen, and the map turns with the walker.
     */
    update(progress: CircuitProgress | null, up: number): void;
    /** Removes the element. Idempotent. */
    destroy(): void;
}

/**
 * Names a direction.
 *
 * @param bearing Degrees clockwise from north.
 * @returns The nearest of the eight directions, in the interface language.
 */
function compassLabel(bearing: number): string {
    return tLabel(`navigation.compass.${COMPASS[Math.round(bearing / 45) % 8]}`, "");
}

/**
 * Writes a distance.
 *
 * @param metres The distance.
 * @param units `unit` for the eye, `voice.unit` for what is read aloud.
 * @returns The text.
 */
function distanceText(metres: number, units: "unit" | "voice.unit"): string {
    return formatApproachDistance(
        metres,
        tLabel(`navigation.${units}.metres`, "m"),
        tLabel(`navigation.${units}.kilometres`, "km")
    );
}

/** One cell of the banner, with the manoeuvre banner's looks. */
function cell(name: string): HTMLSpanElement {
    const span = document.createElement("span");
    span.className = `gl-nav-banner__${name}`;
    return span;
}

/**
 * Creates a circuit banner, hidden until the first fix.
 *
 * @returns The banner.
 */
export function createCircuitBanner(): CircuitBanner {
    const element = document.createElement("div");
    element.className = "gl-nav-banner gl-nav-banner--circuit";
    element.hidden = true;

    const arrow = cell("icon");
    // Decorative: the direction is written in words beside it.
    arrow.setAttribute("aria-hidden", "true");
    const distance = cell("distance");
    const what = cell("maneuver");
    const detail = cell("road");
    element.append(arrow, distance, what, detail);

    /**
     * Whether the last fix was off the circuit. Leaving and coming back are each said ONCE: the
     * banner is redrawn at every fix, and as a live region it would be read again every second.
     */
    let away = false;

    return {
        element,

        update(progress, up): void {
            element.hidden = progress === null;
            if (!progress) return;
            const { wayBack } = progress;
            arrow.hidden = !wayBack;
            element.classList.toggle("gl-nav-banner--away", !!wayBack);

            if (wayBack) {
                const name = tLabel("navigation.circuit.away", "");
                const direction = compassLabel(wayBack.bearing);
                arrow.style.transform = `rotate(${Math.round(wayBack.bearing - up)}deg)`;
                distance.textContent = distanceText(wayBack.distance, "unit");
                what.textContent = name;
                detail.textContent = direction;
                if (!away) {
                    const spoken = distanceText(wayBack.distance, "voice.unit");
                    announce(`${name}, ${spoken}, ${direction}`, { key: "navigation:circuit" });
                }
            } else {
                distance.textContent = distanceText(progress.remaining, "unit");
                what.textContent = tLabel("navigation.circuit.remaining", "");
                detail.textContent = tLabel("navigation.circuit.travelled", "{0}").replace(
                    "{0}",
                    distanceText(progress.travelled, "unit")
                );
                if (away) {
                    const back = tLabel("navigation.circuit.back", "");
                    announce(back, { key: "navigation:circuit" });
                }
            }
            away = !!wayBack;
        },

        destroy(): void {
            element.remove();
        },
    };
}
