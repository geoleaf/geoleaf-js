/*!
 * @geoleaf-plugins/guided-tour — Offline, in Italian
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The Italian words of « Offline », one of the files of the guided tour's texts.
 */

import type { PartTexts } from "./lang-fr.js";

/** What the steps of « Offline » say in Italian. */
const it: PartTexts = {
    "guided-tour.offline-ui.ready.title": "Controlla se la mappa funziona offline",
    "guided-tour.offline-ui.ready.text":
        "Questo riquadro indica che cosa manca per usare la mappa senza connessione. Dagli un'occhiata prima di partire.",
    "guided-tour.offline-ui.download.title": "Scarica la mappa",
    "guided-tour.offline-ui.download.text":
        "Questo pulsante scarica la mappa sul tuo dispositivo. Per avere anche la mappa di base, scegli prima l'area che ti serve, più in alto nel pannello.",
    "guided-tour.offline-ui.sync.title": "Invia i dati inseriti",
    "guided-tour.offline-ui.sync.text":
        "Senza connessione, ciò che aggiungi resta in attesa sul dispositivo. Viene inviato quando torna la rete, o quando premi qui.",
};

export default it;
