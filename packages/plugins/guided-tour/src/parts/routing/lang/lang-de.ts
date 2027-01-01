/*!
 * @geoleaf-plugins/guided-tour — Itinerary, in German
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The German words of « Itinerary », one of the files of the guided tour's texts.
 */

import type { PartTexts } from "./lang-fr.js";

/** What the steps of « Itinerary » say in German. */
const de: PartTexts = {
    "guided-tour.routing.mode.title": "Wählen Sie, wie Sie unterwegs sind",
    "guided-tour.routing.mode.text": "Auto, Fahrrad oder zu Fuß: Davon hängen Route und Dauer ab.",
    "guided-tour.routing.address.title": "Geben Sie Start und Ziel ein",
    "guided-tour.routing.address.text":
        "Geben Sie eine Adresse ein und wählen Sie einen Vorschlag. Wiederholen Sie das für den nächsten Ort. Sie brauchen mindestens einen Start und ein Ziel.",
    "guided-tour.routing.pick.title": "Oder setzen Sie Wegpunkte auf der Karte",
    "guided-tour.routing.pick.text":
        "Drücken Sie diese Schaltfläche und klicken oder tippen Sie dann auf die Karte: Jedes Mal kommt ein Wegpunkt hinzu. Drücken Sie die Schaltfläche erneut, wenn Sie fertig sind.",
    "guided-tour.routing.steps.title": "Lesen und ändern Sie die Route",
    "guided-tour.routing.steps.text":
        "Diese Route ist ein Beispiel und verschwindet, wenn Sie weitergehen. Jeder Wegpunkt zeigt Entfernung und Dauer. Sie können Wegpunkte verschieben oder entfernen und die Route neu berechnen.",
    "guided-tour.routing.export.title": "Nehmen Sie die Route mit",
    "guided-tour.routing.export.text":
        "Diese Schaltfläche speichert die Route als GPX-Datei. Sportuhren, GPS-Geräte und Wander-Apps können sie öffnen.",
};

export default de;
