/*!
 * @geoleaf-plugins/position-share — Portuguese dictionary
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Portuguese dictionary for `@geoleaf-plugins/position-share`.
 *
 * Flat, dotted keys merged into the host's i18n table at registration. A data module: every
 * key it declares exists in the sibling dictionaries, and the catalogue test holds the six
 * to the same key set and the same placeholders.
 */

// Keys MUST be flat and dotted: `GeoLeaf.I18n.getLabel` indexes the merged table directly
// and never splits on ".". `satisfies Record<string, string>` makes a nested entry a
// compile error rather than a silent fallback to French; keep it.
const langTemplatePt = {
    "position-share.toolbar.button": "Partilhar",
    "position-share.status.emitting": "A partilhar a minha posição",
    "position-share.status.stopped": "Partilha da minha posição terminada",
    "position-share.error.noGeolocation":
        "Partilhar a sua posição requer a geolocalização, que esta aplicação não tem.",
    "position-share.error.modeOff": "A partilha da posição está desativada pelo perfil.",
    "position-share.error.noChannel":
        "O canal em tempo real não está ligado: não é possível partilhar a posição.",
    "position-share.error.notConfigured":
        "A configuração da partilha de posição está incompleta: não é possível partilhar a posição.",
    "position-share.error.refused": "O servidor recusou a posição: a partilha terminou.",
} satisfies Record<string, string>;

export default langTemplatePt;
