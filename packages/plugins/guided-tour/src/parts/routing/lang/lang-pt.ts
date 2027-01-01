/*!
 * @geoleaf-plugins/guided-tour — Itinerary, in Portuguese
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The Portuguese words of « Itinerary », one of the files of the guided tour's texts.
 */

import type { PartTexts } from "./lang-fr.js";

/** What the steps of « Itinerary » say in Portuguese. */
const pt: PartTexts = {
    "guided-tour.routing.mode.title": "Indique como se desloca",
    "guided-tour.routing.mode.text":
        "De carro, de bicicleta ou a pé: o trajeto e a duração dependem desta escolha.",
    "guided-tour.routing.address.title": "Indique a partida e o destino",
    "guided-tour.routing.address.text":
        "Escreva um endereço e escolha uma sugestão; depois, faça o mesmo para o lugar seguinte. São precisos, pelo menos, uma partida e um destino.",
    "guided-tour.routing.pick.title": "Ou marque as etapas no mapa",
    "guided-tour.routing.pick.text":
        "Prima este botão e, depois, clique ou toque no mapa: cada toque adiciona uma etapa. Prima de novo o botão para terminar.",
    "guided-tour.routing.steps.title": "Leia e altere o trajeto",
    "guided-tour.routing.steps.text":
        "Este trajeto é um exemplo e desaparece quando continuar a visita. Cada etapa indica a distância e a duração. Pode movê-la ou removê-la e voltar a calcular.",
    "guided-tour.routing.export.title": "Leve o trajeto consigo",
    "guided-tour.routing.export.text":
        "Este botão guarda o trajeto num ficheiro GPX, que pode abrir num relógio, num GPS ou numa aplicação de caminhadas.",
};

export default pt;
