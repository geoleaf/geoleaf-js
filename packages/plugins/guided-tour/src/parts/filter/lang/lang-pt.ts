/*!
 * @geoleaf-plugins/guided-tour — Filters, in Portuguese
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The Portuguese words of « Filters », one of the files of the guided tour's texts.
 */

import type { PartTexts } from "./lang-fr.js";

/** What the steps of « Filters » say in Portuguese. */
const pt: PartTexts = {
    "guided-tour.filter.search.title": "Filtre por palavra",
    "guided-tour.filter.search.text":
        "Escreva um nome ou uma palavra: só ficam no mapa os elementos que a contêm.",
    "guided-tour.filter.criteria.title": "Escolha critérios",
    "guided-tour.filter.criteria.text":
        "Cada critério reduz o que o mapa mostra; com vários, só ficam os elementos que cumprem todos. No topo do painel, veja quantos restam e, se quiser, limpe todos os critérios.",
    "guided-tour.filter.proximity.title": "Veja só o que está perto de um lugar",
    "guided-tour.filter.proximity.text":
        "Escolha um ponto no mapa e uma distância: os elementos mais afastados deixam de aparecer.",
};

export default pt;
