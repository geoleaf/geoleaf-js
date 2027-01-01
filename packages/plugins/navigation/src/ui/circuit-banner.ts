/*!
 * @geoleaf-plugins/navigation — Circuit banner
 *
 * A circuit has no manoeuvre to announce. On it, the banner says what is left: the distance and, when
 * the altitudes are known, the climb, the altitude and the climb coming up; off it, which way the
 * nearest point of the circuit is, and how far.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import { announce, getActiveLang, tLabel } from "@geoleaf/host-runtime";
import type { ClimbAhead, NextClimb } from "../engine/climb-ahead.js";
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
     * @param climb What the elevation profile says here, or `null` without one: the banner then
     *              shows the distance covered in its place.
     */
    update(progress: CircuitProgress | null, up: number, climb?: ClimbAhead | null): void;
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

/**
 * Writes a height, to the metre: rounded as a distance is, the climb left at the start would not be
 * the one the elevation panel shows.
 */
function heightText(metres: number, units: "unit" | "voice.unit"): string {
    const value = Math.round(metres).toLocaleString(getActiveLang());
    return `${value} ${tLabel(`navigation.${units}.metres`, "m")}`;
}

/** A sentence of the dictionary, its `{0}` and `{1}` filled in. */
function phrase(key: string, ...values: readonly string[]): string {
    return tLabel(key, "").replace(/\{(\d)\}/g, (whole, i: string) => values[Number(i)] ?? whole);
}

/** Writes a sign on the screen, and its words for who cannot see it. */
function writeSign(element: HTMLElement, text: string, spoken: string): void {
    element.hidden = text === "";
    element.textContent = text;
    element.setAttribute("aria-label", spoken);
}

/** What is said of a climb: where it starts, or what is left of it once on it. */
function climbTexts(next: NextClimb): { readonly shown: string; readonly spoken: string } {
    const isUnder = next.distance < 5;
    const write = (units: "unit" | "voice.unit", key: string): string => {
        const ascent = heightText(next.ascent, units);
        return isUnder
            ? phrase(key, ascent, distanceText(next.length, units))
            : phrase(key, distanceText(next.distance, units), ascent);
    };
    return {
        shown: write("unit", `navigation.climb.${isUnder ? "under" : "ahead"}`),
        spoken: write("voice.unit", `navigation.climb.${isUnder ? "sayUnder" : "sayAhead"}`),
    };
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
    // Signs on the screen, words for a screen reader: each is read as one picture.
    const left = cell("climb");
    const altitude = cell("climb");
    const ahead = cell("ahead");
    for (const sign of [left, altitude, ahead]) {
        sign.setAttribute("role", "img");
        sign.hidden = true;
    }
    element.append(arrow, distance, what, detail, left, altitude, ahead);

    /**
     * Whether the last fix was off the circuit. Leaving and coming back are each said ONCE: the
     * banner is redrawn at every fix, and as a live region it would be read again every second.
     */
    let away = false;
    /** The climbs already announced: each is said ONCE, for the same reason. */
    const said = new Set<number>();

    /** Writes the climb left, the altitude and the climb coming up; clears them without a profile. */
    function showClimb(climb: ClimbAhead | null): void {
        const write = (key: string, sign: string, metres: number | undefined): [string, string] =>
            metres === undefined
                ? ["", ""]
                : [
                      `${sign} ${heightText(metres, "unit")}`,
                      phrase(`navigation.climb.${key}`, heightText(metres, "voice.unit")),
                  ];
        writeSign(left, ...write("left", "↗", climb?.left));
        writeSign(altitude, ...write("altitude", "▲", climb?.altitude));
        const next = climb?.next ?? null;
        const texts = next ? climbTexts(next) : { shown: "", spoken: "" };
        writeSign(ahead, texts.shown, texts.spoken);
        if (next && !said.has(next.id)) {
            said.add(next.id);
            announce(texts.spoken, { key: "navigation:climb" });
        }
    }

    return {
        element,

        update(progress, up, climb = null): void {
            element.hidden = progress === null;
            if (!progress) return;
            const { wayBack } = progress;
            arrow.hidden = !wayBack;
            element.classList.toggle("gl-nav-banner--away", !!wayBack);
            // Off the circuit, the profile says nothing of the place the walker is at.
            const here = wayBack ? null : climb;
            element.classList.toggle("gl-nav-banner--climb", !!here);
            showClimb(here);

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
                // The climb takes its place: with both, the banner would need a third line on a phone.
                detail.textContent = here
                    ? ""
                    : phrase(
                          "navigation.circuit.travelled",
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
