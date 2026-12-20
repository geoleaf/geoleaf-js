/*!
 * @geoleaf-plugins/elevation-profile — Labels of the button
 *
 * The only strings needed before the panel is fetched: the button's, and what is said when the
 * panel cannot be. The panel brings its own.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/** One language's two labels: the button's, then what is said when the panel cannot be fetched. */
function labels(open: string, unavailable: string): Record<string, string> {
    return {
        "elevation-profile.action.open": open,
        "elevation-profile.action.unavailable": unavailable,
    };
}

/** The labels, by language code. */
export const ACTION_LABELS = {
    fr: labels(
        "Profil",
        "Le profil n'a pas pu être chargé. Vérifiez la connexion, puis réessayez."
    ),
    en: labels("Profile", "The profile could not be loaded. Check the connection, then try again."),
    es: labels(
        "Perfil",
        "No se ha podido cargar el perfil. Compruebe la conexión e inténtelo de nuevo."
    ),
    de: labels(
        "Profil",
        "Das Profil konnte nicht geladen werden. Prüfen Sie die Verbindung und versuchen Sie es erneut."
    ),
    it: labels("Profilo", "Impossibile caricare il profilo. Controlli la connessione e riprovi."),
    pt: labels(
        "Perfil",
        "Não foi possível carregar o perfil. Verifique a ligação e tente novamente."
    ),
};
