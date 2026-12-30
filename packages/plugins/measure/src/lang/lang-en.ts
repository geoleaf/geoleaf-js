/*!
 * @geoleaf-plugins/measure — English dictionary
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import type { LangDict } from "./lang-fr.js";

const lang_en: LangDict = {
    "measure.toolbar.button": "Measure",
    "measure.tool.distance": "Distance",
    "measure.tool.rect": "Rectangle",
    "measure.tool.circle": "Circle",
    "measure.tool.gps": "GPS",
    "measure.tool.annotationTooltip": "Label",
    "measure.unit.m2": "m²",
    "measure.unit.ha": "ha",
    "measure.unit.km2": "km²",
    "measure.unit.auto": "automatic",
    "measure.unit.distance.current": "Distance unit: {unit}",
    "measure.unit.area.current": "Area unit: {unit}",
    "measure.recap.header.index": "#",
    "measure.recap.header.coord": "Coord X;Y",
    "measure.recap.header.length": "Length",
    "measure.recap.total": "Total",
    "measure.recap.title": "Details",
    "measure.units.title": "Units",
    "measure.gps.closePrompt": "You are near the starting point. Close as polygon to get area?",
    "measure.gps.closeYes": "Close",
    "measure.btn.export": "Export as GeoJSON",
    "measure.annotation.tooltipPlaceholder": "Enter note…",
    "measure.error.maxFeatures":
        "Maximum number of measures reached ({max}). Clear some to continue.",
    "measure.confirm.clearMessage": "Clear all measures? This cannot be undone.",
    "measure.confirm.clearOk": "Clear",
    "measure.aria.deleteAnnotation": "Delete annotation",

    // Keyboard runs, result announced, names of the recap and of a label
    "measure.keyboard.prompt.rect": "Rectangle area — two opposite corners",
    "measure.keyboard.prompt.circle": "Circle area — the centre, then a point of the edge",
    "measure.recap.caption": "Vertices of the measure under way",
    "measure.annotation.textLabel": "Label text",
    "measure.announce.distance": "Distance measured: {length}",
    "measure.announce.area": "Area measured: {area}, perimeter {perimeter}",
    "measure.hint.pick": "Choose a measure",
    "measure.hint.draw": "Draw on the map",
    "measure.error.notReady": "The map is not ready yet.",
};

export default lang_en;
