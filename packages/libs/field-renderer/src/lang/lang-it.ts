/*!
 * @geoleaf/field-renderer — built-in labels (it)
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * The library's `form.*` labels, in it.
 *
 * ⚠️ **Derived from `editor`'s catalogues, not rewritten** — these
 * translations were already in production and at parity across the six
 * locales. Rewriting them would have introduced silent variants where the
 * work aims for the opposite.
 */
import type { LangDict } from "./lang-fr.js";

const lang_it: LangDict = {
    "form.aria.badgeColor": "Colore del badge",
    "form.aria.colorPicker": "Scegli un colore",
    "form.aria.coordsCapture": "Cattura la posizione dalla mappa",
    "form.aria.coordsCaptureUnavailable": "Cattura la posizione dalla mappa (non disponibile)",
    "form.aria.coordsCopy": "Copia le coordinate",
    "form.aria.imageRemove": "Rimuovi l'immagine",
    "form.aria.latitude": "Latitudine",
    "form.aria.listMoveDown": "Sposta l'elemento in giù",
    "form.aria.listMoveUp": "Sposta l'elemento in su",
    "form.list.add": "+ Aggiungi",
    "form.aria.listRemove": "Rimuovi l'elemento",
    "form.aria.longitude": "Longitudine",
    "form.aria.reviewRemove": "Rimuovi la recensione",
    "form.aria.tableRowRemove": "Rimuovi la riga",
    "form.aria.galleryMoveDown": "Sposta indietro la foto {0}",
    "form.aria.galleryMoveUp": "Sposta avanti la foto {0}",
    "form.aria.galleryRemove": "Rimuovi la foto {0}",
    "form.aria.hoursClose": "{0}, chiusura",
    "form.aria.hoursOpen": "{0}, apertura",
    "form.aria.stars": "{0} su {1}",
    "form.aria.tagRemove": "Rimuovi {0}",
    "form.label.galleryAdd": "Aggiungi foto",
    "form.label.noChoice": "— Nessuna scelta —",
    "form.label.required": "obbligatorio",
    "form.error.color": "Colore non valido (atteso #rrggbb, rgb(), hsl() o un nome di colore).",
    "form.error.date": "Data non valida (formato AAAA-MM-GG previsto).",
    "form.error.email": "Indirizzo e-mail non valido.",
    "form.error.fetchFailed": "Impossibile caricare le opzioni.",
    "form.error.imageCanvas": "Compressione non disponibile su questo dispositivo",
    "form.error.imageCompress": "Compressione dell'immagine non riuscita",
    "form.error.imageDecode": "Immagine illeggibile o danneggiata",
    "form.error.imageRead": "Impossibile leggere il file",
    "form.error.imageSize": "Il file immagine è troppo grande.",
    "form.error.imageType": "Tipo di file immagine non supportato.",
    "form.error.max": "Valore troppo alto.",
    "form.error.maxLength": "Testo troppo lungo.",
    "form.error.min": "Valore troppo basso.",
    "form.error.minItems": "Numero di elementi insufficiente.",
    "form.error.minLength": "Testo troppo corto.",
    "form.error.pattern": "Formato non valido.",
    "form.error.phoneE164": "Numero di telefono non valido.",
    "form.error.required": "Questo campo è obbligatorio.",
    "form.error.tel": "Numero di telefono non valido.",
    "form.error.timeFormat": "Formato orario non valido (previsto HH:MM).",
    "form.error.uploadFailed": "Caricamento dell'immagine non riuscito.",
    "form.error.url": "URL non valido. Protocolli accettati: http, https, mailto, tel.",
    "form.label.add": "Aggiungi",
    "form.label.cancel": "Annulla",
    "form.label.capture": "Cattura",
    "form.label.imageDropzone": "Clicca o trascina un'immagine qui",
    "form.label.linkLabel": "Etichetta (opzionale)",
    "form.label.reviewAdd": "Aggiungi una recensione",
    "form.label.reviewRating": "Valutazione",
    "form.label.tableAddRow": "Aggiungi una riga",
    "form.placeholder.lat": "Lat",
    "form.placeholder.lng": "Lon",
    "form.placeholder.reviewAuthor": "Autore",
    "form.placeholder.reviewComment": "Commento",
    "form.title.captureUnavailable": "La cattura dalla mappa non è disponibile in questo contesto",
    "form.hours.day.mon": "Lun",
    "form.hours.day.tue": "Mar",
    "form.hours.day.wed": "Mer",
    "form.hours.day.thu": "Gio",
    "form.hours.day.fri": "Ven",
    "form.hours.day.sat": "Sab",
    "form.hours.day.sun": "Dom",
    "form.hours.closed": "Chiuso",
    "form.hours.copyAll": "Copia a tutti i giorni",
};

export default lang_it;
