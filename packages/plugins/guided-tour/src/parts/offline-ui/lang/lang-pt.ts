/*!
 * @geoleaf-plugins/guided-tour — Offline, in Portuguese
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The Portuguese words of « Offline », one of the files of the guided tour's texts.
 */

import type { PartTexts } from "./lang-fr.js";

/** What the steps of « Offline » say in Portuguese. */
const pt: PartTexts = {
    "guided-tour.offline-ui.ready.title": "Confirme que o mapa funciona sem rede",
    "guided-tour.offline-ui.ready.text":
        "Este quadro indica o que falta para usar o mapa sem ligação. Consulte-o antes de sair.",
    "guided-tour.offline-ui.download.title": "Transfira o mapa",
    "guided-tour.offline-ui.download.text":
        "Este botão transfere o mapa para o seu dispositivo. Para levar também o mapa base, escolha primeiro a zona pretendida, mais acima no painel.",
    "guided-tour.offline-ui.sync.title": "Envie o que registou",
    "guided-tour.offline-ui.sync.text":
        "Sem ligação, o que adicionou fica à espera no dispositivo. É enviado quando a rede voltar ou quando premir aqui.",
};

export default pt;
