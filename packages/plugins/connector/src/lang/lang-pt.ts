/*!
 * @geoleaf-plugins/connector — Portuguese dictionary
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

const langConnectorPt = {
    "connector.modal.title": "Entrar",
    "connector.modal.close": "Fechar",
    "connector.modal.loginLabel": "Nome de utilizador",
    "connector.modal.passwordLabel": "Palavra-passe",
    "connector.modal.submit": "Entrar",
    "connector.modal.submitting": "A ligar…",
    "connector.modal.signup": "Criar uma conta",
    "connector.modal.forgot": "Esqueci-me da palavra-passe",
    "connector.error.emptyFields": "Preencha todos os campos.",
    "connector.error.noEndpoint": "Configuração inválida: endpoint em falta.",
    "connector.error.invalidCredentials": "Nome de utilizador ou palavra-passe incorretos.",
    "connector.error.networkUnavailable": "Servidor inacessível. Verifique a sua ligação.",
    "connector.error.invalidResponse":
        "O servidor respondeu sem token de sessão. Contacte o administrador.",
    "connector.session.hostManaged": "A sessão é gerida pela aplicação.",
    "connector.session.expiringTitle": "A sua sessão vai expirar",
    "connector.session.expiringText":
        "Termina às {time}. Inicie sessão novamente para a prolongar.",
    "connector.session.extend": "Prolongar a sessão",
    "connector.session.later": "Mais tarde",
    "connector.button.signIn": "Iniciar sessão",
    "connector.button.signedIn": "Sessão aberta",
    "connector.error.generic": "Erro: ",
    "connector.error.unexpected": "Ocorreu um erro inesperado.",
    "connector.error.tooManyAttempts":
        "Demasiadas tentativas. Tente novamente dentro de {seconds} s.",
    "connector.error.retryNow": "Pode tentar novamente.",
    "connector.error.tooManyAttemptsLater": "Demasiadas tentativas. Tente novamente mais tarde.",
    "connector.secondFactor.hint": "Introduza o código da sua aplicação de autenticação.",
    "connector.secondFactor.codeLabel": "Código",
    "connector.secondFactor.submit": "Validar",
    "connector.secondFactor.submitting": "A verificar…",
    "connector.secondFactor.restart": "Recomeçar",
    "connector.secondFactor.emptyCode": "Introduza o código.",
    "connector.secondFactor.wrongCode": "Código incorreto. Tente novamente.",
    "connector.secondFactor.expired": "O código expirou. Inicie sessão novamente.",
} satisfies Record<string, string>;

export default langConnectorPt;
