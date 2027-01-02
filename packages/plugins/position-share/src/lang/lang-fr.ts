/*!
 * @geoleaf-plugins/position-share — French dictionary
 *
 * The plugin's user-visible strings in French: the toolbar button, and the badge that stays on
 * screen while a position is being shared. Registered at entry time so labels resolve during
 * boot, before anything reads them.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

// Keys MUST be flat and dotted ("<plugin>.toolbar.button"). `GeoLeaf.I18n.getLabel`
// indexes the merged table directly and never splits on "." — a nested dictionary
// resolves to nothing and silently falls back to French (audit C-5).
// `LangDict` makes a missing, extra or nested key a compile error rather than a
// runtime surprise; keep it.
const langTemplateFr = {
    "position-share.menu.panel": "Diffuser ma position",
    "position-share.status.emitting": "Partage de ma position en cours",
    "position-share.status.stopped": "Partage de ma position arrêté",
    "position-share.error.noGeolocation":
        "Le partage de position demande la géolocalisation, absente de cette application.",
    "position-share.error.modeOff": "Le partage de position est désactivé par le profil.",
    "position-share.error.noChannel":
        "Le canal temps réel n'est pas connecté : la position ne peut pas être partagée.",
    "position-share.error.notConfigured":
        "La configuration du partage de position est incomplète : la position ne peut pas être partagée.",
    "position-share.error.originRefused":
        "L'application n'autorise pas cette destination : aucune position n'y est envoyée.",
    "position-share.error.refused": "Le serveur a refusé la position : le partage est arrêté.",
    "position-share.panel.note": "Un bandeau reste affiché tant que le partage est actif.",
};

/** The table of a language: the keys of the French one, and no other. */
export type LangDict = Record<keyof typeof langTemplateFr, string>;

export default langTemplateFr;
