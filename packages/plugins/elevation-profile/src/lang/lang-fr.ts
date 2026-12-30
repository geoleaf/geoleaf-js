/*!
 * @geoleaf-plugins/elevation-profile — French dictionary
 *
 * The panel's strings in French, registered when the panel is fetched.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

// Keys are flat and dotted: `getLabel` never splits on ".".
const panelFr = {
    // The menu, the button, and what is said when the panel cannot be fetched
    "elevation-profile.menu.panel": "Profil altimétrique",
    "elevation-profile.action.unavailable":
        "Le profil n'a pas pu être chargé. Vérifiez la connexion, puis réessayez.",

    // The panel
    "elevation-profile.panel.hint":
        "Ouvrez la fiche d'un circuit, puis demandez son profil altimétrique.",
    "elevation-profile.figure.distance": "Distance",
    "elevation-profile.figure.ascent": "Montée",
    "elevation-profile.figure.descent": "Descente",
    "elevation-profile.figure.lowest": "Point bas",
    "elevation-profile.figure.highest": "Point haut",
    "elevation-profile.figure.walking": "Durée de marche",
    "elevation-profile.chart.end": "Arrivée",
    "elevation-profile.cursor.label": "Position sur le tracé",
    "elevation-profile.cursor.value": "{0} depuis le départ, altitude {1}, pente {2}",
    "elevation-profile.key.title": "Pente",
    "elevation-profile.key.between": "{0}–{1} %",
    "elevation-profile.key.over": "> {0} %",
    "elevation-profile.credits": "Altitudes :",
    "elevation-profile.retry": "Réessayer",
    "elevation-profile.state.loading": "Calcul du profil…",
    "elevation-profile.state.ready": "Profil affiché : {0}, {1} de montée, {2} de descente.",
    "elevation-profile.refusal.notFound":
        "Ce tracé est introuvable sur la carte : son profil ne peut pas être calculé.",
    "elevation-profile.refusal.notALine": "Cet élément n'est pas un tracé : il n'a pas de profil.",
    "elevation-profile.refusal.inPieces":
        "Ce tracé est en plusieurs morceaux séparés : son profil ne peut pas être dessiné d'un bout à l'autre.",
    "elevation-profile.refusal.tooLong":
        "Ce tracé est trop long pour que son profil soit calculé ici.",
    "elevation-profile.refusal.unreachable":
        "Les altitudes n'ont pas pu être lues. Vérifiez la connexion, puis réessayez.",
    "elevation-profile.refusal.offline":
        "Profil indisponible hors réseau : il n'a pas été gardé lors d'une préparation hors ligne.",
    "elevation-profile.refusal.noElevation":
        "Aucune donnée d'altitude n'est disponible pour ce tracé.",
    "elevation-profile.refusal.disabled": "Le profil altimétrique est désactivé sur cette carte.",
    "elevation-profile.kept.all": "Profils altimétriques gardés : {0}.",
    "elevation-profile.kept.some": "Profils altimétriques gardés : {0} sur {1}.",
};

/** The table of a language: the keys of the French one, and no other. */
export type LangDict = Record<keyof typeof panelFr, string>;

export default panelFr;
