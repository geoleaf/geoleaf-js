/*!
 * @geoleaf-plugins/guided-tour — Print, in Portuguese
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The Portuguese words of « Print », one of the files of the guided tour's texts.
 */

import type { PartTexts } from "./lang-fr.js";

/** What the steps of « Print » say in Portuguese. */
const pt: PartTexts = {
    "guided-tour.print.area.title": "Enquadre a página",
    "guided-tour.print.area.text":
        "Escolha no mapa a área a imprimir. A pré-visualização, acima, mostra a página.",
    "guided-tour.print.format.title": "Escolha o papel",
    "guided-tour.print.format.text":
        "Esta lista define o tamanho da página. Mais acima no painel, dê um título e escolha o que acompanha o mapa: legenda, escala, descrição.",
    "guided-tour.print.file.title": "Guarde a página",
    "guided-tour.print.file.text":
        "Escolha PDF para imprimir ou enviar a página, ou JPG para a inserir como imagem num documento.",
};

export default pt;
