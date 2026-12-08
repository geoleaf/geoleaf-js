/*!
 * @geoleaf-plugins/connector — Spanish dictionary
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

const langConnectorEs = {
    "connector.modal.title": "Iniciar sesión",
    "connector.modal.close": "Cerrar",
    "connector.modal.loginLabel": "Usuario",
    "connector.modal.passwordLabel": "Contraseña",
    "connector.modal.submit": "Iniciar sesión",
    "connector.modal.submitting": "Conectando…",
    "connector.modal.signup": "Crear una cuenta",
    "connector.modal.forgot": "Olvidé mi contraseña",
    "connector.error.emptyFields": "Por favor, rellene todos los campos.",
    "connector.error.noEndpoint": "Configuración no válida: falta el endpoint.",
    "connector.error.invalidCredentials": "Usuario o contraseña incorrectos.",
    "connector.error.networkUnavailable": "Servidor inaccesible. Compruebe su conexión.",
    "connector.error.invalidResponse":
        "El servidor respondió sin token de sesión. Contacte con el administrador.",
    "connector.session.hostManaged": "La sesión la gestiona la aplicación.",
    "connector.session.expiringTitle": "Su sesión va a caducar",
    "connector.session.expiringText":
        "Termina a las {time}. Vuelva a iniciar sesión para prolongarla.",
    "connector.session.extend": "Prolongar la sesión",
    "connector.session.later": "Más tarde",
    "connector.button.signIn": "Iniciar sesión",
    "connector.button.signedIn": "Sesión abierta",
    "connector.error.generic": "Error: ",
    "connector.error.unexpected": "Se ha producido un error inesperado.",
    "connector.error.tooManyAttempts": "Demasiados intentos. Vuelva a intentarlo en {seconds} s.",
    "connector.error.retryNow": "Puede volver a intentarlo.",
    "connector.error.tooManyAttemptsLater": "Demasiados intentos. Vuelva a intentarlo más tarde.",
    "connector.secondFactor.hint": "Introduzca el código de su aplicación de autenticación.",
    "connector.secondFactor.codeLabel": "Código",
    "connector.secondFactor.submit": "Validar",
    "connector.secondFactor.submitting": "Verificando…",
    "connector.secondFactor.restart": "Volver a empezar",
    "connector.secondFactor.emptyCode": "Introduzca el código.",
    "connector.secondFactor.wrongCode": "Código incorrecto. Inténtelo de nuevo.",
    "connector.secondFactor.expired": "El código ha caducado. Vuelva a iniciar sesión.",
} satisfies Record<string, string>;

export default langConnectorEs;
