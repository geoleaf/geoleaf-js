/*!
 * @geoleaf-plugins/measure — Portuguese dictionary
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import type { LangDict } from "./lang-fr.js";

const lang_pt: LangDict = {
    "measure.toolbar.button": "Medir",
    "measure.tool.distance": "Distância",
    "measure.tool.rect": "Retângulo",
    "measure.tool.circle": "Círculo",
    "measure.tool.gps": "GPS",
    "measure.tool.annotationTooltip": "Etiqueta",
    "measure.unit.m2": "m²",
    "measure.unit.ha": "ha",
    "measure.unit.km2": "km²",
    "measure.unit.auto": "automática",
    "measure.unit.distance.current": "Unidade de distância: {unit}",
    "measure.unit.area.current": "Unidade de área: {unit}",
    "measure.recap.header.index": "N°",
    "measure.recap.header.coord": "Coord X;Y",
    "measure.recap.header.length": "Comprimento",
    "measure.recap.total": "Total",
    "measure.recap.title": "Detalhe",
    "measure.units.title": "Unidades",
    "measure.gps.closePrompt":
        "Está perto do ponto de partida. Fechar como polígono para obter a área?",
    "measure.gps.closeYes": "Fechar",
    "measure.btn.export": "Exportar em GeoJSON",
    "measure.annotation.tooltipPlaceholder": "Digite uma nota…",
    "measure.error.maxFeatures":
        "Número máximo de medições atingido ({max}). Limpe algumas para continuar.",
    "measure.confirm.clearMessage": "Apagar todas as medições? Esta ação é definitiva.",
    "measure.confirm.clearOk": "Apagar",
    "measure.aria.deleteAnnotation": "Eliminar anotação",

    // Keyboard runs, result announced, names of the recap and of a label
    "measure.keyboard.prompt.rect": "Área retângulo — dois cantos opostos",
    "measure.keyboard.prompt.circle": "Área círculo — o centro, depois um ponto da borda",
    "measure.recap.caption": "Vértices da medida em curso",
    "measure.annotation.textLabel": "Texto da etiqueta",
    "measure.announce.distance": "Distância medida: {length}",
    "measure.announce.area": "Área medida: {area}, perímetro {perimeter}",
    "measure.hint.pick": "Escolha uma medida",
    "measure.hint.draw": "Desenhe no mapa",
    "measure.error.notReady": "O mapa ainda não está pronto.",
};

export default lang_pt;
