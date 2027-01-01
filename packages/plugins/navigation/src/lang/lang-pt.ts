/*!
 * @geoleaf-plugins/navigation — Portuguese dictionary
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Portuguese dictionary for `@geoleaf-plugins/navigation`.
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
    "navigation.maneuver.depart": "Partida",
    "navigation.maneuver.arrive": "Chegada",
    "navigation.maneuver.continue": "Siga em frente",
    "navigation.maneuver.turn.left": "Vire à esquerda",
    "navigation.maneuver.turn.right": "Vire à direita",
    "navigation.maneuver.turn.slight-left": "Ligeiramente à esquerda",
    "navigation.maneuver.turn.slight-right": "Ligeiramente à direita",
    "navigation.maneuver.turn.sharp-left": "Vire acentuadamente à esquerda",
    "navigation.maneuver.turn.sharp-right": "Vire acentuadamente à direita",
    "navigation.maneuver.uturn": "Faça inversão de marcha",
    "navigation.maneuver.merge": "Entre na via",
    "navigation.maneuver.fork.left": "Mantenha-se à esquerda na bifurcação",
    "navigation.maneuver.fork.right": "Mantenha-se à direita na bifurcação",
    "navigation.maneuver.on-ramp.left": "Entre no acesso à esquerda",
    "navigation.maneuver.on-ramp.right": "Entre no acesso à direita",
    "navigation.maneuver.off-ramp.left": "Tome a saída à esquerda",
    "navigation.maneuver.off-ramp.right": "Tome a saída à direita",
    "navigation.maneuver.roundabout": "Entre na rotunda",
    "navigation.session.stop": "Parar a navegação",
    "navigation.session.voice": "Avisos de voz",
    "navigation.session.finish": "Terminar",
    "navigation.session.arrived": "Chegou.",
    "navigation.session.stopReached": "Paragem alcançada.",
    "navigation.notice.road":
        "O código da estrada e as condições reais prevalecem sobre a rota sugerida.",
    "navigation.notice.path":
        "O terreno, a sinalização e a sua capacidade prevalecem sobre o traçado sugerido.",
    "navigation.notice.background":
        "⚠️ A navegação para se sair da aplicação ou bloquear o ecrã: mantenha esta página em primeiro plano.",
    "navigation.notice.dismiss": "Entendido",
    "navigation.voice.unit.metres": "metros",
    "navigation.voice.unit.kilometres": "quilómetros",
    "navigation.voice.ahead": "Daqui a {0}, {1}",
    "navigation.maneuver.unknown": "Continue",
    "navigation.position.far":
        "Não conseguimos localizá-lo perto do itinerário. A orientação começará quando se aproximar dele.",
    "navigation.position.waiting": "A aguardar a sua posição…",
    "navigation.position.unsupported":
        "Este dispositivo não dá nenhuma posição: a navegação não o pode seguir.",
    "navigation.position.denied": "Localização recusada: autorize-a para ser guiado.",
    "navigation.position.unavailable": "Posição não encontrada por agora: a aguardar o GPS.",
    "navigation.position.timeout": "Nenhuma posição recebida: a aguardar o GPS.",
    "navigation.reroute.network":
        "Fora da rota: não é possível recalcular sem rede. A navegação continua na rota preparada.",
    "navigation.reroute.timeout":
        "Fora da rota: o serviço de rotas não respondeu a tempo. Nova tentativa automática.",
    "navigation.reroute.no-route": "Fora da rota: não há rota a partir da sua posição.",
    "navigation.reroute.out-of-reach": "Fora da rota: demasiado longe para o serviço de rotas.",
    "navigation.reroute.unsupported-mode":
        "Fora da rota: o serviço não calcula este modo de deslocação.",
    "navigation.reroute.refused": "Fora da rota: novo cálculo recusado pelo serviço.",
    "navigation.reroute.http": "Fora da rota: o serviço de rotas devolveu um erro.",
    "navigation.reroute.malformed": "Fora da rota: resposta ilegível do serviço.",
    "navigation.circuit.away": "Fora do circuito",
    "navigation.circuit.back": "De volta ao circuito",
    "navigation.circuit.remaining": "por percorrer",
    "navigation.circuit.travelled": "Percorrido: {0}",
    "navigation.climb.left": "Falta subir: {0}",
    "navigation.climb.altitude": "Altitude: {0}",
    "navigation.climb.ahead": "Subida em {0}: ↗ {1}",
    "navigation.climb.under": "Ainda ↗ {0} em {1}",
    "navigation.climb.sayAhead": "Subida em {0}, {1} de desnível",
    "navigation.climb.sayUnder": "Em subida, faltam {0} de desnível em {1}",
    "navigation.compass.n": "norte",
    "navigation.compass.ne": "nordeste",
    "navigation.compass.e": "leste",
    "navigation.compass.se": "sudeste",
    "navigation.compass.s": "sul",
    "navigation.compass.sw": "sudoeste",
    "navigation.compass.w": "oeste",
    "navigation.compass.nw": "noroeste",
};

export default langTemplatePt;
