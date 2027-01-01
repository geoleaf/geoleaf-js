/*!
 * @geoleaf-plugins/navigation — English dictionary
 *
 * The plugin's user-visible strings in English: the toolbar button, and the manoeuvre
 * vocabulary the guidance banner reads. Registered at entry time so labels resolve during
 * boot, before anything reads them.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import type { LangDict } from "./lang-fr.js";

// Keys MUST be flat and dotted ("<plugin>.toolbar.button"). `GeoLeaf.I18n.getLabel`
// indexes the merged table directly and never splits on "." — a nested dictionary
// resolves to nothing and silently falls back to French (audit C-5).
// `LangDict` makes a missing, extra or nested key a compile error rather than a
// runtime surprise; keep it.
//
// ⚠️ The maneuver keys carry `@geoleaf-plugins/routing`'s NORMALISED
// vocabulary, not an engine's. An OSRM modifier contains spaces
// (`slight left`): it is reduced to a token (`slight-left`) before indexing
// this table. Without that, the key would not resolve and the user would read
// the `unknown` fallback, which is worse than a generic sentence — it is a
// generic sentence believed correct.
const langTemplateEn: LangDict = {
    "navigation.maneuver.depart": "Depart",
    "navigation.maneuver.arrive": "Arrive",
    "navigation.maneuver.continue": "Continue straight ahead",
    "navigation.maneuver.turn.left": "Turn left",
    "navigation.maneuver.turn.right": "Turn right",
    "navigation.maneuver.turn.slight-left": "Bear left",
    "navigation.maneuver.turn.slight-right": "Bear right",
    "navigation.maneuver.turn.sharp-left": "Turn sharply left",
    "navigation.maneuver.turn.sharp-right": "Turn sharply right",
    "navigation.maneuver.uturn": "Make a U-turn",
    "navigation.maneuver.merge": "Merge",
    "navigation.maneuver.fork.left": "Keep left at the fork",
    "navigation.maneuver.fork.right": "Keep right at the fork",
    "navigation.maneuver.on-ramp.left": "Take the ramp on the left",
    "navigation.maneuver.on-ramp.right": "Take the ramp on the right",
    "navigation.maneuver.off-ramp.left": "Take the exit on the left",
    "navigation.maneuver.off-ramp.right": "Take the exit on the right",
    "navigation.maneuver.roundabout": "Take the roundabout",
    "navigation.session.stop": "Stop guidance",
    "navigation.session.voice": "Spoken announcements",
    "navigation.session.finish": "Finish",
    "navigation.session.arrived": "You have arrived.",
    "navigation.session.stopReached": "Stop reached.",
    "navigation.notice.road":
        "The highway code and actual conditions come before the suggested route.",
    "navigation.notice.path":
        "The ground, the waymarks and your own ability come before the suggested line.",
    "navigation.notice.background":
        "⚠️ Guidance stops if you leave the app or lock the screen: keep this page in front.",
    "navigation.notice.dismiss": "Got it",
    // Spoken units, deliberately distinct from the banner's: a synthesiser reads "m" as the
    // LETTER m. Two outputs, not one duplicated.
    "navigation.voice.unit.metres": "metres",
    "navigation.voice.unit.kilometres": "kilometres",
    // {0} = the already-formatted distance, {1} = the manoeuvre. A pattern rather than a
    // concatenation: the two swap order between languages.
    "navigation.voice.ahead": "In {0}, {1}",
    "navigation.maneuver.unknown": "Carry on",
    "navigation.position.far":
        "We cannot locate you near the route. Guidance will start once you get close to it.",
    "navigation.position.waiting": "Waiting for your position…",
    "navigation.position.unsupported": "This device gives no position: guidance cannot follow you.",
    "navigation.position.denied": "Location refused — allow it to be guided.",
    "navigation.position.unavailable": "Position not found for now — waiting for GPS.",
    "navigation.position.timeout": "No position received — waiting for GPS.",
    "navigation.reroute.network":
        "Off route — cannot recompute without a network. Guidance continues on the prepared route.",
    "navigation.reroute.timeout":
        "Off route — the routing service did not answer in time. Retrying automatically.",
    "navigation.reroute.no-route": "Off route — no route from your position.",
    "navigation.reroute.out-of-reach": "Off route — too far for the routing service.",
    "navigation.reroute.unsupported-mode":
        "Off route — the service does not cover this travel mode.",
    "navigation.reroute.refused": "Off route — recomputation refused by the service.",
    "navigation.reroute.http": "Off route — the routing service returned an error.",
    "navigation.reroute.malformed": "Off route — unreadable answer from the service.",
    "navigation.circuit.away": "Off the circuit",
    "navigation.circuit.back": "Back on the circuit",
    "navigation.circuit.remaining": "to go",
    "navigation.circuit.travelled": "Done: {0}",
    "navigation.climb.left": "Left to climb: {0}",
    "navigation.climb.altitude": "Altitude: {0}",
    "navigation.climb.ahead": "Climb in {0}: ↗ {1}",
    "navigation.climb.under": "↗ {0} to go over {1}",
    "navigation.climb.sayAhead": "Climb in {0}, {1} of ascent",
    "navigation.climb.sayUnder": "On a climb, {0} of ascent left over {1}",
    "navigation.compass.n": "north",
    "navigation.compass.ne": "north-east",
    "navigation.compass.e": "east",
    "navigation.compass.se": "south-east",
    "navigation.compass.s": "south",
    "navigation.compass.sw": "south-west",
    "navigation.compass.w": "west",
    "navigation.compass.nw": "north-west",
};

export default langTemplateEn;
