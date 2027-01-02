/*!
 * @geoleaf-plugins/position-share — Spanish dictionary
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Spanish dictionary for `@geoleaf-plugins/position-share`.
 *
 * Flat, dotted keys merged into the host's i18n table at registration. A data module: every
 * key it declares exists in the sibling dictionaries, and the catalogue test holds the six
 * to the same key set and the same placeholders.
 */
import type { LangDict } from "./lang-fr.js";

// Keys MUST be flat and dotted: `GeoLeaf.I18n.getLabel` indexes the merged table directly
// and never splits on ".". `LangDict` makes a missing, extra or nested key a
// compile error rather than a silent fallback to French; keep it.
const langTemplateEs: LangDict = {
    "position-share.menu.panel": "Compartir mi posición",
    "position-share.status.emitting": "Compartiendo mi posición",
    "position-share.status.stopped": "Se dejó de compartir mi posición",
    "position-share.error.noGeolocation":
        "Compartir su posición requiere la geolocalización, que esta aplicación no tiene.",
    "position-share.error.modeOff": "El perfil desactiva el uso compartido de la posición.",
    "position-share.error.noChannel":
        "El canal en tiempo real no está conectado: no se puede compartir la posición.",
    "position-share.error.notConfigured":
        "La configuración del uso compartido de la posición está incompleta: no se puede compartir la posición.",
    "position-share.error.originRefused":
        "La aplicación no autoriza este destino: no se envía ninguna posición.",
    "position-share.error.refused": "El servidor rechazó la posición: se ha dejado de compartir.",
    "position-share.panel.note": "Un aviso permanece visible mientras se comparte.",
};

export default langTemplateEs;
