/*!
 * @geoleaf-plugins/print — FR dictionary (fallback)
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/** French labels for the print plugin. Serves as the fallback for all missing translations. */
const langPrintFr = {
    "print.toolbar.button": "Imprimer",
    "print.emprise.hint": "Tracez la zone à imprimer",
    "print.emprise.hint.touch": "Tracez la zone du doigt",
    "print.emprise.keyboard": "Saisir la zone",
    "print.emprise.prompt": "Zone à imprimer",
    "print.modal.field.title": "Titre",
    "print.modal.field.description": "Description",
    "print.modal.check.scale": "Échelle",
    "print.modal.check.northArrow": "Flèche nord",
    "print.modal.check.annotations": "Annotations",
    "print.modal.format": "Format papier",
    "print.modal.scaleLocked": "Échelle verrouillée",
    "print.modal.redefineExtent": "Choisir la zone sur la carte",
    "print.modal.options": "Éléments de la page",
    "print.modal.previewAlt": "Aperçu de la page {format}, échelle 1:{scale}",
    "print.btn.pdf": "PDF",
    "print.btn.jpg": "JPG",
    "print.error.tainted":
        "Impossible d'exporter : une source de tuiles ne supporte pas CORS. Configurez un endpoint serveur ou utilisez des sources CORS-compatibles.",
    // Printed on the sheet, not shown in the window.
    "print.legend.incomplete":
        "Légende incomplète, entrées sans place sur cette page : {count}. Choisissez un format plus grand ou masquez des couches.",
    "print.outage": "{layer} : flux en direct interrompu, les données imprimées peuvent dater.",
    "print.outageSince": "Dernières données : {time}.",
    "print.error.render": "Erreur lors du rendu de la carte.",
    "print.error.pdfWriter":
        "Le PDF n'a pas pu être créé : le module qui l'écrit n'est pas sur cet appareil. Réessayez avec du réseau, ou exportez en JPG.",
    "print.error.serverFailed": "Le serveur de rendu a renvoyé une erreur.",
    "print.spinner.rendering": "Rendu en cours…",
    "print.aria.scaleLocked": "Échelle verrouillée à",
};

export default langPrintFr;
/**
 * Shape of the print translation table, derived from the French one.
 *
 * Same rule as the other plugin dictionaries: typed from the reference table, so a missing
 * key fails at compile time rather than rendering an empty label.
 */
export type PrintLangDict = typeof langPrintFr;
