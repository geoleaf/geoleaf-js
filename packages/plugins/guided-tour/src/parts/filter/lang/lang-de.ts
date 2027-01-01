/*!
 * @geoleaf-plugins/guided-tour — Filters, in German
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The German words of « Filters », one of the files of the guided tour's texts.
 */

import type { PartTexts } from "./lang-fr.js";

/** What the steps of « Filters » say in German. */
const de: PartTexts = {
    "guided-tour.filter.search.title": "Filtern Sie nach einem Wort",
    "guided-tour.filter.search.text":
        "Geben Sie einen Namen oder ein Wort ein: Auf der Karte bleiben nur die Objekte, die dazu passen.",
    "guided-tour.filter.criteria.title": "Wählen Sie Kriterien",
    "guided-tour.filter.criteria.text":
        "Jedes Kriterium grenzt die Anzeige ein; bei mehreren bleiben nur Objekte, die alle erfüllen. Oben im Bereich sehen Sie, wie viele es sind, und können alle Kriterien löschen.",
    "guided-tour.filter.proximity.title": "Behalten Sie nur, was in der Nähe liegt",
    "guided-tour.filter.proximity.text":
        "Wählen Sie einen Punkt auf der Karte und eine Entfernung: Weiter entfernte Objekte werden ausgeblendet.",
};

export default de;
