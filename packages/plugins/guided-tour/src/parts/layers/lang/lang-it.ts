/*!
 * @geoleaf-plugins/guided-tour — Layers, in Italian
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The Italian words of « Layers », one of the files of the guided tour's texts.
 */

import type { PartTexts } from "./lang-fr.js";

/** What the steps of « Layers » say in Italian. */
const it: PartTexts = {
    "guided-tour.layers.switch.title": "Accendi o spegni un livello",
    "guided-tour.layers.switch.text":
        "Ogni riga è un livello: un insieme di elementi dello stesso tipo, mostrati insieme. L'interruttore lo mostra o lo nasconde subito.",
    "guided-tour.layers.group.title": "Apri un gruppo",
    "guided-tour.layers.group.text":
        "I livelli sono ordinati in gruppi. Fai clic su un titolo per aprire o chiudere il gruppo.",
    "guided-tour.layers.style.title": "Cambia l'aspetto di un livello",
    "guided-tour.layers.style.text":
        "Alcuni livelli si possono mostrare in più modi. Da questo elenco scegli che cosa rappresentano i colori.",
};

export default it;
