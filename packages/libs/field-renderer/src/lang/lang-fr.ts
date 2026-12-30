/*!
 * @geoleaf/field-renderer — built-in labels (fr)
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * The library's `form.*` labels, in fr.
 *
 * ⚠️ **Derived from `editor`'s catalogues, not rewritten** — these
 * translations were already in production and at parity across the six
 * locales. Rewriting them would have introduced silent variants where the
 * work aims for the opposite.
 */
const lang_fr = {
    "form.aria.badgeColor": "Couleur du badge",
    "form.aria.colorPicker": "Choisir une couleur",
    "form.aria.coordsCapture": "Capturer la position depuis la carte",
    "form.aria.coordsCaptureUnavailable": "Capturer la position depuis la carte (indisponible)",
    "form.aria.coordsCopy": "Copier les coordonnées",
    "form.aria.imageRemove": "Supprimer l'image",
    "form.aria.latitude": "Latitude",
    "form.aria.listMoveDown": "Descendre l'élément",
    "form.aria.listMoveUp": "Monter l'élément",
    "form.list.add": "+ Ajouter",
    "form.aria.listRemove": "Supprimer l'élément",
    "form.aria.longitude": "Longitude",
    "form.aria.reviewRemove": "Supprimer l'avis",
    "form.aria.tableRowRemove": "Supprimer la ligne",
    "form.aria.galleryMoveDown": "Reculer la photo {0}",
    "form.aria.galleryMoveUp": "Avancer la photo {0}",
    "form.aria.galleryRemove": "Supprimer la photo {0}",
    "form.aria.hoursClose": "{0}, fermeture",
    "form.aria.hoursOpen": "{0}, ouverture",
    "form.aria.stars": "{0} sur {1}",
    "form.aria.tagRemove": "Retirer {0}",
    "form.label.galleryAdd": "Ajouter des photos",
    "form.label.noChoice": "— Aucun choix —",
    "form.label.required": "obligatoire",
    "form.error.color": "Couleur invalide (#rrggbb, rgb(), hsl() ou nom de couleur attendu).",
    "form.error.date": "Date invalide (format AAAA-MM-JJ attendu).",
    "form.error.email": "Adresse e-mail invalide.",
    "form.error.fetchFailed": "Échec du chargement des options.",
    "form.error.imageCanvas": "Compression indisponible sur cet appareil",
    "form.error.imageCompress": "La compression de l'image a échoué",
    "form.error.imageDecode": "Image illisible ou corrompue",
    "form.error.imageRead": "Lecture du fichier impossible",
    "form.error.imageSize": "Image trop volumineuse.",
    "form.error.imageType": "Type de fichier image non accepté.",
    "form.error.max": "Valeur trop élevée.",
    "form.error.maxLength": "Texte trop long.",
    "form.error.min": "Valeur trop faible.",
    "form.error.minItems": "Nombre d'éléments insuffisant.",
    "form.error.minLength": "Texte trop court.",
    "form.error.pattern": "Format invalide.",
    "form.error.phoneE164": "Numéro de téléphone invalide.",
    "form.error.required": "Ce champ est obligatoire.",
    "form.error.tel": "Numéro de téléphone invalide.",
    "form.error.timeFormat": "Format d'heure invalide (HH:MM attendu).",
    "form.error.uploadFailed": "Échec de l'envoi de l'image.",
    "form.error.url": "URL invalide. Protocoles acceptés : http, https, mailto, tel.",
    "form.label.add": "Ajouter",
    "form.label.cancel": "Annuler",
    "form.label.capture": "Capturer",
    "form.label.imageDropzone": "Cliquez ou glissez une image ici",
    "form.label.linkLabel": "Libellé (optionnel)",
    "form.label.reviewAdd": "Ajouter un avis",
    "form.label.reviewRating": "Note",
    "form.label.tableAddRow": "Ajouter une ligne",
    "form.placeholder.lat": "Lat",
    "form.placeholder.lng": "Lon",
    "form.placeholder.reviewAuthor": "Auteur",
    "form.placeholder.reviewComment": "Commentaire",
    "form.title.captureUnavailable":
        "La capture depuis la carte n'est pas disponible dans ce contexte",
    "form.hours.day.mon": "Lun",
    "form.hours.day.tue": "Mar",
    "form.hours.day.wed": "Mer",
    "form.hours.day.thu": "Jeu",
    "form.hours.day.fri": "Ven",
    "form.hours.day.sat": "Sam",
    "form.hours.day.sun": "Dim",
    "form.hours.closed": "Fermé",
    "form.hours.copyAll": "Copier sur tous les jours",
};

/** The table of a language: the keys of the French one, and no other. */
export type LangDict = Record<keyof typeof lang_fr, string>;

export default lang_fr;
