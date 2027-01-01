/*!
 * @geoleaf-plugins/routing — German dictionary
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * German dictionary for `@geoleaf-plugins/routing`.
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
    "routing.toolbar.button": "Route",
    "routing.add.field": "Adresse oder Koordinaten (Breite, Länge)",
    "routing.add.picking": "Eingabe beenden",
    "routing.add.hint":
        "Auf die Karte klicken, um Stopps hinzuzufügen. Der erste ist der Start, der letzte das Ziel.",
    "routing.add.notCoordinates":
        "Geben Sie eine Adresse ein oder Koordinaten in der Form „Breite, Länge“.",
    "routing.add.outOfRange":
        "Diese Koordinaten sind kein Ort: Die Breite reicht von −90 bis 90, die Länge von −180 bis 180.",
    "routing.add.noMatch": "Kein Ort entspricht dieser Suche.",
    "routing.add.searchFailed":
        "Die Adresssuche hat nicht geantwortet. Versuchen Sie es erneut oder geben Sie Koordinaten ein.",
    "routing.panel.clear": "Route löschen",
    "routing.panel.compute": "Berechnen",
    "routing.panel.startGuidance": "Navigation starten",
    "routing.panel.exportGpx": "Als GPX exportieren",
    "routing.panel.empty": "Noch keine Wegpunkte. Fügen Sie einen Start und ein Ziel hinzu.",
    "routing.step.origin": "Start",
    "routing.step.destination": "Ziel",
    "routing.step.moveUp": "„{name}“ nach oben",
    "routing.step.moveDown": "„{name}“ nach unten",
    "routing.step.remove": "„{name}“ entfernen",
    "routing.steps.label": "Stationen der Route",
    "routing.step.moved": "„{name}“, Position {rank} von {count}",
    "routing.mode.hike": "Wandern",
    "routing.leg.straight": "Luftlinie",
    "routing.straight.leg": "Kein Weg gefunden: Die beiden Punkte wurden direkt verbunden.",
    "routing.straight.gap":
        "Das Wegenetz endet vor einem Wegpunkt: Die Lücke ist als gerade Linie gezeichnet.",
    "routing.origin.off":
        "GPS ist nicht aktiv: Tippen Sie auf „Ihr Standort“ oder wählen Sie einen Startpunkt.",
    "routing.step.missing": "Noch festzulegen",
    "routing.origin.you": "Ihr Standort",
    "routing.error.malformed": "Der Dienst hat eine unlesbare Antwort geliefert.",
    "routing.error.noRoute": "Keine Route zwischen diesen Punkten.",
    "routing.error.outOfReach":
        "Strecke zu lang oder außerhalb des vom Dienst abgedeckten Gebiets.",
    "routing.error.unsupportedMode": "Dieser Dienst berechnet diese Fortbewegungsart nicht.",
    "routing.error.capReached": "Höchstzahl an Wegpunkten erreicht.",
    "routing.error.noLayer":
        "Das Profil deklariert keine Ebene, auf der die Route gezeichnet werden kann.",
    "routing.error.originDenied": "Standort verweigert. Geben Sie einen Startpunkt ein.",
    "routing.error.originNoFix":
        "Standort noch unbekannt. Versuchen Sie es erneut oder geben Sie einen Startpunkt ein.",
    "routing.error.originUnavailable": "Die Ortung ist hier nicht verfügbar.",
    "routing.action.destination": "Hingehen",
    "routing.action.circuit": "Der Strecke folgen",
    "routing.action.gpx": "GPX",
    "routing.gpx.noAltitude": "Datei ohne vollständige Höhenangaben gespeichert.",
    "routing.gpx.notFound":
        "Diese Strecke ist auf der Karte nicht auffindbar und kann nicht exportiert werden.",
    "routing.gpx.failed":
        "Der Export konnte nicht geladen werden. Verbindung prüfen und erneut versuchen.",
    "routing.circuit.start": "Start von {0}",
    "routing.circuit.notFound":
        "Diese Strecke ist auf der Karte nicht auffindbar: Die Navigation kann nicht starten.",
    "routing.circuit.inPieces":
        "Diese Strecke besteht aus mehreren getrennten Teilen: Sie kann nicht durchgehend verfolgt werden.",
    "routing.circuit.noGuidance": "Die Navigation ist hier nicht verfügbar.",
};

export default langTemplateDe;
