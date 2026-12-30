/*!
 * @geoleaf-plugins/timeline — English dictionary
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/** The words of the bar in English. Keys are flat and dotted: the core never splits them on the dot. */
import type { LangDict } from "./lang-fr.js";

const lang_en: LangDict = {
    "timeline.bar": "Timeline",
    "timeline.play": "Play",
    "timeline.pause": "Pause",
    "timeline.previous": "Previous date",
    "timeline.next": "Next date",
    "timeline.cursor": "Date shown",
    "timeline.speed": "Speed",
    "timeline.loop": "Play in a loop",
    "timeline.missing": "“{0}”: nothing came for {1}.",
    "timeline.now": "Now",
    "timeline.forecast": "Forecast",
    "timeline.settings": "Scale and period",
    "timeline.scale": "Scale",
    "timeline.scale.data": "Dates of the data",
    "timeline.scale.P1D": "Day",
    "timeline.scale.P1W": "Week",
    "timeline.scale.P1M": "Month",
    "timeline.scale.P3M": "Quarter",
    "timeline.scale.P6M": "Half-year",
    "timeline.scale.P1Y": "Year",
    "timeline.start": "Start",
    "timeline.end": "End",
    "timeline.reset": "Reset",
    "timeline.refused.outside": "No date in this period.",
    "timeline.refused.reversed": "The end comes before the start.",
    "timeline.refused.too-many": "Too many dates: choose a larger scale or a shorter period.",
    "timeline.at.week": "Week of {0}",
    "timeline.at.quarter": "Q{0} {1}",
    "timeline.at.semester": "H{0} {1}",
};

export default lang_en;
