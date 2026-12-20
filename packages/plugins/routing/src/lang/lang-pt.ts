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

// Keys MUST be flat and dotted: `GeoLeaf.I18n.getLabel` indexes the merged table directly
// and never splits on ".". `satisfies Record<string, string>` makes a nested entry a
// compile error rather than a silent fallback to French; keep it.
const langTemplatePt = {
    "routing.toolbar.button": "Rota",
    "routing.panel.title": "Rota",
    "routing.panel.close": "Fechar",
    "routing.add.field": "Endereço ou coordenadas (lat, lon)",
    "routing.add.submit": "Adicionar",
    "routing.add.pick": "Escolher no mapa",
    "routing.add.picking": "Clique no mapa…",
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
    "routing.panel.empty": "Ainda sem paragens. Adicione uma partida e um destino.",
    "routing.step.origin": "Partida",
    "routing.step.via": "Paragem",
    "routing.step.destination": "Destino",
    "routing.step.moveUp": "Subir «{name}»",
    "routing.step.moveDown": "Descer «{name}»",
    "routing.step.remove": "Remover «{name}»",
    "routing.steps.label": "Etapas do itinerário",
    "routing.step.moved": "«{name}», posição {rank} de {count}",
    "routing.mode.label": "Modo de deslocação",
    "routing.mode.car": "Carro",
    "routing.mode.foot": "A pé",
    "routing.mode.bike": "Bicicleta",
    "routing.mode.hike": "Caminhada",
    "routing.leg.straight": "em linha reta",
    "routing.straight.leg": "Nenhum caminho encontrado: os dois pontos foram ligados diretamente.",
    "routing.straight.gap":
        "A rede termina antes de uma etapa: o troço em falta é traçado em linha reta.",
    "routing.origin.you": "A sua posição",
    "routing.error.timeout": "O serviço de rotas não respondeu a tempo. Tente novamente.",
    "routing.error.network": "Não foi possível enviar o pedido. Verifique a sua ligação.",
    "routing.error.http": "O serviço de rotas recusou o pedido.",
    "routing.error.malformed": "O serviço respondeu algo ilegível.",
    "routing.error.noRoute": "Não há rota entre estes pontos.",
    "routing.error.outOfReach": "Trajeto demasiado longo ou fora da zona coberta pelo serviço.",
    "routing.error.refused": "A configuração do serviço de rotas foi recusada.",
    "routing.error.capReached": "Número máximo de paragens atingido.",
    "routing.error.noLayer": "O perfil não declara nenhuma camada onde desenhar a rota.",
    "routing.error.originDenied": "Posição recusada. Introduza um ponto de partida.",
    "routing.error.originNoFix":
        "Posição ainda desconhecida. Tente novamente ou introduza um ponto de partida.",
    "routing.error.originUnavailable": "A geolocalização não está disponível aqui.",
    "routing.action.destination": "Ir",
    "routing.action.circuit": "Começar",
    "routing.circuit.start": "Início de {0}",
    "routing.circuit.notFound":
        "Este circuito não foi encontrado no mapa: a navegação não pode começar.",
    "routing.circuit.inPieces":
        "Este circuito está em várias partes separadas: não pode ser seguido de ponta a ponta.",
    "routing.circuit.noGuidance": "A navegação não está disponível aqui.",
} satisfies Record<string, string>;

export default langTemplatePt;
