/*!
 * @geoleaf-plugins/guided-tour — Drawing, in Italian
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The Italian words of « Drawing », one of the files of the guided tour's texts.
 */

import type { PartTexts } from "./lang-fr.js";

/** What the steps of « Drawing » say in Italian. */
const it: PartTexts = {
    "guided-tour.editor.choose.title": "Aggiungi un elemento alla mappa",
    "guided-tour.editor.choose.text":
        "Scegli una forma: punto, linea o poligono. Le forme disponibili dipendono dai livelli accesi.",
    "guided-tour.editor.draw.title": "Disegna l'elemento",
    "guided-tour.editor.draw.text":
        "Fai clic sulla mappa o toccala per posizionare un punto. Linee e poligoni si tracciano un vertice alla volta; un doppio clic o tocco li completa. Compila il modulo e salva, o il disegno andrà perso.",
    "guided-tour.editor.export.title": "Salva i tuoi disegni in un file",
    "guided-tour.editor.export.text":
        "Questo pulsante salva in un file tutto ciò che hai aggiunto o modificato da quando hai aperto la mappa.",
};

export default it;
