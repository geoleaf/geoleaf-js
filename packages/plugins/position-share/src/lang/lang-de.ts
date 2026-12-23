/*!
 * @geoleaf-plugins/position-share — German dictionary
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * German dictionary for `@geoleaf-plugins/position-share`.
 *
 * Flat, dotted keys merged into the host's i18n table at registration. A data module: every
 * key it declares exists in the sibling dictionaries, and the catalogue test holds the six
 * to the same key set and the same placeholders.
 */

// Keys MUST be flat and dotted: `GeoLeaf.I18n.getLabel` indexes the merged table directly
// and never splits on ".". `satisfies Record<string, string>` makes a nested entry a
// compile error rather than a silent fallback to French; keep it.
const langTemplateDe = {
    "position-share.toolbar.button": "Teilen",
    "position-share.status.emitting": "Mein Standort wird geteilt",
    "position-share.status.stopped": "Standortfreigabe beendet",
    "position-share.error.noGeolocation":
        "Das Teilen Ihres Standorts erfordert die Ortung, über die diese Anwendung nicht verfügt.",
    "position-share.error.modeOff": "Das Teilen des Standorts ist im Profil ausgeschaltet.",
    "position-share.error.noChannel":
        "Der Echtzeitkanal ist nicht verbunden: Der Standort kann nicht geteilt werden.",
    "position-share.error.notConfigured":
        "Die Konfiguration der Standortfreigabe ist unvollständig: Der Standort kann nicht geteilt werden.",
    "position-share.error.refused":
        "Der Server hat den Standort abgelehnt: die Freigabe ist beendet.",
} satisfies Record<string, string>;

export default langTemplateDe;
