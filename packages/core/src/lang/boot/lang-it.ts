/*!
 * GeoLeaf Core — Boot sentences: Italian (it)
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The sentences of a boot that is starting or failing: embedded in the bundle, since they must be
 * readable when the language file itself does not arrive.
 */
import type { BootLangDict } from "./lang-fr.js";

const boot_it: BootLangDict = {
    "toast.profile.gone":
        "Il profilo «{0}» non è più disponibile: la mappa si apre con il profilo predefinito.",
    "boot.failure.title": "Avvio non riuscito",
    "boot.failure.attention.title": "Mancano alcune risorse del profilo",
    "boot.failure.attention.message":
        "La mappa può avviarsi senza di esse, ma potrebbero mancare livelli o impostazioni.",
    "boot.failure.attention.module_title":
        "Alcuni componenti dell’applicazione non sono stati avviati",
    "boot.failure.attention.module_message":
        "La mappa può essere mostrata, ma le funzioni di questi componenti non saranno disponibili.",
    "boot.failure.module_warning":
        "Il componente «{0}» non è riuscito ad avviarsi: alcune funzioni non sono disponibili.",
    "boot.failure.reason.config": "La configurazione dell’applicazione è assente o non valida.",
    "boot.failure.reason.profile": "Il profilo dati è assente o non valido.",
    "boot.failure.reason.access_denied": "L'accesso al profilo dati è stato negato.",
    "boot.failure.reason.offline_profile":
        "Il dispositivo è offline e questo profilo dati non è stato preparato per l'uso offline.",
    "boot.failure.reason.webgl":
        "Questo browser non può visualizzare la mappa: WebGL2 non è disponibile (accelerazione grafica disattivata o non supportata).",
    "boot.failure.reason.engine":
        "Il motore della mappa (MapLibre GL JS) non è stato trovato: questa pagina non è configurata per visualizzare una mappa.",
    "boot.failure.reason.map": "Impossibile creare la mappa.",
    "boot.failure.reason.module": "Un componente dell’applicazione non è riuscito ad avviarsi.",
    "boot.failure.reason.timeout":
        "L’avvio non procede più. La rete potrebbe essere lenta o assente.",
    "boot.failure.reason.internal": "Un errore interno ha interrotto l’avvio.",
    "boot.failure.action.reload": "Ricarica",
    "boot.failure.action.continue": "Continua comunque",
    "boot.failure.action.copy": "Copia la diagnostica",
    "boot.failure.action.download": "Scarica la diagnostica",
    "boot.failure.copied": "Diagnostica copiata.",
    "boot.failure.copy_manual": "Copia non disponibile: seleziona il testo qui sotto.",
};

export default boot_it;
