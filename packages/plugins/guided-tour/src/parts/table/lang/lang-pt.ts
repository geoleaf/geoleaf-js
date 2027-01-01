/*!
 * @geoleaf-plugins/guided-tour — Table, in Portuguese
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The Portuguese words of « Table », one of the files of the guided tour's texts.
 */

import type { PartTexts } from "./lang-fr.js";

/** What the steps of « Table » say in Portuguese. */
const pt: PartTexts = {
    "guided-tour.table.layer.title": "Escolha uma camada",
    "guided-tour.table.layer.text":
        "A tabela mostra os dados de uma camada, com uma linha por elemento. Escolha-a aqui, entre as que estão ligadas.",
    "guided-tour.table.search.title": "Pesquise na tabela",
    "guided-tour.table.search.text": "Escreva uma palavra: só ficam as linhas que a contêm.",
    "guided-tour.table.sort.title": "Ordene uma coluna",
    "guided-tour.table.sort.text":
        "Clique num título para ordenar a tabela. Clique outra vez para inverter a ordem.",
    "guided-tour.table.select.title": "Encontre uma linha no mapa",
    "guided-tour.table.select.text":
        "Selecione uma ou mais linhas e prima «Zoom para a seleção»: o mapa leva-o até lá. «Realçar» destaca-as.",
    "guided-tour.table.export.title": "Exporte os dados",
    "guided-tour.table.export.text":
        "Guarde as linhas apresentadas, só as que selecionar, ou toda a camada, num ficheiro para uma folha de cálculo ou outro programa de mapas.",
};

export default pt;
