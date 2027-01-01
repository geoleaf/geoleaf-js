/*!
 * @geoleaf-plugins/guided-tour — Isochrones, in Portuguese
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The Portuguese words of « Isochrones », one of the files of the guided tour's texts.
 */

import type { PartTexts } from "./lang-fr.js";

/** What the steps of « Isochrones » say in Portuguese. */
const pt: PartTexts = {
    "guided-tour.isochrone.choose.title": "Até onde pode ir em 15 minutos?",
    "guided-tour.isochrone.choose.text":
        "Escolha um modo de deslocação e uma ou mais durações. O mapa vai desenhar tudo o que consegue alcançar nesse tempo.",
    "guided-tour.isochrone.place.title": "Escolha o ponto de partida",
    "guided-tour.isochrone.place.text":
        "Clique ou toque no mapa: as zonas desenham-se à volta desse ponto, com uma cor por duração. Ficam visíveis até as remover no painel.",
};

export default pt;
