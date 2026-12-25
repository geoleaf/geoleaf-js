/*!
 * @geoleaf-plugins/editor — French dictionary (fallback)
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

const lang_fr: Record<string, string> = {
    // Toolbar
    "editor.toolbar.button": "Édition",

    // Sub-menu group labels
    "editor.menu.tools": "Outils de dessin",
    "editor.menu.history": "Historique",
    "editor.menu.actions": "Actions",

    // Tool labels & hints
    "editor.tool.point.label": "Point",
    "editor.tool.point.hint": "Cliquez sur la carte pour placer un point.",
    "editor.tool.line.label": "Ligne",
    "editor.tool.line.hint": "Cliquez pour poser 2 points. Entrée ou double-clic pour terminer.",
    "editor.tool.polyline.label": "Polyligne",
    "editor.tool.polyline.hint":
        "Cliquez pour poser des sommets. Double-clic ou Entrée pour terminer.",
    "editor.tool.polygon.label": "Polygone",
    "editor.tool.noTarget": "Aucune couche n'accepte cette géométrie",
    "editor.tool.polygon.hint":
        "Cliquez pour poser des sommets. Raccrochez au 1er sommet, double-clic ou Entrée pour clore.",
    "editor.tool.select.label": "Sélection",
    "editor.tool.select.hint":
        "Cliquez sur une entité éditable pour la sélectionner et éditer ses sommets.",
    "editor.tool.undo.label": "Annuler",
    "editor.tool.undo.hint": "Annuler la dernière action (Ctrl+Z)",
    "editor.tool.redo.label": "Rétablir",
    "editor.tool.redo.hint": "Rétablir la dernière action annulée (Ctrl+Maj+Z)",
    "editor.tool.delete.label": "Supprimer",
    "editor.tool.delete.hint": "Supprimer l'entité sélectionnée (Suppr)",

    // History — dynamic undo/redo tooltips ({op} = operation label below)
    "editor.history.undoOf": "Annuler : {op}",
    "editor.history.redoOf": "Rétablir : {op}",
    "editor.history.op.create": "création",
    "editor.history.op.move": "déplacement",
    "editor.history.op.vertex-add": "ajout de sommet",
    "editor.history.op.vertex-del": "suppression de sommet",
    "editor.history.op.delete": "suppression",

    // Modal
    "editor.modal.title.create": "Créer une entité",
    "editor.modal.title.edit": "Modifier l'entité",
    "editor.modal.layer.dropdown": "Couche cible",
    "editor.modal.layer.placeholder": "Sélectionner une couche…",
    "editor.modal.layer.noLayer": "(Aucune couche disponible)",
    "editor.modal.layer.writeRefused":
        "Cette couche ne peut pas envoyer ses saisies : son adresse d'écriture est refusée. La saisie sera gardée sur l'appareil.",
    "editor.modal.btn.save": "Enregistrer",
    "editor.modal.btn.cancel": "Annuler",
    // READ BY THE SHARED LIB, and it was missing here: `responsive-modal.ts`
    // sets it on the delete button `editor` arms itself, and only `addpoi`
    // declared it. In `deploy-full` (editor without addpoi) the button thus
    // displayed the RAW KEY. The defect was live before the merge; removing
    // `addpoi` would have made it universal.
    "editor.modal.btn.delete": "Supprimer",
    "editor.modal.btn.deleteConfirm": "Supprimer définitivement",
    "editor.modal.delete.title": "Confirmation de suppression",
    "editor.modal.delete.body":
        "Cette action est irréversible. Souhaitez-vous supprimer cette entité ?",
    "editor.modal.cancel.confirmDirty": "Êtes-vous sûr de vouloir supprimer la saisie ?",
    "editor.modal.cancel.discardBtn": "Supprimer la saisie",

    // Form validation
    "editor.form.required": "Ce champ est obligatoire.",
    "editor.form.invalidUrl": "URL invalide. Protocoles acceptés : http, https, mailto, tel.",
    "editor.form.invalidPhone": "Numéro de téléphone invalide.",
    "editor.form.outOfRange": "La valeur doit être comprise entre {min} et {max}.",
    "editor.form.maxLengthExceeded": "Maximum {max} caractères autorisés.",

    // Persistence toasts
    "editor.toast.saved": "Entité enregistrée.",
    "editor.toast.deleted": "Entité supprimée.",

    // Sync / offline
    "editor.sync.queued": "Modification mise en file d'attente hors ligne.",
    "editor.sync.flushed": "Modifications synchronisées avec succès.",
    "editor.sync.unavailable": "Synchronisation indisponible",
    "editor.sync.conflict.title": "Conflit de données",
    "editor.sync.conflict.body":
        "Cette entité a été modifiée ailleurs depuis votre dernière lecture. Que souhaitez-vous conserver ?",
    "editor.sync.conflict.btn.keepLocal": "Conserver mes modifications",
    "editor.sync.conflict.btn.keepServer": "Conserver la version serveur",
    "editor.sync.conflict.btn.merge": "Fusionner manuellement",
    "editor.sync.conflict.merge.title": "Fusion manuelle des champs",
    "editor.sync.conflict.merge.useLocal": "Local",
    "editor.sync.conflict.merge.useServer": "Serveur",
    "editor.sync.conflict.merge.apply": "Appliquer la fusion",
    "editor.sync.pending": "{n} modifications en attente de synchronisation",
    "editor.sync.pending_one": "{n} modification en attente de synchronisation",
    "editor.sync.kind.save": "Création",
    "editor.sync.kind.update": "Modification",
    "editor.sync.kind.delete": "Suppression",
    "editor.sync.detail.title": "Opérations en attente",
    "editor.sync.detail.empty": "Aucune opération en attente.",
    "editor.sync.detail.retry": "Réessayer maintenant",
    "editor.sync.detail.close": "Fermer",
    "editor.sync.detail.state.inFlight": "En cours d'envoi",
    "editor.sync.detail.state.failed": "Échec, à retenter",
    "editor.sync.detail.state.quarantined": "Mise à l'écart",
    "editor.sync.detail.reason.retryBudgetExhausted": "le serveur n'a jamais répondu",
    "editor.sync.detail.reason.notImplementedByServer": "le serveur ne connaît pas cette opération",
    "editor.sync.detail.reason.authRequired": "session expirée",
    "editor.sync.detail.reason.layerNoLongerWritable":
        "pas de serveur où l'envoyer : gardée sur cet appareil",
    "editor.sync.detail.reason.dialectNotSupported": "mode d'écriture non pris en charge",
    "editor.sync.detail.reason.rejectedByServer": "refusée par le serveur",
    "editor.sync.detail.reason.deletedOnServer": "supprimée côté serveur",
    "editor.sync.detail.quarantined.title": "Saisies mises à l'écart",
    "editor.sync.detail.requeueAll": "Tout réessayer",
    "editor.sync.detail.discard": "Abandonner",
    "editor.sync.detail.discard.confirm": "Cette saisie ne sera jamais envoyée.",
    "editor.sync.detail.discard.yes": "Abandonner définitivement",

    // Errors
    "editor.error.networkTimeout": "Délai d'attente réseau dépassé.",
    "editor.error.editionNotPermitted": "Cette couche n'autorise pas cette opération.",
    "editor.error.noWriteTarget":
        "Cette couche ne déclare aucune adresse d'écriture : rien n'a été envoyé.",
    "editor.error.operationNotSupported":
        "Le serveur ne prend pas en charge cette opération. Contactez l'administrateur.",
    "editor.error.server": "Erreur serveur. Veuillez réessayer.",
    "editor.error.storageUnavailable":
        "Le stockage hors ligne n'est pas prêt : rien n'a été enregistré. Votre saisie reste dans le formulaire ; réessayez dans un instant.",
    "editor.error.permissionDenied": "Permission refusée.",
    "editor.error.conflict": "Conflit de version détecté.",
    "editor.error.minVertices": "Nombre minimum de sommets atteint.",
    "editor.error.noFeatureId":
        "Cette entité n'a pas d'identifiant : elle ne peut être ni modifiée ni supprimée.",

    // Aria / accessibility
    "editor.aria.closeMenu": "Fermer le menu d'édition",
    "editor.aria.closeModal": "Fermer le formulaire",
    "editor.aria.dragMenu": "Déplacer le menu d'édition",

    // Form validator errors (keys returned by field-renderer/validators.ts)
    // Field-renderer runtime errors (image upload, hours, dropdown fetch)

    // Field-renderer secondary labels

    // Accessibility
    "editor.placement.prompt": "Touchez la carte pour placer le point",
    "editor.placement.existingDetected": "Entité existante détectée :",
    "editor.placement.markerNew": "Nouveau point (glissez pour ajuster)",
    "editor.placement.markerExisting": "Point existant (glissez pour ajuster)",
    "editor.placement.duplicateTitle": "Une entité existe déjà ici",
    "editor.placement.duplicateBody":
        "{title} se trouve à {d} m de votre point. Que voulez-vous faire ?",
    "editor.placement.duplicateEdit": "Modifier l'existant",
    "editor.placement.duplicateCreate": "Créer quand même",
    "editor.placement.duplicateUnnamed": "Une entité",
    "editor.placement.editUnavailable": "Impossible d'ouvrir l'entité existante.",
    // The "add a POI" flow, moved down from the core with the button it serves.
    "editor.toolbar.poi_add": "Ajouter un POI",
    "editor.addform.unavailable": "L'éditeur n'est pas prêt — réessayez dans un instant.",
    "editor.export.session": "Exporter cette session",
    "editor.export.empty": "Aucune entité créée dans cette session.",
    "editor.export.done": "{count} entités exportées.",
    "editor.export.done_one": "{count} entité exportée.",
    "editor.keyboard.geometry.title": "Géométrie de l'entité",
    "editor.keyboard.vertex": "Sommet {index} sur {count}",
    "editor.keyboard.vertexPrompt": "Nouvelle place du sommet {index}",
    "editor.keyboard.moveFeature": "Déplacer l'entité",
    "editor.keyboard.movePrompt": "Nouvelle place du centre de l'entité",
    "editor.keyboard.done": "Terminer",
    "editor.keyboard.noOpenFeature": "Ouvrez d'abord la fiche de l'entité à modifier.",
};

export default lang_fr;
