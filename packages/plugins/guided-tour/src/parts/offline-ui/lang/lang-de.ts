/*!
 * @geoleaf-plugins/guided-tour — Offline, in German
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The German words of « Offline », one of the files of the guided tour's texts.
 */

import type { PartTexts } from "./lang-fr.js";

/** What the steps of « Offline » say in German. */
const de: PartTexts = {
    "guided-tour.offline-ui.ready.title": "Prüfen Sie, ob die Karte offline läuft",
    "guided-tour.offline-ui.ready.text":
        "Hier sehen Sie, was noch fehlt, um die Karte ohne Verbindung zu nutzen. Schauen Sie nach, bevor Sie aufbrechen.",
    "guided-tour.offline-ui.download.title": "Laden Sie die Karte herunter",
    "guided-tour.offline-ui.download.text":
        "Diese Schaltfläche lädt die Karte auf Ihr Gerät. Soll die Hintergrundkarte dabei sein, wählen Sie zuerst weiter oben den gewünschten Ausschnitt.",
    "guided-tour.offline-ui.sync.title": "Senden Sie Ihre Eingaben",
    "guided-tour.offline-ui.sync.text":
        "Ohne Verbindung warten Ihre Eingaben auf dem Gerät. Sie werden gesendet, sobald das Netz zurück ist oder wenn Sie hier drücken.",
};

export default de;
