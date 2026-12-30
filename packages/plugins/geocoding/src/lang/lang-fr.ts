/*!
 * @geoleaf-plugins/geocoding — French dictionary
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

const langGeocodingFr = {
    "geocoding.toolbar.button": "Recherche d’adresse",
    "geocoding.control.placeholder": "Rechercher une adresse…",
    "geocoding.control.hint": "Saisissez au moins {0} caractères.",
    "geocoding.control.clearAriaLabel": "Effacer la recherche",
    "geocoding.control.noResults": "Aucun résultat",
    "geocoding.kind.housenumber": "numéro",
    "geocoding.kind.street": "voie",
    "geocoding.kind.locality": "lieu-dit",
    "geocoding.kind.municipality": "commune",
    "geocoding.kind.city": "ville",
    "geocoding.kind.town": "ville",
    "geocoding.kind.village": "village",
    "geocoding.kind.suburb": "quartier",
    "geocoding.detail.adminLevel": "niveau administratif {level}",
    "geocoding.detail.adminLevel7": "arrondissement",
    "geocoding.detail.adminLevel6": "département",
};

/** The table of a language: the keys of the French one, and no other. */
export type LangDict = Record<keyof typeof langGeocodingFr, string>;

export default langGeocodingFr;
