/*!
 * @geoleaf-plugins/timeline — French dictionary
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/** The words of the bar in French. Keys are flat and dotted: the core never splits them on the dot. */
const lang_fr = {
    "timeline.bar": "Frise temporelle",
    "timeline.play": "Lire",
    "timeline.pause": "Mettre en pause",
    "timeline.previous": "Date précédente",
    "timeline.next": "Date suivante",
    "timeline.cursor": "Date affichée",
    "timeline.speed": "Vitesse",
    "timeline.loop": "Lire en boucle",
    "timeline.missing": "« {0} » : rien n'est arrivé pour {1}.",
    "timeline.now": "Maintenant",
    "timeline.forecast": "Prévision",
    "timeline.settings": "Échelle et période",
    "timeline.scale": "Échelle",
    "timeline.scale.data": "Dates des données",
    "timeline.scale.P1D": "Jour",
    "timeline.scale.P1W": "Semaine",
    "timeline.scale.P1M": "Mois",
    "timeline.scale.P3M": "Trimestre",
    "timeline.scale.P6M": "Semestre",
    "timeline.scale.P1Y": "Année",
    "timeline.start": "Début",
    "timeline.end": "Fin",
    "timeline.reset": "Rétablir",
    "timeline.refused.outside": "Aucune date dans cette période.",
    "timeline.refused.reversed": "La fin vient avant le début.",
    "timeline.refused.too-many":
        "Trop de dates : choisissez une échelle plus grande ou une période plus courte.",
    "timeline.at.week": "Sem. du {0}",
    "timeline.at.quarter": "T{0} {1}",
    "timeline.at.semester": "S{0} {1}",
};

/** The table of a language: the keys of the French one, and no other. */
export type LangDict = Record<keyof typeof lang_fr, string>;

export default lang_fr;
