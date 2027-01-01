/*!
 * @geoleaf-plugins/routing — Portuguese dictionary
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Portuguese dictionary for `@geoleaf-plugins/routing`.
 *
 * Flat, dotted keys merged into the host's i18n table at registration. A data module: every
 * key it declares exists in the sibling dictionaries, and the catalogue test holds the six
 * to the same key set and the same placeholders.
 */
import type { LangDict } from "./lang-fr.js";

// Keys MUST be flat and dotted: `GeoLeaf.I18n.getLabel` indexes the merged table directly
// and never splits on ".". `LangDict` makes a missing, extra or nested key a
// compile error rather than a silent fallback to French; keep it.
const langTemplatePt: LangDict = {
    "routing.toolbar.button": "Rota",
    "routing.add.field": "Endereço ou coordenadas (lat, lon)",
    "routing.add.picking": "Terminar",
    "routing.add.hint":
        "Clique no mapa para adicionar etapas. A primeira é a partida, a última a chegada.",
    "routing.add.notCoordinates":
        "Introduza um endereço, ou coordenadas na forma «latitude, longitude».",
    "routing.add.outOfRange":
        "Essas coordenadas não são um lugar: a latitude vai de −90 a 90 e a longitude de −180 a 180.",
    "routing.add.noMatch": "Nenhum lugar corresponde a essa pesquisa.",
    "routing.add.searchFailed":
        "A pesquisa de endereços não respondeu. Tente novamente ou introduza coordenadas.",
    "routing.panel.clear": "Limpar a rota",
    "routing.panel.compute": "Calcular",
    "routing.panel.startGuidance": "Iniciar a navegação",
    "routing.panel.exportGpx": "Exportar em GPX",
    "routing.panel.empty": "Ainda sem paragens. Adicione uma partida e um destino.",
    "routing.step.origin": "Partida",
    "routing.step.destination": "Destino",
    "routing.step.moveUp": "Subir «{name}»",
    "routing.step.moveDown": "Descer «{name}»",
    "routing.step.remove": "Remover «{name}»",
    "routing.steps.label": "Etapas do itinerário",
    "routing.step.moved": "«{name}», posição {rank} de {count}",
    "routing.mode.hike": "Caminhada",
    "routing.leg.straight": "em linha reta",
    "routing.straight.leg": "Nenhum caminho encontrado: os dois pontos foram ligados diretamente.",
    "routing.straight.gap":
        "A rede termina antes de uma etapa: o troço em falta é traçado em linha reta.",
    "routing.origin.off":
        "GPS não ativado: toque em «A sua posição» ou escolha um ponto de partida.",
    "routing.step.missing": "Por definir",
    "routing.origin.you": "A sua posição",
    "routing.error.malformed": "O serviço respondeu algo ilegível.",
    "routing.error.noRoute": "Não há rota entre estes pontos.",
    "routing.error.outOfReach": "Trajeto demasiado longo ou fora da zona coberta pelo serviço.",
    "routing.error.unsupportedMode": "Este serviço não calcula este modo de deslocação.",
    "routing.error.capReached": "Número máximo de paragens atingido.",
    "routing.error.noLayer": "O perfil não declara nenhuma camada onde desenhar a rota.",
    "routing.error.originDenied": "Posição recusada. Introduza um ponto de partida.",
    "routing.error.originNoFix":
        "Posição ainda desconhecida. Tente novamente ou introduza um ponto de partida.",
    "routing.error.originUnavailable": "A geolocalização não está disponível aqui.",
    "routing.action.destination": "Ir",
    "routing.action.circuit": "Seguir o traçado",
    "routing.action.gpx": "GPX",
    "routing.gpx.noAltitude": "Ficheiro guardado sem todas as altitudes.",
    "routing.gpx.notFound": "Este circuito não foi encontrado no mapa: não pode ser exportado.",
    "routing.gpx.failed":
        "Não foi possível carregar a exportação. Verifique a ligação e tente novamente.",
    "routing.circuit.start": "Início de {0}",
    "routing.circuit.notFound":
        "Este circuito não foi encontrado no mapa: a navegação não pode começar.",
    "routing.circuit.inPieces":
        "Este circuito está em várias partes separadas: não pode ser seguido de ponta a ponta.",
    "routing.circuit.noGuidance": "A navegação não está disponível aqui.",
};

export default langTemplatePt;
