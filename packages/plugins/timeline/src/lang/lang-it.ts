/*!
 * @geoleaf-plugins/timeline — Italian dictionary
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/** The words of the bar in Italian. Keys are flat and dotted: the core never splits them on the dot. */
import type { LangDict } from "./lang-fr.js";

const lang_it: LangDict = {
    "timeline.bar": "Linea del tempo",
    "timeline.play": "Riproduci",
    "timeline.pause": "Metti in pausa",
    "timeline.previous": "Data precedente",
    "timeline.next": "Data successiva",
    "timeline.cursor": "Data mostrata",
    "timeline.speed": "Velocità",
    "timeline.loop": "Riproduci in ciclo",
    "timeline.missing": "«{0}»: non è arrivato nulla per {1}.",
    "timeline.now": "Adesso",
    "timeline.forecast": "Previsione",
    "timeline.settings": "Scala e periodo",
    "timeline.scale": "Scala",
    "timeline.scale.data": "Date dei dati",
    "timeline.scale.P1D": "Giorno",
    "timeline.scale.P1W": "Settimana",
    "timeline.scale.P1M": "Mese",
    "timeline.scale.P3M": "Trimestre",
    "timeline.scale.P6M": "Semestre",
    "timeline.scale.P1Y": "Anno",
    "timeline.start": "Inizio",
    "timeline.end": "Fine",
    "timeline.reset": "Ripristina",
    "timeline.refused.outside": "Nessuna data in questo periodo.",
    "timeline.refused.reversed": "La fine precede l'inizio.",
    "timeline.refused.too-many": "Troppe date: scegli una scala più grande o un periodo più breve.",
    "timeline.at.week": "Sett. del {0}",
    "timeline.at.quarter": "T{0} {1}",
    "timeline.at.semester": "S{0} {1}",
};

export default lang_it;
