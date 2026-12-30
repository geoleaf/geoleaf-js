/*!
 * @geoleaf/field-renderer — built-in labels (en)
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * The library's `form.*` labels, in en.
 *
 * ⚠️ **Derived from `editor`'s catalogues, not rewritten** — these
 * translations were already in production and at parity across the six
 * locales. Rewriting them would have introduced silent variants where the
 * work aims for the opposite.
 */
import type { LangDict } from "./lang-fr.js";

const lang_en: LangDict = {
    "form.aria.badgeColor": "Badge color",
    "form.aria.colorPicker": "Pick a color",
    "form.aria.coordsCapture": "Capture position from map",
    "form.aria.coordsCaptureUnavailable": "Capture position from map (unavailable)",
    "form.aria.coordsCopy": "Copy coordinates",
    "form.aria.imageRemove": "Remove image",
    "form.aria.latitude": "Latitude",
    "form.aria.listMoveDown": "Move item down",
    "form.aria.listMoveUp": "Move item up",
    "form.list.add": "+ Add",
    "form.aria.listRemove": "Remove item",
    "form.aria.longitude": "Longitude",
    "form.aria.reviewRemove": "Remove review",
    "form.aria.tableRowRemove": "Remove row",
    "form.aria.galleryMoveDown": "Move photo {0} back",
    "form.aria.galleryMoveUp": "Move photo {0} forward",
    "form.aria.galleryRemove": "Remove photo {0}",
    "form.aria.hoursClose": "{0}, closing",
    "form.aria.hoursOpen": "{0}, opening",
    "form.aria.stars": "{0} out of {1}",
    "form.aria.tagRemove": "Remove {0}",
    "form.label.galleryAdd": "Add photos",
    "form.label.noChoice": "— No choice —",
    "form.label.required": "required",
    "form.error.color": "Invalid color (expected #rrggbb, rgb(), hsl() or a color name).",
    "form.error.date": "Invalid date (YYYY-MM-DD expected).",
    "form.error.email": "Invalid email address.",
    "form.error.fetchFailed": "Failed to load options.",
    "form.error.imageCanvas": "Compression unavailable on this device",
    "form.error.imageCompress": "Image compression failed",
    "form.error.imageDecode": "Unreadable or corrupted image",
    "form.error.imageRead": "Could not read the file",
    "form.error.imageSize": "Image file is too large.",
    "form.error.imageType": "Unsupported image file type.",
    "form.error.max": "Value is too high.",
    "form.error.maxLength": "Text is too long.",
    "form.error.min": "Value is too low.",
    "form.error.minItems": "Not enough items.",
    "form.error.minLength": "Text is too short.",
    "form.error.pattern": "Invalid format.",
    "form.error.phoneE164": "Invalid phone number.",
    "form.error.required": "This field is required.",
    "form.error.tel": "Invalid phone number.",
    "form.error.timeFormat": "Invalid time format (HH:MM expected).",
    "form.error.uploadFailed": "Image upload failed.",
    "form.error.url": "Invalid URL. Accepted protocols: http, https, mailto, tel.",
    "form.label.add": "Add",
    "form.label.cancel": "Cancel",
    "form.label.capture": "Capture",
    "form.label.imageDropzone": "Click or drag an image here",
    "form.label.linkLabel": "Label (optional)",
    "form.label.reviewAdd": "Add review",
    "form.label.reviewRating": "Rating",
    "form.label.tableAddRow": "Add row",
    "form.placeholder.lat": "Lat",
    "form.placeholder.lng": "Lng",
    "form.placeholder.reviewAuthor": "Author",
    "form.placeholder.reviewComment": "Comment",
    "form.title.captureUnavailable": "Map capture not available in this context",
    "form.hours.day.mon": "Mon",
    "form.hours.day.tue": "Tue",
    "form.hours.day.wed": "Wed",
    "form.hours.day.thu": "Thu",
    "form.hours.day.fri": "Fri",
    "form.hours.day.sat": "Sat",
    "form.hours.day.sun": "Sun",
    "form.hours.closed": "Closed",
    "form.hours.copyAll": "Copy to all days",
};

export default lang_en;
