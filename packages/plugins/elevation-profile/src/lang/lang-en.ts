/*!
 * @geoleaf-plugins/elevation-profile — English dictionary
 *
 * The panel's strings in English, registered when the panel is fetched.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import type { LangDict } from "./lang-fr.js";

// Keys are flat and dotted: `getLabel` never splits on ".".
const panelEn: LangDict = {
    // The menu, the button, and what is said when the panel cannot be fetched
    "elevation-profile.menu.panel": "Elevation profile",
    "elevation-profile.action.unavailable":
        "The profile could not be loaded. Check the connection, then try again.",

    // The panel
    "elevation-profile.panel.hint": "Open the card of a route, then ask for its elevation profile.",
    "elevation-profile.figure.distance": "Distance",
    "elevation-profile.figure.ascent": "Climb",
    "elevation-profile.figure.descent": "Descent",
    "elevation-profile.figure.lowest": "Lowest",
    "elevation-profile.figure.highest": "Highest",
    "elevation-profile.figure.walking": "Walking time",
    "elevation-profile.chart.end": "End",
    "elevation-profile.cursor.label": "Position on the line",
    "elevation-profile.cursor.value": "{0} from the start, altitude {1}, slope {2}",
    "elevation-profile.key.title": "Slope",
    "elevation-profile.key.between": "{0}–{1}%",
    "elevation-profile.key.over": "> {0}%",
    "elevation-profile.credits": "Elevation:",
    "elevation-profile.retry": "Try again",
    "elevation-profile.state.loading": "Computing the profile…",
    "elevation-profile.state.ready": "Profile shown: {0}, {1} of climb, {2} of descent.",
    "elevation-profile.refusal.notFound":
        "This line cannot be found on the map: its profile cannot be computed.",
    "elevation-profile.refusal.notALine": "This item is not a line: it has no profile.",
    "elevation-profile.refusal.inPieces":
        "This line is in several separate pieces: its profile cannot be drawn from end to end.",
    "elevation-profile.refusal.tooLong":
        "This line is too long for its profile to be computed here.",
    "elevation-profile.refusal.unreachable":
        "The altitudes could not be read. Check the connection, then try again.",
    "elevation-profile.refusal.offline":
        "Profile unavailable offline: it was not kept by an offline preparation.",
    "elevation-profile.refusal.noElevation": "No elevation data is available for this line.",
    "elevation-profile.refusal.disabled": "The elevation profile is switched off on this map.",
    "elevation-profile.kept.all": "Elevation profiles kept: {0}.",
    "elevation-profile.kept.some": "Elevation profiles kept: {0} of {1}.",
};

export default panelEn;
