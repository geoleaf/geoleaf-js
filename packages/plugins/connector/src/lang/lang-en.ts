/*!
 * @geoleaf-plugins/connector — English dictionary
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import type { LangDict } from "./lang-fr.js";

const langConnectorEn: LangDict = {
    "connector.modal.title": "Sign in",
    "connector.modal.loginLabel": "Username",
    "connector.modal.passwordLabel": "Password",
    "connector.modal.submit": "Sign in",
    "connector.modal.submitting": "Signing in…",
    "connector.modal.signup": "Create an account",
    "connector.modal.forgot": "Forgot password",
    "connector.error.emptyFields": "Please fill in all fields.",
    "connector.error.noEndpoint": "Invalid configuration: missing endpoint.",
    "connector.error.invalidCredentials": "Incorrect username or password.",
    "connector.error.networkUnavailable": "Server unreachable. Check your connection.",
    "connector.error.redirected":
        "The server redirects to another address: nothing was sent there. Contact the administrator.",
    "connector.error.invalidResponse":
        "The server answered without a session token. Contact the administrator.",
    "connector.session.hostManaged": "The session is managed by the application.",
    "connector.session.expiringTitle": "Your session is about to expire",
    "connector.session.expiringText": "It ends at {time}. Sign in again to extend it.",
    "connector.session.extend": "Extend the session",
    "connector.button.signedIn": "Session open",
    "connector.error.generic": "Error: ",
    "connector.error.unexpected": "An unexpected error occurred.",
    "connector.error.tooManyAttempts": "Too many attempts. Try again in {seconds} s.",
    "connector.error.retryNow": "You can try again.",
    "connector.error.tooManyAttemptsLater": "Too many attempts. Try again later.",
    "connector.secondFactor.hint": "Enter the code from your authenticator app.",
    "connector.secondFactor.codeLabel": "Code",
    "connector.secondFactor.submit": "Verify",
    "connector.secondFactor.submitting": "Verifying…",
    "connector.secondFactor.restart": "Start over",
    "connector.secondFactor.emptyCode": "Enter the code.",
    "connector.secondFactor.wrongCode": "Wrong code. Try again.",
    "connector.secondFactor.expired": "The code has expired. Sign in again.",
    "connector.account.signOut": "Sign out",
};

export default langConnectorEn;
