/*!
 * @geoleaf-plugins/measure — German dictionary
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

const lang_de: Record<string, string> = {
    "measure.toolbar.button": "Messen & Annotieren",
    "measure.menu.title": "Messwerkzeuge",
    "measure.aria.dragMenu": "Messmenü verschieben",
    "measure.aria.scrollUp": "Nach oben scrollen",
    "measure.aria.scrollDown": "Nach unten scrollen",
    "measure.menu.handle": "Menü verschieben",
    "measure.menu.close": "Schließen",
    "measure.tool.distance": "Distanz messen",
    "measure.tool.rect": "Fläche — Rechteck",
    "measure.tool.circle": "Fläche — Kreis",
    "measure.tool.polygon": "Fläche — Polygon",
    "measure.tool.gps": "GPS-Messung",
    "measure.tool.annotationTooltip": "Tooltip",
    "measure.unit.m": "m",
    "measure.unit.km": "km",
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
    "measure.recap.area": "Fläche",
    "measure.recap.perimeter": "Umfang",
    "measure.recap.radius": "Radius",
    "measure.gps.unavailable": "GPS-Position nicht verfügbar.",
    "measure.gps.closePrompt":
        "Sie sind in der Nähe des Startpunkts. Als Polygon schließen, um die Fläche zu erhalten?",
    "measure.gps.closeYes": "Schließen",
    "measure.gps.closeNo": "Weiter",
    "measure.gps.tracking": "GPS-Verfolgung aktiv…",
    "measure.gps.stop": "Verfolgung stoppen",
    "measure.btn.clear": "Löschen",
    "measure.btn.export": "GeoJSON exportieren",
    "measure.btn.linear": "Linear",
    "measure.btn.surface": "Fläche",
    "measure.btn.annotation": "Annotation",
    "measure.annotation.tooltipPlaceholder": "Notiz eingeben…",
    "measure.error.maxFeatures":
        "Maximale Anzahl an Messungen erreicht ({max}). Löschen Sie einige, um fortzufahren.",
    "measure.aria.distanceTool": "Distanzmesswerkzeug",
    "measure.aria.rectTool": "Rechteck-Flächenwerkzeug",
    "measure.aria.circleTool": "Kreis-Flächenwerkzeug",
    "measure.aria.polygonTool": "Polygon-Flächenwerkzeug",
    "measure.aria.gpsTool": "GPS-Messwerkzeug",
    "measure.aria.annotationTooltipTool": "Tooltip-Werkzeug",
    "measure.aria.clearBtn": "Alle Messungen löschen",
    "measure.confirm.clearMessage":
        "Alle Messungen löschen? Dies kann nicht rückgängig gemacht werden.",
    "measure.confirm.clearOk": "Löschen",
    "measure.confirm.cancel": "Abbrechen",
    "measure.aria.exportBtn": "Messungen als GeoJSON exportieren",
    "measure.aria.deleteAnnotation": "Anmerkung löschen",

    // Keyboard runs, result announced, names of the recap and of a label
    "measure.keyboard.prompt.rect": "Rechteckfläche — zwei gegenüberliegende Ecken",
    "measure.keyboard.prompt.circle": "Kreisfläche — der Mittelpunkt, dann ein Punkt des Randes",
    "measure.recap.caption": "Eckpunkte der laufenden Messung",
    "measure.annotation.textLabel": "Text der Beschriftung",
    "measure.announce.distance": "Gemessene Strecke: {length}",
    "measure.announce.area": "Gemessene Fläche: {area}, Umfang {perimeter}",
};

export default lang_de;
