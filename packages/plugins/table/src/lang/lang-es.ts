/*!
 * @geoleaf-plugins/table — Spanish dictionary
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

const lang_es: LangDict = {
    "table.toolbar.button": "Tabla",
    "ui.table.layer_placeholder": "Seleccionar una capa...",
    "ui.table.no_visible_layer": "Ninguna capa que listar",
    "ui.table.zoomToSelection": "Zoom a la selección",
    "ui.table.highlight": "Resaltar",
    "ui.table.exportSelection": "Exportar",
    "ui.table.exportShown": "{n} filas mostradas",
    "ui.table.exportShown_one": "1 fila mostrada",
    "ui.table.exportTicked": "{n} filas marcadas",
    "ui.table.exportTicked_one": "1 fila marcada",
    "ui.table.searchCount": "Filas: {n} / {total}",
    "ui.table.capped": "Capa truncada: {kept} de {total} filas mostradas.",
    "ui.table.empty": "Ninguna fila que mostrar.",
    "ui.table.nothingToExport": "Nada que exportar.",
    "aria.table.layerSelect": "Capa que mostrar en la tabla",
    "aria.table.selectAll": "Seleccionar todas las filas",
    "aria.table.selectRow": "Seleccionar la fila {row}",
    "aria.table.openRow": "Abrir la ficha: {row}",
    "aria.table.search": "Buscar en la tabla",
};

export default lang_es;
