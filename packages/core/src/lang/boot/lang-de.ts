/*!
 * GeoLeaf Core — Boot sentences: German (de)
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The sentences of a boot that is starting or failing: embedded in the bundle, since they must be
 * readable when the language file itself does not arrive.
 */
import type { BootLangDict } from "./lang-fr.js";

const boot_de: BootLangDict = {
    "toast.profile.gone":
        "Das Profil „{0}“ ist nicht mehr verfügbar: Die Karte öffnet mit dem Standardprofil.",
    "boot.failure.title": "Der Start ist fehlgeschlagen",
    "boot.failure.attention.title": "Profilressourcen fehlen",
    "boot.failure.attention.message":
        "Die Karte kann ohne sie starten, es können jedoch Ebenen oder Einstellungen fehlen.",
    "boot.failure.attention.module_title": "Einige Anwendungskomponenten wurden nicht gestartet",
    "boot.failure.attention.module_message":
        "Die Karte kann angezeigt werden, aber die Funktionen dieser Komponenten sind nicht verfügbar.",
    "boot.failure.module_warning":
        "Die Komponente „{0}“ konnte nicht starten: Einige Funktionen sind nicht verfügbar.",
    "boot.failure.reason.config": "Die Anwendungskonfiguration fehlt oder ist ungültig.",
    "boot.failure.reason.profile": "Das Datenprofil fehlt oder ist ungültig.",
    "boot.failure.reason.access_denied": "Der Zugriff auf das Datenprofil wurde verweigert.",
    "boot.failure.reason.offline_profile":
        "Das Gerät ist offline, und dieses Datenprofil wurde nicht für die Offline-Nutzung vorbereitet.",
    "boot.failure.reason.webgl":
        "Dieser Browser kann die Karte nicht anzeigen: WebGL2 ist nicht verfügbar (Hardwarebeschleunigung deaktiviert oder nicht unterstützt).",
    "boot.failure.reason.engine":
        "Die Karten-Engine (MapLibre GL JS) wurde nicht gefunden: Diese Seite ist nicht für die Anzeige einer Karte eingerichtet.",
    "boot.failure.reason.map": "Die Karte konnte nicht erstellt werden.",
    "boot.failure.reason.module": "Eine Komponente der Anwendung konnte nicht starten.",
    "boot.failure.reason.timeout":
        "Der Start kommt nicht mehr voran. Das Netzwerk ist möglicherweise langsam oder unterbrochen.",
    "boot.failure.reason.internal": "Ein interner Fehler hat den Start unterbrochen.",
    "boot.failure.action.reload": "Neu laden",
    "boot.failure.action.continue": "Trotzdem fortfahren",
    "boot.failure.action.copy": "Diagnose kopieren",
    "boot.failure.action.download": "Diagnose herunterladen",
    "boot.failure.copied": "Diagnose kopiert.",
    "boot.failure.copy_manual": "Kopieren nicht möglich: Markieren Sie den Text unten.",
};

export default boot_de;
