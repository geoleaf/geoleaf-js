/*!
 * @geoleaf-plugins/guided-tour — Drawing, in Portuguese
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The Portuguese words of « Drawing », one of the files of the guided tour's texts.
 */

import type { PartTexts } from "./lang-fr.js";

/** What the steps of « Drawing » say in Portuguese. */
const pt: PartTexts = {
    "guided-tour.editor.choose.title": "Adicione um elemento ao mapa",
    "guided-tour.editor.choose.text":
        "Escolha uma forma: ponto, linha ou polígono. As formas disponíveis dependem das camadas ligadas.",
    "guided-tour.editor.draw.title": "Desenhe o elemento",
    "guided-tour.editor.draw.text":
        "Clique ou toque no mapa para colocar um ponto. Numa linha ou num polígono, marque cada vértice e termine com um duplo clique ou toque. Preencha o formulário: nada fica gravado até guardar.",
    "guided-tour.editor.export.title": "Guarde os seus desenhos num ficheiro",
    "guided-tour.editor.export.text":
        "Este botão guarda num ficheiro tudo o que adicionou ou alterou desde que abriu o mapa.",
};

export default pt;
