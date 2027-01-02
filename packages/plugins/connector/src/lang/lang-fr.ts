/*!
 * @geoleaf-plugins/connector — French dictionary
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

const langConnectorFr = {
    "connector.modal.title": "Connexion",
    "connector.modal.loginLabel": "Identifiant",
    "connector.modal.passwordLabel": "Mot de passe",
    "connector.modal.submit": "Se connecter",
    "connector.modal.submitting": "Connexion…",
    "connector.modal.signup": "Créer un compte",
    "connector.modal.forgot": "Mot de passe oublié",
    "connector.error.emptyFields": "Veuillez remplir tous les champs.",
    "connector.error.noEndpoint": "Configuration invalide : endpoint manquant.",
    "connector.error.invalidCredentials": "Identifiant ou mot de passe incorrect.",
    "connector.error.networkUnavailable": "Serveur inaccessible. Vérifiez votre connexion.",
    "connector.error.redirected":
        "Le serveur renvoie vers une autre adresse : rien n'y a été envoyé. Contactez l'administrateur.",
    "connector.error.invalidResponse":
        "Le serveur a répondu sans jeton de session. Contactez l'administrateur.",
    "connector.session.hostManaged": "La session est gérée par l'application.",
    "connector.session.expiringTitle": "Votre session va expirer",
    "connector.session.expiringText":
        "Elle se termine à {time}. Reconnectez-vous pour la prolonger.",
    "connector.session.extend": "Prolonger la session",
    "connector.button.signedIn": "Session ouverte",
    "connector.error.generic": "Erreur : ",
    "connector.error.unexpected": "Une erreur inattendue est survenue.",
    "connector.error.tooManyAttempts": "Trop de tentatives. Réessayez dans {seconds} s.",
    "connector.error.retryNow": "Vous pouvez réessayer.",
    "connector.error.tooManyAttemptsLater": "Trop de tentatives. Réessayez plus tard.",
    "connector.secondFactor.hint": "Saisissez le code de votre application d'authentification.",
    "connector.secondFactor.codeLabel": "Code",
    "connector.secondFactor.submit": "Valider",
    "connector.secondFactor.submitting": "Vérification…",
    "connector.secondFactor.restart": "Recommencer",
    "connector.secondFactor.emptyCode": "Saisissez le code.",
    "connector.secondFactor.wrongCode": "Code incorrect. Réessayez.",
    "connector.secondFactor.expired": "Le code a expiré. Reconnectez-vous.",
    "connector.account.signOut": "Se déconnecter",
};

/** The table of a language: the keys of the French one, and no other. */
export type LangDict = Record<keyof typeof langConnectorFr, string>;

export default langConnectorFr;
