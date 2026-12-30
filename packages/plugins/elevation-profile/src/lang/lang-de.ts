/*!
 * @geoleaf-plugins/elevation-profile — German dictionary
 *
 * The panel's strings in German, registered when the panel is fetched.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import type { LangDict } from "./lang-fr.js";

// Keys are flat and dotted: `getLabel` never splits on ".".
const panelDe: LangDict = {
    // The menu, the button, and what is said when the panel cannot be fetched
    "elevation-profile.menu.panel": "Höhenprofil",
    "elevation-profile.action.unavailable":
        "Das Profil konnte nicht geladen werden. Prüfen Sie die Verbindung und versuchen Sie es erneut.",

    // The panel
    "elevation-profile.panel.hint":
        "Öffnen Sie die Karte einer Strecke und rufen Sie dort das Höhenprofil auf.",
    "elevation-profile.figure.distance": "Länge",
    "elevation-profile.figure.ascent": "Aufstieg",
    "elevation-profile.figure.descent": "Abstieg",
    "elevation-profile.figure.lowest": "Tiefster Punkt",
    "elevation-profile.figure.highest": "Höchster Punkt",
    "elevation-profile.figure.walking": "Gehzeit",
    "elevation-profile.chart.end": "Ziel",
    "elevation-profile.cursor.label": "Position auf der Strecke",
    "elevation-profile.cursor.value": "{0} ab Start, Höhe {1}, Steigung {2}",
    "elevation-profile.key.title": "Steigung",
    "elevation-profile.key.between": "{0}–{1} %",
    "elevation-profile.key.over": "> {0} %",
    "elevation-profile.credits": "Höhendaten:",
    "elevation-profile.retry": "Erneut versuchen",
    "elevation-profile.state.loading": "Profil wird berechnet…",
    "elevation-profile.state.ready": "Profil angezeigt: {0}, {1} Aufstieg, {2} Abstieg.",
    "elevation-profile.refusal.notFound":
        "Diese Strecke ist auf der Karte nicht zu finden: Ihr Profil kann nicht berechnet werden.",
    "elevation-profile.refusal.notALine": "Dieses Element ist keine Strecke: Es hat kein Profil.",
    "elevation-profile.refusal.inPieces":
        "Diese Strecke besteht aus mehreren getrennten Teilen: Ihr Profil kann nicht durchgehend gezeichnet werden.",
    "elevation-profile.refusal.tooLong":
        "Diese Strecke ist zu lang, um ihr Profil hier zu berechnen.",
    "elevation-profile.refusal.unreachable":
        "Die Höhendaten konnten nicht gelesen werden. Prüfen Sie die Verbindung und versuchen Sie es erneut.",
    "elevation-profile.refusal.offline":
        "Profil offline nicht verfügbar: Es wurde bei keiner Offline-Vorbereitung gespeichert.",
    "elevation-profile.refusal.noElevation": "Für diese Strecke sind keine Höhendaten verfügbar.",
    "elevation-profile.refusal.disabled": "Das Höhenprofil ist auf dieser Karte deaktiviert.",
    "elevation-profile.kept.all": "Gespeicherte Höhenprofile: {0}.",
    "elevation-profile.kept.some": "Gespeicherte Höhenprofile: {0} von {1}.",
};

export default panelDe;
