/*!
 * GeoLeaf Core — Boot sentences: Spanish (es)
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The sentences of a boot that is starting or failing: embedded in the bundle, since they must be
 * readable when the language file itself does not arrive.
 */
import type { BootLangDict } from "./lang-fr.js";

const boot_es: BootLangDict = {
    "toast.profile.gone":
        "El perfil «{0}» ya no está disponible: el mapa se abre con el perfil predeterminado.",
    "boot.failure.title": "El inicio ha fallado",
    "boot.failure.attention.title": "Faltan recursos del perfil",
    "boot.failure.attention.message":
        "El mapa puede iniciarse sin ellos, pero pueden faltar capas o ajustes.",
    "boot.failure.attention.module_title": "Algunos componentes de la aplicación no se iniciaron",
    "boot.failure.attention.module_message":
        "El mapa puede mostrarse, pero las funciones de estos componentes no estarán disponibles.",
    "boot.failure.module_warning":
        "El componente «{0}» no pudo iniciarse: algunas funciones no están disponibles.",
    "boot.failure.reason.config":
        "La configuración de la aplicación no se encuentra o no es válida.",
    "boot.failure.reason.profile": "El perfil de datos no se encuentra o no es válido.",
    "boot.failure.reason.access_denied": "Se ha denegado el acceso al perfil de datos.",
    "boot.failure.reason.offline_profile":
        "El dispositivo no tiene conexión y este perfil de datos no se ha preparado para usarse sin conexión.",
    "boot.failure.reason.webgl":
        "Este navegador no puede mostrar el mapa: WebGL2 no está disponible (aceleración gráfica desactivada o no compatible).",
    "boot.failure.reason.engine":
        "No se ha encontrado el motor de mapas (MapLibre GL JS): esta página no está preparada para mostrar un mapa.",
    "boot.failure.reason.map": "No se ha podido crear el mapa.",
    "boot.failure.reason.module": "Un componente de la aplicación no ha podido iniciarse.",
    "boot.failure.reason.timeout":
        "El inicio ha dejado de avanzar. La red puede estar lenta o cortada.",
    "boot.failure.reason.internal": "Un error interno ha interrumpido el inicio.",
    "boot.failure.action.reload": "Recargar",
    "boot.failure.action.continue": "Continuar de todos modos",
    "boot.failure.action.copy": "Copiar el diagnóstico",
    "boot.failure.action.download": "Descargar el diagnóstico",
    "boot.failure.copied": "Diagnóstico copiado.",
    "boot.failure.copy_manual": "No se puede copiar: seleccione el texto de abajo.",
};

export default boot_es;
