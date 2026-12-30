/*!
 * GeoLeaf Core — Boot sentences: English (en)
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The sentences of a boot that is starting or failing: embedded in the bundle, since they must be
 * readable when the language file itself does not arrive.
 */
import type { BootLangDict } from "./lang-fr.js";

const boot_en: BootLangDict = {
    "toast.profile.gone":
        "The profile “{0}” is no longer available: the map opens on the default profile.",
    "boot.failure.title": "Startup failed",
    "boot.failure.attention.title": "Some profile resources are missing",
    "boot.failure.attention.message":
        "The map can start without them, but layers or settings may be missing.",
    "boot.failure.attention.module_title": "Some application components did not start",
    "boot.failure.attention.module_message":
        "The map can be shown, but the features of these components will be unavailable.",
    "boot.failure.module_warning":
        "The component {0} failed to start: some features are unavailable.",
    "boot.failure.reason.config": "The application configuration is missing or invalid.",
    "boot.failure.reason.profile": "The data profile is missing or invalid.",
    "boot.failure.reason.access_denied": "Access to the data profile was refused.",
    "boot.failure.reason.offline_profile":
        "The device is offline, and this data profile has not been prepared for offline use.",
    "boot.failure.reason.webgl":
        "This browser cannot display the map: WebGL2 is unavailable (hardware acceleration disabled or unsupported).",
    "boot.failure.reason.engine":
        "The map engine (MapLibre GL JS) was not found: this page is not set up to display a map.",
    "boot.failure.reason.map": "The map could not be created.",
    "boot.failure.reason.module": "An application component failed to start.",
    "boot.failure.reason.timeout":
        "Startup has stopped progressing. The network may be slow or down.",
    "boot.failure.reason.internal": "An internal error interrupted startup.",
    "boot.failure.action.reload": "Reload",
    "boot.failure.action.continue": "Continue anyway",
    "boot.failure.action.copy": "Copy diagnostic",
    "boot.failure.action.download": "Download diagnostic",
    "boot.failure.copied": "Diagnostic copied.",
    "boot.failure.copy_manual": "Copy unavailable: select the text below.",
};

export default boot_en;
