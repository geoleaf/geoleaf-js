/*!
 * @geoleaf-plugins/isochrone — French dictionary
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * French dictionary for `@geoleaf-plugins/isochrone`.
 *
 * Flat, dotted keys merged into the host's i18n table at registration. It is a data module:
 * no logic lives here, and every key it declares must exist in the sibling dictionaries —
 * a key present in one language only falls back silently, which reads as a translation bug
 * long after the fact. `{name}` placeholders are filled where the label is read.
 */

// Keys MUST be flat and dotted ("<plugin>.toolbar.button"). `GeoLeaf.I18n.getLabel`
// indexes the merged table directly and never splits on "." — a nested dictionary
// resolves to nothing and silently falls back to French.
// `LangDict` makes a missing, extra or nested key a compile error rather than a
// runtime surprise; keep it.
const langTemplateFr = {
    "isochrone.toolbar.button": "Isochrones",
    "isochrone.form.minutes": "{minutes} min",
    "isochrone.form.durations": "Durées",
    "isochrone.form.pick": "Placer le point",
    "isochrone.form.pickPrompt": "Origine des zones",
    "isochrone.form.myPosition": "Ma position",
    "isochrone.origin.label": "Point de départ",
    "isochrone.status.computing": "Calcul en cours…",
    "isochrone.status.locating": "Recherche de votre position…",
    "isochrone.status.picking": "Cliquez sur la carte",
    "isochrone.status.pickingPointer": "Désignez le point",
    "isochrone.status.done": "Zones ajoutées : {count}",
    "isochrone.status.cancelled": "Calcul annulé",
    "isochrone.status.cleared": "Toutes les zones sont supprimées",
    "isochrone.list.label": "Zones affichées",
    "isochrone.list.empty": "Aucune zone affichée",
    "isochrone.list.clear": "Tout supprimer",
    "isochrone.list.row": "{minutes} min · {mode}",
    "isochrone.list.zone": "Zone à {minutes} min",
    "isochrone.list.color": "Couleur — {row}",
    "isochrone.list.opacity": "Transparence — {row}",
    "isochrone.list.hide": "Masquer — {row}",
    "isochrone.list.up": "Monter — {row}",
    "isochrone.list.down": "Descendre — {row}",
    "isochrone.list.remove": "Supprimer — {row}",
    "isochrone.list.moved": "{row} : rang {rank} sur {count}",
    "isochrone.error.httpCode": "Le moteur a refusé la demande (statut {status}, code {code})",
    "isochrone.error.malformed": "La réponse du moteur est illisible",
    "isochrone.error.unsupportedMode": "Ce service ne calcule pas ce mode de déplacement",
    "isochrone.error.noMap": "Aucune carte n'est affichée",
    "isochrone.error.busy": "Un calcul est déjà en cours",
    "isochrone.error.tooLong": "Durée limitée à {limit} minutes par ce moteur",
    "isochrone.error.tooLong_one": "Durée limitée à 1 minute par ce moteur",
    "isochrone.error.capReached": "Limite de {limit} couches atteinte",
    "isochrone.error.capReached_one": "Limite de 1 couche atteinte",
    "isochrone.error.invalid":
        "La demande est illisible : vérifiez le point, le mode et les durées",
    "isochrone.error.noDuration": "Choisissez au moins une durée",
    "isochrone.error.noPosition": "Position indisponible — GPS refusé, absent ou trop lent",
};

/** The table of a language: the keys of the French one, and no other. */
export type LangDict = Record<keyof typeof langTemplateFr, string>;

export default langTemplateFr;
