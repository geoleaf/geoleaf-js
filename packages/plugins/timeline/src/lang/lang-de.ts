/*!
 * @geoleaf-plugins/timeline — German dictionary
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/** The words of the bar in German. Keys are flat and dotted: the core never splits them on the dot. */
import type { LangDict } from "./lang-fr.js";

const lang_de: LangDict = {
    "timeline.bar": "Zeitleiste",
    "timeline.play": "Abspielen",
    "timeline.pause": "Pausieren",
    "timeline.previous": "Vorheriges Datum",
    "timeline.next": "Nächstes Datum",
    "timeline.cursor": "Angezeigtes Datum",
    "timeline.speed": "Geschwindigkeit",
    "timeline.loop": "In Schleife abspielen",
    "timeline.missing": "„{0}“: Für {1} ist nichts angekommen.",
    "timeline.now": "Jetzt",
    "timeline.forecast": "Vorhersage",
    "timeline.settings": "Skala und Zeitraum",
    "timeline.scale": "Skala",
    "timeline.scale.data": "Daten der Quelle",
    "timeline.scale.P1D": "Tag",
    "timeline.scale.P1W": "Woche",
    "timeline.scale.P1M": "Monat",
    "timeline.scale.P3M": "Quartal",
    "timeline.scale.P6M": "Halbjahr",
    "timeline.scale.P1Y": "Jahr",
    "timeline.start": "Beginn",
    "timeline.end": "Ende",
    "timeline.reset": "Zurücksetzen",
    "timeline.refused.outside": "Kein Datum in diesem Zeitraum.",
    "timeline.refused.reversed": "Das Ende liegt vor dem Beginn.",
    "timeline.refused.too-many":
        "Zu viele Daten: Wählen Sie eine größere Skala oder einen kürzeren Zeitraum.",
    "timeline.at.week": "Woche vom {0}",
    "timeline.at.quarter": "Q{0} {1}",
    "timeline.at.semester": "H{0} {1}",
};

export default lang_de;
