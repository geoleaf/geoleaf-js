/*!
 * @geoleaf-plugins/connector — German dictionary
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import type { LangDict } from "./lang-fr.js";

const langConnectorDe: LangDict = {
    "connector.modal.title": "Anmelden",
    "connector.modal.loginLabel": "Benutzername",
    "connector.modal.passwordLabel": "Passwort",
    "connector.modal.submit": "Anmelden",
    "connector.modal.submitting": "Verbinden…",
    "connector.modal.signup": "Konto erstellen",
    "connector.modal.forgot": "Passwort vergessen",
    "connector.error.emptyFields": "Bitte füllen Sie alle Felder aus.",
    "connector.error.noEndpoint": "Ungültige Konfiguration: Endpunkt fehlt.",
    "connector.error.invalidCredentials": "Benutzername oder Passwort falsch.",
    "connector.error.networkUnavailable": "Server nicht erreichbar. Prüfen Sie Ihre Verbindung.",
    "connector.error.redirected":
        "Der Server leitet an eine andere Adresse weiter: Dorthin wurde nichts gesendet. Wenden Sie sich an den Administrator.",
    "connector.error.invalidResponse":
        "Der Server hat ohne Sitzungstoken geantwortet. Wenden Sie sich an den Administrator.",
    "connector.session.hostManaged": "Die Sitzung wird von der Anwendung verwaltet.",
    "connector.session.expiringTitle": "Ihre Sitzung läuft bald ab",
    "connector.session.expiringText":
        "Sie endet um {time}. Melden Sie sich erneut an, um sie zu verlängern.",
    "connector.session.extend": "Sitzung verlängern",
    "connector.button.signedIn": "Sitzung geöffnet",
    "connector.error.generic": "Fehler: ",
    "connector.error.unexpected": "Ein unerwarteter Fehler ist aufgetreten.",
    "connector.error.tooManyAttempts": "Zu viele Versuche. Erneut versuchen in {seconds} s.",
    "connector.error.retryNow": "Sie können es erneut versuchen.",
    "connector.error.tooManyAttemptsLater": "Zu viele Versuche. Bitte später erneut versuchen.",
    "connector.secondFactor.hint": "Geben Sie den Code aus Ihrer Authentifizierungs-App ein.",
    "connector.secondFactor.codeLabel": "Code",
    "connector.secondFactor.submit": "Bestätigen",
    "connector.secondFactor.submitting": "Wird geprüft…",
    "connector.secondFactor.restart": "Neu beginnen",
    "connector.secondFactor.emptyCode": "Geben Sie den Code ein.",
    "connector.secondFactor.wrongCode": "Falscher Code. Bitte erneut versuchen.",
    "connector.secondFactor.expired": "Der Code ist abgelaufen. Bitte melden Sie sich erneut an.",
    "connector.account.signOut": "Abmelden",
};

export default langConnectorDe;
