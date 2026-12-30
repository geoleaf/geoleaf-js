/*!
 * @geoleaf-plugins/measure — German dictionary
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import type { LangDict } from "./lang-fr.js";

const lang_de: LangDict = {
    "measure.toolbar.button": "Messen",
    "measure.tool.distance": "Strecke",
    "measure.tool.rect": "Rechteck",
    "measure.tool.circle": "Kreis",
    "measure.tool.gps": "GPS",
    "measure.tool.annotationTooltip": "Beschriftung",
    "measure.unit.m2": "m²",
    "measure.unit.ha": "ha",
    "measure.unit.km2": "km²",
    "measure.unit.auto": "automatisch",
    "measure.unit.distance.current": "Längeneinheit: {unit}",
    "measure.unit.area.current": "Flächeneinheit: {unit}",
    "measure.recap.header.index": "Nr.",
    "measure.recap.header.coord": "Koord. X;Y",
    "measure.recap.header.length": "Länge",
    "measure.recap.total": "Gesamt",
    "measure.recap.title": "Details",
    "measure.units.title": "Einheiten",
    "measure.gps.closePrompt":
        "Sie sind in der Nähe des Startpunkts. Als Polygon schließen, um die Fläche zu erhalten?",
    "measure.gps.closeYes": "Schließen",
    "measure.btn.export": "Als GeoJSON exportieren",
    "measure.annotation.tooltipPlaceholder": "Notiz eingeben…",
    "measure.error.maxFeatures":
        "Maximale Anzahl an Messungen erreicht ({max}). Löschen Sie einige, um fortzufahren.",
    "measure.confirm.clearMessage":
        "Alle Messungen löschen? Dies kann nicht rückgängig gemacht werden.",
    "measure.confirm.clearOk": "Löschen",
    "measure.aria.deleteAnnotation": "Anmerkung löschen",

    // Keyboard runs, result announced, names of the recap and of a label
    "measure.keyboard.prompt.rect": "Rechteckfläche — zwei gegenüberliegende Ecken",
    "measure.keyboard.prompt.circle": "Kreisfläche — der Mittelpunkt, dann ein Punkt des Randes",
    "measure.recap.caption": "Eckpunkte der laufenden Messung",
    "measure.annotation.textLabel": "Text der Beschriftung",
    "measure.announce.distance": "Gemessene Strecke: {length}",
    "measure.announce.area": "Gemessene Fläche: {area}, Umfang {perimeter}",
    "measure.hint.pick": "Messung wählen",
    "measure.hint.draw": "Auf der Karte zeichnen",
    "measure.error.notReady": "Die Karte ist noch nicht bereit.",
};

export default lang_de;
