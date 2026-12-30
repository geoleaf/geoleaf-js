/*!
 * GeoLeaf Core — Boot sentences: Portuguese (pt)
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The sentences of a boot that is starting or failing: embedded in the bundle, since they must be
 * readable when the language file itself does not arrive.
 */
import type { BootLangDict } from "./lang-fr.js";

const boot_pt: BootLangDict = {
    "toast.profile.gone":
        "O perfil «{0}» já não está disponível: o mapa abre com o perfil predefinido.",
    "boot.failure.title": "A inicializa\u00e7\u00e3o falhou",
    "boot.failure.attention.title": "Faltam recursos do perfil",
    "boot.failure.attention.message":
        "O mapa pode iniciar sem eles, mas podem faltar camadas ou configura\u00e7\u00f5es.",
    "boot.failure.attention.module_title": "Alguns componentes do aplicativo n\u00e3o iniciaram",
    "boot.failure.attention.module_message":
        "O mapa pode ser exibido, mas as fun\u00e7\u00f5es desses componentes ficar\u00e3o indispon\u00edveis.",
    "boot.failure.module_warning":
        "O componente \u00ab{0}\u00bb n\u00e3o p\u00f4de iniciar: algumas fun\u00e7\u00f5es est\u00e3o indispon\u00edveis.",
    "boot.failure.reason.config":
        "A configura\u00e7\u00e3o do aplicativo est\u00e1 ausente ou \u00e9 inv\u00e1lida.",
    "boot.failure.reason.profile": "O perfil de dados est\u00e1 ausente ou \u00e9 inv\u00e1lido.",
    "boot.failure.reason.access_denied": "O acesso ao perfil de dados foi recusado.",
    "boot.failure.reason.offline_profile":
        "O dispositivo está offline e este perfil de dados não foi preparado para uso offline.",
    "boot.failure.reason.webgl":
        "Este navegador n\u00e3o consegue exibir o mapa: o WebGL2 est\u00e1 indispon\u00edvel (acelera\u00e7\u00e3o gr\u00e1fica desativada ou n\u00e3o suportada).",
    "boot.failure.reason.engine":
        "O motor de mapas (MapLibre GL JS) n\u00e3o foi encontrado: esta p\u00e1gina n\u00e3o est\u00e1 configurada para exibir um mapa.",
    "boot.failure.reason.map": "N\u00e3o foi poss\u00edvel criar o mapa.",
    "boot.failure.reason.module": "Um componente do aplicativo n\u00e3o conseguiu iniciar.",
    "boot.failure.reason.timeout":
        "A inicializa\u00e7\u00e3o parou de avan\u00e7ar. A rede pode estar lenta ou indispon\u00edvel.",
    "boot.failure.reason.internal": "Um erro interno interrompeu a inicializa\u00e7\u00e3o.",
    "boot.failure.action.reload": "Recarregar",
    "boot.failure.action.continue": "Continuar mesmo assim",
    "boot.failure.action.copy": "Copiar o diagn\u00f3stico",
    "boot.failure.action.download": "Baixar o diagn\u00f3stico",
    "boot.failure.copied": "Diagn\u00f3stico copiado.",
    "boot.failure.copy_manual": "N\u00e3o foi poss\u00edvel copiar: selecione o texto abaixo.",
};

export default boot_pt;
