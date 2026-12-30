/*!
 * @geoleaf-plugins/measure — Italian dictionary
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import type { LangDict } from "./lang-fr.js";

const lang_it: LangDict = {
    "measure.toolbar.button": "Misurare",
    "measure.tool.distance": "Distanza",
    "measure.tool.rect": "Rettangolo",
    "measure.tool.circle": "Cerchio",
    "measure.tool.gps": "GPS",
    "measure.tool.annotationTooltip": "Etichetta",
    "measure.unit.m2": "m²",
    "measure.unit.ha": "ha",
    "measure.unit.km2": "km²",
    "measure.unit.auto": "automatica",
    "measure.unit.distance.current": "Unità di distanza: {unit}",
    "measure.unit.area.current": "Unità di superficie: {unit}",
    "measure.recap.header.index": "N°",
    "measure.recap.header.coord": "Coord X;Y",
    "measure.recap.header.length": "Lunghezza",
    "measure.recap.total": "Totale",
    "measure.recap.title": "Dettaglio",
    "measure.units.title": "Unità",
    "measure.gps.closePrompt":
        "Sei vicino al punto di partenza. Chiudere come poligono per ottenere l'area?",
    "measure.gps.closeYes": "Chiudi",
    "measure.btn.export": "Esporta in GeoJSON",
    "measure.annotation.tooltipPlaceholder": "Inserisci una nota…",
    "measure.error.maxFeatures":
        "Numero massimo di misure raggiunto ({max}). Cancella alcune per continuare.",
    "measure.confirm.clearMessage": "Cancellare tutte le misure? L'azione è definitiva.",
    "measure.confirm.clearOk": "Cancella",
    "measure.aria.deleteAnnotation": "Elimina annotazione",

    // Keyboard runs, result announced, names of the recap and of a label
    "measure.keyboard.prompt.rect": "Superficie rettangolo — due angoli opposti",
    "measure.keyboard.prompt.circle": "Superficie cerchio — il centro, poi un punto del bordo",
    "measure.recap.caption": "Vertici della misura in corso",
    "measure.annotation.textLabel": "Testo dell'etichetta",
    "measure.announce.distance": "Distanza misurata: {length}",
    "measure.announce.area": "Superficie misurata: {area}, perimetro {perimeter}",
    "measure.hint.pick": "Scegli una misura",
    "measure.hint.draw": "Disegna sulla mappa",
    "measure.error.notReady": "La mappa non è ancora pronta.",
};

export default lang_it;
