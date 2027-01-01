/*!
 * @geoleaf-plugins/navigation — German dictionary
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * German dictionary for `@geoleaf-plugins/navigation`.
 *
 * Flat, dotted keys merged into the host's i18n table at registration. A data module: every
 * key it declares exists in the sibling dictionaries, and the catalogue test holds the six
 * to the same key set and the same placeholders.
 */
import type { LangDict } from "./lang-fr.js";

// Keys MUST be flat and dotted: `GeoLeaf.I18n.getLabel` indexes the merged table directly
// and never splits on ".". `LangDict` makes a missing, extra or nested key a
// compile error rather than a silent fallback to French; keep it.
const langTemplateDe: LangDict = {
    "navigation.maneuver.depart": "Losfahren",
    "navigation.maneuver.arrive": "Ankunft",
    "navigation.maneuver.continue": "Geradeaus weiter",
    "navigation.maneuver.turn.left": "Links abbiegen",
    "navigation.maneuver.turn.right": "Rechts abbiegen",
    "navigation.maneuver.turn.slight-left": "Leicht links halten",
    "navigation.maneuver.turn.slight-right": "Leicht rechts halten",
    "navigation.maneuver.turn.sharp-left": "Scharf links abbiegen",
    "navigation.maneuver.turn.sharp-right": "Scharf rechts abbiegen",
    "navigation.maneuver.uturn": "Wenden",
    "navigation.maneuver.merge": "Einfädeln",
    "navigation.maneuver.fork.left": "An der Gabelung links halten",
    "navigation.maneuver.fork.right": "An der Gabelung rechts halten",
    "navigation.maneuver.on-ramp.left": "Auffahrt links nehmen",
    "navigation.maneuver.on-ramp.right": "Auffahrt rechts nehmen",
    "navigation.maneuver.off-ramp.left": "Ausfahrt links nehmen",
    "navigation.maneuver.off-ramp.right": "Ausfahrt rechts nehmen",
    "navigation.maneuver.roundabout": "In den Kreisverkehr fahren",
    "navigation.session.stop": "Navigation beenden",
    "navigation.session.voice": "Sprachansagen",
    "navigation.session.finish": "Beenden",
    "navigation.session.arrived": "Sie sind angekommen.",
    "navigation.session.stopReached": "Zwischenstopp erreicht.",
    "navigation.notice.road":
        "Die Straßenverkehrsordnung und die tatsächlichen Verhältnisse gehen der vorgeschlagenen Route vor.",
    "navigation.notice.path":
        "Gelände, Markierungen und Ihre Verfassung gehen der vorgeschlagenen Strecke vor.",
    "navigation.notice.background":
        "⚠️ Die Navigation stoppt, wenn Sie die App verlassen oder den Bildschirm sperren: Lassen Sie diese Seite im Vordergrund.",
    "navigation.notice.dismiss": "Verstanden",
    "navigation.voice.unit.metres": "Meter",
    "navigation.voice.unit.kilometres": "Kilometer",
    "navigation.voice.ahead": "In {0}: {1}",
    "navigation.maneuver.unknown": "Weiterfahren",
    "navigation.position.far":
        "Wir können Sie nicht in der Nähe der Route orten. Die Führung beginnt, sobald Sie sich ihr nähern.",
    "navigation.position.waiting": "Warten auf Ihren Standort …",
    "navigation.position.unsupported":
        "Dieses Gerät liefert keinen Standort: Die Navigation kann Ihnen nicht folgen.",
    "navigation.position.denied":
        "Standortzugriff verweigert – erlauben Sie ihn, um navigiert zu werden.",
    "navigation.position.unavailable": "Standort derzeit nicht gefunden – warte auf GPS.",
    "navigation.position.timeout": "Kein Standort empfangen – warte auf GPS.",
    "navigation.reroute.network":
        "Von der Route abgekommen – ohne Netz keine Neuberechnung. Die Navigation folgt weiter der vorbereiteten Route.",
    "navigation.reroute.timeout":
        "Von der Route abgekommen – der Routing-Dienst hat nicht rechtzeitig geantwortet. Automatischer neuer Versuch.",
    "navigation.reroute.no-route": "Von der Route abgekommen – keine Route von Ihrem Standort aus.",
    "navigation.reroute.out-of-reach": "Von der Route abgekommen – zu weit für den Routing-Dienst.",
    "navigation.reroute.unsupported-mode":
        "Von der Route abgekommen – der Dienst berechnet diese Fortbewegungsart nicht.",
    "navigation.reroute.refused": "Von der Route abgekommen – Neuberechnung vom Dienst abgelehnt.",
    "navigation.reroute.http":
        "Von der Route abgekommen – der Routing-Dienst hat einen Fehler gemeldet.",
    "navigation.reroute.malformed": "Von der Route abgekommen – unlesbare Antwort des Dienstes.",
    "navigation.circuit.away": "Abseits der Strecke",
    "navigation.circuit.back": "Zurück auf der Strecke",
    "navigation.circuit.remaining": "verbleibend",
    "navigation.circuit.travelled": "Zurückgelegt: {0}",
    "navigation.climb.left": "Noch bergauf: {0}",
    "navigation.climb.altitude": "Höhe: {0}",
    "navigation.climb.ahead": "Anstieg in {0}: ↗ {1}",
    "navigation.climb.under": "Noch ↗ {0} auf {1}",
    "navigation.climb.sayAhead": "Anstieg in {0}, {1} Höhenunterschied",
    "navigation.climb.sayUnder": "Im Anstieg, noch {0} Höhenunterschied auf {1}",
    "navigation.compass.n": "Norden",
    "navigation.compass.ne": "Nordosten",
    "navigation.compass.e": "Osten",
    "navigation.compass.se": "Südosten",
    "navigation.compass.s": "Süden",
    "navigation.compass.sw": "Südwesten",
    "navigation.compass.w": "Westen",
    "navigation.compass.nw": "Nordwesten",
};

export default langTemplateDe;
