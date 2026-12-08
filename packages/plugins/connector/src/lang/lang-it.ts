/*!
 * @geoleaf-plugins/connector — Italian dictionary
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

const langConnectorIt = {
    "connector.modal.title": "Accedi",
    "connector.modal.close": "Chiudi",
    "connector.modal.loginLabel": "Nome utente",
    "connector.modal.passwordLabel": "Password",
    "connector.modal.submit": "Accedi",
    "connector.modal.submitting": "Connessione…",
    "connector.modal.signup": "Crea un account",
    "connector.modal.forgot": "Password dimenticata",
    "connector.error.emptyFields": "Compila tutti i campi.",
    "connector.error.noEndpoint": "Configurazione non valida: endpoint mancante.",
    "connector.error.invalidCredentials": "Nome utente o password errati.",
    "connector.error.networkUnavailable": "Server irraggiungibile. Controlla la connessione.",
    "connector.error.invalidResponse":
        "Il server ha risposto senza token di sessione. Contatta l'amministratore.",
    "connector.session.hostManaged": "La sessione è gestita dall'applicazione.",
    "connector.session.expiringTitle": "La sessione sta per scadere",
    "connector.session.expiringText": "Termina alle {time}. Accedi di nuovo per prolungarla.",
    "connector.session.extend": "Prolunga la sessione",
    "connector.session.later": "Più tardi",
    "connector.button.signIn": "Accedi",
    "connector.button.signedIn": "Sessione aperta",
    "connector.error.generic": "Errore: ",
    "connector.error.unexpected": "Si è verificato un errore imprevisto.",
    "connector.error.tooManyAttempts": "Troppi tentativi. Riprova tra {seconds} s.",
    "connector.error.retryNow": "Puoi riprovare.",
    "connector.error.tooManyAttemptsLater": "Troppi tentativi. Riprova più tardi.",
    "connector.secondFactor.hint": "Inserisci il codice della tua app di autenticazione.",
    "connector.secondFactor.codeLabel": "Codice",
    "connector.secondFactor.submit": "Conferma",
    "connector.secondFactor.submitting": "Verifica…",
    "connector.secondFactor.restart": "Ricomincia",
    "connector.secondFactor.emptyCode": "Inserisci il codice.",
    "connector.secondFactor.wrongCode": "Codice errato. Riprova.",
    "connector.secondFactor.expired": "Il codice è scaduto. Accedi di nuovo.",
} satisfies Record<string, string>;

export default langConnectorIt;
