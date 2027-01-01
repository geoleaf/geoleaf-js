/*!
 * @geoleaf-plugins/table — German dictionary
 * © 2026 Mattieu Pottier — MIT License
 *
 * Flat key → label map (the core i18n table is flat; the namespace passed to
 * `registerDict` is only a dedup bucket, not a key prefix).
 *
 * `placeholder.search.input` is intentionally absent: the core defines it in all
 * six locales and core keys win over plugin keys in `getLabel`'s cascade
 * (`_active[key] ?? _pluginActive[key]`), so a copy here would never be read.
 * https://geoleaf.dev
 */
import type { LangDict } from "./lang-fr.js";

const lang_de: LangDict = {
    "table.toolbar.button": "Tabelle",
    "ui.table.layer_placeholder": "Ebene auswählen...",
    "ui.table.no_visible_layer": "Keine Ebene mit Tabelle",
    "ui.table.zoomToSelection": "Auf Auswahl zoomen",
    "ui.table.highlight": "Hervorheben",
    "ui.table.exportSelection": "Exportieren",
    "ui.table.exportShown": "{n} angezeigte Zeilen",
    "ui.table.exportShown_one": "1 angezeigte Zeile",
    "ui.table.exportTicked": "{n} markierte Zeilen",
    "ui.table.exportTicked_one": "1 markierte Zeile",
    "ui.table.searchCount": "Zeilen: {n} / {total}",
    "ui.table.capped": "Ebene gekürzt: {kept} von {total} Zeilen angezeigt.",
    "ui.table.empty": "Keine Zeile anzuzeigen.",
    "ui.table.nothingToExport": "Nichts zu exportieren.",
    "aria.table.layerSelect": "Anzuzeigende Ebene",
    "aria.table.selectAll": "Alle Zeilen auswählen",
    "aria.table.selectRow": "Zeile {row} auswählen",
    "aria.table.openRow": "Details öffnen: {row}",
    "aria.table.search": "Tabelle durchsuchen",
};

export default lang_de;
