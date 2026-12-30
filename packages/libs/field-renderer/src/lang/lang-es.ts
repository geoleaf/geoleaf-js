/*!
 * @geoleaf/field-renderer — built-in labels (es)
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * The library's `form.*` labels, in es.
 *
 * ⚠️ **Derived from `editor`'s catalogues, not rewritten** — these
 * translations were already in production and at parity across the six
 * locales. Rewriting them would have introduced silent variants where the
 * work aims for the opposite.
 */
import type { LangDict } from "./lang-fr.js";

const lang_es: LangDict = {
    "form.aria.badgeColor": "Color de la insignia",
    "form.aria.colorPicker": "Elegir un color",
    "form.aria.coordsCapture": "Capturar la posición desde el mapa",
    "form.aria.coordsCaptureUnavailable": "Capturar la posición desde el mapa (no disponible)",
    "form.aria.coordsCopy": "Copiar las coordenadas",
    "form.aria.imageRemove": "Eliminar la imagen",
    "form.aria.latitude": "Latitud",
    "form.aria.listMoveDown": "Bajar el elemento",
    "form.aria.listMoveUp": "Subir el elemento",
    "form.list.add": "+ Añadir",
    "form.aria.listRemove": "Eliminar el elemento",
    "form.aria.longitude": "Longitud",
    "form.aria.reviewRemove": "Eliminar la reseña",
    "form.aria.tableRowRemove": "Eliminar la fila",
    "form.aria.galleryMoveDown": "Retrasar la foto {0}",
    "form.aria.galleryMoveUp": "Adelantar la foto {0}",
    "form.aria.galleryRemove": "Eliminar la foto {0}",
    "form.aria.hoursClose": "{0}, cierre",
    "form.aria.hoursOpen": "{0}, apertura",
    "form.aria.stars": "{0} de {1}",
    "form.aria.tagRemove": "Quitar {0}",
    "form.label.galleryAdd": "Añadir fotos",
    "form.label.noChoice": "— Ninguna opción —",
    "form.label.required": "obligatorio",
    "form.error.color": "Color no válido (se espera #rrggbb, rgb(), hsl() o un nombre de color).",
    "form.error.date": "Fecha no válida (se espera el formato AAAA-MM-DD).",
    "form.error.email": "Dirección de correo electrónico no válida.",
    "form.error.fetchFailed": "No se pudieron cargar las opciones.",
    "form.error.imageCanvas": "Compresión no disponible en este dispositivo",
    "form.error.imageCompress": "Falló la compresión de la imagen",
    "form.error.imageDecode": "Imagen ilegible o dañada",
    "form.error.imageRead": "No se pudo leer el archivo",
    "form.error.imageSize": "El archivo de imagen es demasiado grande.",
    "form.error.imageType": "Tipo de archivo de imagen no admitido.",
    "form.error.max": "Valor demasiado alto.",
    "form.error.maxLength": "Texto demasiado largo.",
    "form.error.min": "Valor demasiado bajo.",
    "form.error.minItems": "Número de elementos insuficiente.",
    "form.error.minLength": "Texto demasiado corto.",
    "form.error.pattern": "Formato no válido.",
    "form.error.phoneE164": "Número de teléfono no válido.",
    "form.error.required": "Este campo es obligatorio.",
    "form.error.tel": "Número de teléfono no válido.",
    "form.error.timeFormat": "Formato de hora no válido (se espera HH:MM).",
    "form.error.uploadFailed": "Error al subir la imagen.",
    "form.error.url": "URL no válida. Protocolos aceptados: http, https, mailto, tel.",
    "form.label.add": "Añadir",
    "form.label.cancel": "Cancelar",
    "form.label.capture": "Capturar",
    "form.label.imageDropzone": "Haga clic o arrastre una imagen aquí",
    "form.label.linkLabel": "Etiqueta (opcional)",
    "form.label.reviewAdd": "Añadir una reseña",
    "form.label.reviewRating": "Valoración",
    "form.label.tableAddRow": "Añadir una fila",
    "form.placeholder.lat": "Lat",
    "form.placeholder.lng": "Lon",
    "form.placeholder.reviewAuthor": "Autor",
    "form.placeholder.reviewComment": "Comentario",
    "form.title.captureUnavailable": "La captura desde el mapa no está disponible en este contexto",
    "form.hours.day.mon": "Lun",
    "form.hours.day.tue": "Mar",
    "form.hours.day.wed": "Mié",
    "form.hours.day.thu": "Jue",
    "form.hours.day.fri": "Vie",
    "form.hours.day.sat": "Sáb",
    "form.hours.day.sun": "Dom",
    "form.hours.closed": "Cerrado",
    "form.hours.copyAll": "Copiar a todos los días",
};

export default lang_es;
