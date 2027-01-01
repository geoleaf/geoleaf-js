/*!
 * @geoleaf-plugins/guided-tour — French dictionary
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/** What the windows and the bubble of the tour say. The model of the other languages: a missing or an extra key does not compile. */
const fr = {
    "guided-tour.welcome.title": "Voulez-vous lancer la prise en main ?",
    "guided-tour.welcome.text":
        "En quelques étapes, la visite vous montre l'essentiel : la carte, les couches, la recherche et les fiches. Vous la retrouverez à tout moment dans les réglages.",
    "guided-tour.welcome.start": "Démarrer",
    "guided-tour.welcome.skip": "Passer",
    "guided-tour.welcome.chapters": "Tous les chapitres",
    "guided-tour.bubble.rank": "{0} sur {1}",
    "guided-tour.bubble.previous": "Précédent",
    "guided-tour.bubble.next": "Suivant",
    "guided-tour.bubble.finish": "Terminer",
    "guided-tour.bubble.quit": "Quitter la visite",
    "guided-tour.summary.title": "La visite, chapitre par chapitre",
    "guided-tour.summary.text":
        "Choisissez un sujet, ou suivez tout d'une traite. Vous pouvez quitter quand vous voulez.",
    "guided-tour.summary.all": "Tout suivre",
    "guided-tour.summary.seen": "Vu",
    "guided-tour.summary.step": "1 étape",
    "guided-tour.summary.steps": "{0} étapes",
    "guided-tour.chapter.essentials": "L'essentiel",
    "guided-tour.chapter.map": "La carte",
    "guided-tour.chapter.profiles": "Les profils",
    "guided-tour.chapter.themes": "Thèmes, couches et légende",
    "guided-tour.chapter.find": "Trouver",
    "guided-tour.chapter.cards": "Les fiches",
    "guided-tour.chapter.routes": "Se déplacer",
    "guided-tour.chapter.relief": "Le relief",
    "guided-tour.chapter.table": "Le tableau",
    "guided-tour.chapter.tools": "Mesurer et dessiner",
    "guided-tour.chapter.time": "Le temps",
    "guided-tour.chapter.share": "Partager et emporter",
    "guided-tour.chapter.settings": "Régler",
};

/** The table of a language: the keys of the French one, and no other. */
export type LangDict = Record<keyof typeof fr, string>;

export default fr;
