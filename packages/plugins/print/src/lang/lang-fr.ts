/*!
 * @geoleaf-plugins/print — FR dictionary (fallback)
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/** French labels for the print plugin. Serves as the fallback for all missing translations. */
const langPrintFr = {
    "print.toolbar.button": "Imprimer / Exporter",
    "print.emprise.hint": "Cliquez-glissez pour définir la zone d'impression",
    "print.emprise.hint.touch": "Faites glisser le doigt pour définir la zone d'impression",
    "print.emprise.hint.adjust": "Ajustez les poignées puis cliquez OK",
    "print.emprise.cancel": "Annuler la sélection de la zone",
    "print.emprise.ok": "OK",
    "print.emprise.keyboard": "Choisir la zone au clavier",
    "print.emprise.prompt": "Zone à imprimer",
    "print.modal.title": "Impression / Export",
    "print.modal.field.title": "Titre",
    "print.modal.field.description": "Description",
    "print.modal.check.legend": "Légende",
    "print.modal.check.scale": "Échelle",
    "print.modal.check.northArrow": "Flèche nord",
    "print.modal.check.annotations": "Annotations",
    "print.modal.format": "Format papier",
    "print.modal.scaleLocked": "Échelle verrouillée",
    "print.modal.redefineExtent": "Redéfinir l'emprise",
    "print.modal.close": "Fermer",
    "print.modal.options": "Éléments de la page",
    "print.modal.previewAlt": "Aperçu de la page {format}, échelle 1:{scale}",
    "print.btn.pdf": "PDF",
    "print.btn.jpg": "JPG",
    "print.btn.export": "Exporter",
    "print.btn.cancel": "Annuler",
    "print.btn.ok": "OK",
    "print.error.tainted":
        "Impossible d'exporter : une source de tuiles ne supporte pas CORS. Configurez un endpoint serveur ou utilisez des sources CORS-compatibles.",
    // Printed on the sheet, not shown in the window.
    "print.legend.incomplete":
        "Légende incomplète, entrées sans place sur cette page : {count}. Choisissez un format plus grand ou masquez des couches.",
    "print.error.render": "Erreur lors du rendu de la carte.",
    "print.error.pdfWriter":
        "Le PDF n'a pas pu être créé : le module qui l'écrit n'est pas sur cet appareil. Réessayez avec du réseau, ou exportez en JPG.",
    "print.error.noMap": "Aucune carte disponible.",
    "print.error.serverEndpoint": "L'URL du serveur de rendu est invalide.",
    "print.error.serverFailed": "Le serveur de rendu a renvoyé une erreur.",
    "print.spinner.rendering": "Rendu en cours…",
    "print.aria.scaleLocked": "Échelle verrouillée à",
    "print.aria.toolbar.print": "Imprimer / Exporter la carte",
} satisfies Record<string, string>;

export default langPrintFr;
/**
 * Shape of the print translation table, derived from the French one.
 *
 * Same rule as the other plugin dictionaries: typed from the reference table, so a missing
 * key fails at compile time rather than rendering an empty label.
 */
export type PrintLangDict = typeof langPrintFr;
