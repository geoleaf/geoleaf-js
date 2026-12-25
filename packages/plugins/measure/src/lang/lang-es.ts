/*!
 * @geoleaf-plugins/measure — Spanish dictionary
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

const lang_es: Record<string, string> = {
    "measure.toolbar.button": "Medir y anotar",
    "measure.menu.title": "Herramientas de medición",
    "measure.aria.dragMenu": "Mover el menú de medición",
    "measure.aria.scrollUp": "Desplazar hacia arriba",
    "measure.aria.scrollDown": "Desplazar hacia abajo",
    "measure.menu.handle": "Mover menú",
    "measure.menu.close": "Cerrar",
    "measure.tool.distance": "Medir distancia",
    "measure.tool.rect": "Superficie — rectángulo",
    "measure.tool.circle": "Superficie — círculo",
    "measure.tool.polygon": "Superficie — polígono",
    "measure.tool.gps": "Medición GPS",
    "measure.tool.annotationTooltip": "Tooltip",
    "measure.unit.m": "m",
    "measure.unit.km": "km",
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
    "measure.recap.area": "Superficie",
    "measure.recap.perimeter": "Perímetro",
    "measure.recap.radius": "Radio",
    "measure.gps.unavailable": "Posición GPS no disponible.",
    "measure.gps.closePrompt":
        "Está cerca del punto de partida. ¿Cerrar como polígono para obtener el área?",
    "measure.gps.closeYes": "Cerrar",
    "measure.gps.closeNo": "Continuar",
    "measure.gps.tracking": "Seguimiento GPS activo…",
    "measure.gps.stop": "Detener seguimiento",
    "measure.btn.clear": "Borrar",
    "measure.btn.export": "Exportar GeoJSON",
    "measure.btn.linear": "Lineal",
    "measure.btn.surface": "Superficie",
    "measure.btn.annotation": "Anotación",
    "measure.annotation.tooltipPlaceholder": "Escriba una nota…",
    "measure.error.maxFeatures":
        "Número máximo de mediciones alcanzado ({max}). Borre algunas para continuar.",
    "measure.aria.distanceTool": "Herramienta de medición de distancia",
    "measure.aria.rectTool": "Herramienta de superficie rectangular",
    "measure.aria.circleTool": "Herramienta de superficie circular",
    "measure.aria.polygonTool": "Herramienta de superficie poligonal",
    "measure.aria.gpsTool": "Herramienta de medición GPS",
    "measure.aria.annotationTooltipTool": "Herramienta de tooltip",
    "measure.aria.clearBtn": "Borrar todas las mediciones",
    "measure.confirm.clearMessage": "¿Borrar todas las medidas? Esta acción es definitiva.",
    "measure.confirm.clearOk": "Borrar",
    "measure.confirm.cancel": "Cancelar",
    "measure.aria.exportBtn": "Exportar mediciones como GeoJSON",
    "measure.aria.deleteAnnotation": "Eliminar anotación",

    // Keyboard runs, result announced, names of the recap and of a label
    "measure.keyboard.prompt.rect": "Superficie rectángulo — dos esquinas opuestas",
    "measure.keyboard.prompt.circle": "Superficie círculo — el centro, luego un punto del borde",
    "measure.recap.caption": "Vértices de la medida en curso",
    "measure.annotation.textLabel": "Texto de la etiqueta",
    "measure.announce.distance": "Distancia medida: {length}",
    "measure.announce.area": "Superficie medida: {area}, perímetro {perimeter}",
};

export default lang_es;
