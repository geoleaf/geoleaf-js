/*!
 * @geoleaf-plugins/navigation — Manoeuvre wording
 *
 * Turns the normalised `(maneuver, modifier)` pair into one sentence, in the interface
 * language.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import { getActiveLang, tLabel } from "@geoleaf/host-runtime";
import { cssToken } from "./maneuver-banner.js";

/**
 * ## Why the key is built, and why the fallback is NAMED
 *
 * The vocabulary is small and closed — eight manoeuvres, a handful of modifiers — but it comes
 * from two engines that spell it differently, and only one of them was exercised by the
 * captured corpus. So an unknown pair will happen.
 *
 * 🛑 The fallback says "carry on", and that is a deliberate choice over two worse ones. Showing
 * the raw token (`"fork"`, `"slight left"`) puts an English machine word in a French banner.
 * Showing nothing leaves the driver with a distance counting down towards a blank — which
 * reads as a bug at the exact moment they need to trust the screen. "Carry on" is true of every
 * manoeuvre this could be, and it is the only thing that is.
 *
 * ⚠️ The tokens are normalised before they index the table. An OSRM modifier contains a space —
 * `"slight left"` — and `navigation.maneuver.turn.slight left` resolves to nothing. The user
 * would then read the fallback and believe it, which is worse than an obvious blank: it is a
 * generic sentence one takes for the right one.
 */

/** Manoeuvres whose wording depends on which way you go. */
const DIRECTIONAL = new Set(["fork", "on-ramp", "off-ramp"]);

/**
 * The manoeuvres an engine names apart and a driver does as a turn: the road ends and goes on to
 * one side, or keeps its name around a bend. Said « straight ahead », they send the driver the
 * wrong way.
 */
const SAID_AS_A_TURN = new Set(["turn", "end-of-road", "continue"]);

/**
 * The key of one manoeuvre, without its prefix.
 *
 * @param maneuver The manoeuvre, as a token.
 * @param direction The modifier, as a token.
 * @returns The key, which may name no sentence.
 */
function maneuverKey(maneuver: string, direction: string): string {
    if (SAID_AS_A_TURN.has(maneuver)) {
        if (direction === "straight") return "continue";
        if (direction === "uturn") return "uturn";
        // `continue` alone has its own sentence, and `turn` alone has none.
        return direction === "unknown" ? maneuver : `turn.${direction}`;
    }
    if (!DIRECTIONAL.has(maneuver) || direction === "unknown") return maneuver;
    // The road goes on into the ramp: there is no side to choose.
    if (direction === "straight" && maneuver !== "fork") return "continue";
    // A fork or a ramp is taken on one side or the other: how sharply changes nothing to the choice.
    return `${maneuver}.${direction.replace(/^(slight|sharp)-/, "")}`;
}

/**
 * The sentence for one manoeuvre.
 *
 * @param maneuver The normalised manoeuvre, e.g. `"turn"`.
 * @param modifier The normalised modifier, e.g. `"left"`, when the manoeuvre has one.
 * @returns The sentence, in the active interface language.
 */
export function maneuverLabel(maneuver: string, modifier: string | undefined): string {
    const key = `navigation.maneuver.${maneuverKey(cssToken(maneuver), cssToken(modifier))}`;

    const label = tLabel(key, "");
    // ⚠️ Compared against the key itself as well as against empty: `tLabel` answers with the
    // key on some hosts when nothing matches, and a banner reading
    // `navigation.maneuver.fork.sharp-left` is the most alarming possible way to say "unknown".
    return label && label !== key ? label : tLabel("navigation.maneuver.unknown", "");
}

/**
 * A distance a driver reads at a glance.
 *
 * ⚠️ Rounded coarsely on purpose, and by band. "437 m" changes every second and asks the reader
 * to parse three digits while driving; "450 m" then "400 m" says the same thing and can be read
 * without looking twice. Below 100 m the band tightens, because that is where the number stops
 * being an estimate and starts being a cue to act.
 *
 * @param metres The distance.
 * @param unitMetres Label for metres, resolved by the caller.
 * @param unitKilometres Label for kilometres, resolved by the caller.
 * @returns The text.
 */
export function formatApproachDistance(
    metres: number,
    unitMetres: string,
    unitKilometres: string
): string {
    if (!Number.isFinite(metres) || metres < 0) return "";
    // ⚠️ Decided on the ROUNDED figure: from 975 m the band below reaches 1000, and the banner
    // would read "1 km", then "1000 m", then "950 m".
    const band = Math.round(metres / 50) * 50;
    if (band >= 1000)
        return `${(Math.round(metres / 100) / 10).toLocaleString(getActiveLang())} ${unitKilometres}`;
    if (metres >= 100) return `${band} ${unitMetres}`;
    return `${Math.round(metres / 10) * 10} ${unitMetres}`;
}
