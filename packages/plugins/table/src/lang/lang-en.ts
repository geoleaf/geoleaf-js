/*!
 * @geoleaf-plugins/table — English dictionary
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

const lang_en: LangDict = {
    "table.toolbar.button": "Table",
    "ui.table.layer_placeholder": "Select a layer...",
    "ui.table.no_visible_layer": "No layer to list",
    "ui.table.zoomToSelection": "Zoom to selection",
    "ui.table.highlight": "Highlight",
    "ui.table.exportSelection": "Export",
    "ui.table.exportShown": "{n} rows shown",
    "ui.table.exportShown_one": "1 row shown",
    "ui.table.exportTicked": "{n} ticked rows",
    "ui.table.exportTicked_one": "1 ticked row",
    "ui.table.searchCount": "Rows: {n} / {total}",
    "ui.table.capped": "Layer truncated: {kept} of {total} rows shown.",
    "ui.table.empty": "No row to show.",
    "ui.table.nothingToExport": "Nothing to export.",
    "aria.table.layerSelect": "Layer to display in the table",
    "aria.table.selectAll": "Select all rows",
    "aria.table.selectRow": "Select row {row}",
    "aria.table.openRow": "Open the card: {row}",
    "aria.table.search": "Search the table",
};

export default lang_en;
