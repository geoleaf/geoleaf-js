/*!
 * @geoleaf-plugins/measure — Spanish dictionary
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import type { LangDict } from "./lang-fr.js";

const lang_es: LangDict = {
    "measure.toolbar.button": "Medir",
    "measure.tool.distance": "Distancia",
    "measure.tool.rect": "Rectángulo",
    "measure.tool.circle": "Círculo",
    "measure.tool.gps": "GPS",
    "measure.tool.annotationTooltip": "Etiqueta",
    "measure.unit.m2": "m²",
    "measure.unit.ha": "ha",
    "measure.unit.km2": "km²",
    "measure.unit.auto": "automática",
    "measure.unit.distance.current": "Unidad de distancia: {unit}",
    "measure.unit.area.current": "Unidad de superficie: {unit}",
    "measure.recap.header.index": "N°",
    "measure.recap.header.coord": "Coord X;Y",
    "measure.recap.header.length": "Longitud",
    "measure.recap.total": "Total",
    "measure.recap.title": "Detalle",
    "measure.units.title": "Unidades",
    "measure.gps.closePrompt":
        "Está cerca del punto de partida. ¿Cerrar como polígono para obtener el área?",
    "measure.gps.closeYes": "Cerrar",
    "measure.btn.export": "Exportar en GeoJSON",
    "measure.annotation.tooltipPlaceholder": "Escriba una nota…",
    "measure.error.maxFeatures":
        "Número máximo de mediciones alcanzado ({max}). Borre algunas para continuar.",
    "measure.confirm.clearMessage": "¿Borrar todas las medidas? Esta acción es definitiva.",
    "measure.confirm.clearOk": "Borrar",
    "measure.aria.deleteAnnotation": "Eliminar anotación",

    // Keyboard runs, result announced, names of the recap and of a label
    "measure.keyboard.prompt.rect": "Superficie rectángulo — dos esquinas opuestas",
    "measure.keyboard.prompt.circle": "Superficie círculo — el centro, luego un punto del borde",
    "measure.recap.caption": "Vértices de la medida en curso",
    "measure.annotation.textLabel": "Texto de la etiqueta",
    "measure.announce.distance": "Distancia medida: {length}",
    "measure.announce.area": "Superficie medida: {area}, perímetro {perimeter}",
    "measure.hint.pick": "Elija una medida",
    "measure.hint.draw": "Dibuje en el mapa",
    "measure.error.notReady": "El mapa aún no está listo.",
};

export default lang_es;
