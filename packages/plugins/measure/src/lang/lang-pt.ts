/*!
 * @geoleaf-plugins/measure — Portuguese dictionary
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

const lang_pt: Record<string, string> = {
    "measure.toolbar.button": "Medir e anotar",
    "measure.menu.title": "Ferramentas de medição",
    "measure.aria.dragMenu": "Mover o menu de medição",
    "measure.aria.scrollUp": "Deslocar para cima",
    "measure.aria.scrollDown": "Deslocar para baixo",
    "measure.menu.handle": "Mover menu",
    "measure.menu.close": "Fechar",
    "measure.tool.distance": "Medir distância",
    "measure.tool.rect": "Superfície — retângulo",
    "measure.tool.circle": "Superfície — círculo",
    "measure.tool.polygon": "Superfície — polígono",
    "measure.tool.gps": "Medição GPS",
    "measure.tool.annotationTooltip": "Tooltip",
    "measure.unit.m": "m",
    "measure.unit.km": "km",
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
    "measure.recap.area": "Superfície",
    "measure.recap.perimeter": "Perímetro",
    "measure.recap.radius": "Raio",
    "measure.gps.unavailable": "Posição GPS indisponível.",
    "measure.gps.closePrompt":
        "Está perto do ponto de partida. Fechar como polígono para obter a área?",
    "measure.gps.closeYes": "Fechar",
    "measure.gps.closeNo": "Continuar",
    "measure.gps.tracking": "Rastreamento GPS ativo…",
    "measure.gps.stop": "Parar rastreamento",
    "measure.btn.clear": "Limpar",
    "measure.btn.export": "Exportar GeoJSON",
    "measure.btn.linear": "Linear",
    "measure.btn.surface": "Superfície",
    "measure.btn.annotation": "Anotação",
    "measure.annotation.tooltipPlaceholder": "Digite uma nota…",
    "measure.error.maxFeatures":
        "Número máximo de medições atingido ({max}). Limpe algumas para continuar.",
    "measure.aria.distanceTool": "Ferramenta de medição de distância",
    "measure.aria.rectTool": "Ferramenta de superfície retangular",
    "measure.aria.circleTool": "Ferramenta de superfície circular",
    "measure.aria.polygonTool": "Ferramenta de superfície poligonal",
    "measure.aria.gpsTool": "Ferramenta de medição GPS",
    "measure.aria.annotationTooltipTool": "Ferramenta de tooltip",
    "measure.aria.clearBtn": "Limpar todas as medições",
    "measure.confirm.clearMessage": "Apagar todas as medições? Esta ação é definitiva.",
    "measure.confirm.clearOk": "Apagar",
    "measure.confirm.cancel": "Cancelar",
    "measure.aria.exportBtn": "Exportar medições como GeoJSON",
    "measure.aria.deleteAnnotation": "Eliminar anotação",

    // Keyboard runs, result announced, names of the recap and of a label
    "measure.keyboard.prompt.rect": "Área retângulo — dois cantos opostos",
    "measure.keyboard.prompt.circle": "Área círculo — o centro, depois um ponto da borda",
    "measure.recap.caption": "Vértices da medida em curso",
    "measure.annotation.textLabel": "Texto da etiqueta",
    "measure.announce.distance": "Distância medida: {length}",
    "measure.announce.area": "Área medida: {area}, perímetro {perimeter}",
};

export default lang_pt;
