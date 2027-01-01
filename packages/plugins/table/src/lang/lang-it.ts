/*!
 * @geoleaf-plugins/table — Italian dictionary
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

const lang_it: LangDict = {
    "table.toolbar.button": "Tabella",
    "ui.table.layer_placeholder": "Seleziona un livello...",
    "ui.table.no_visible_layer": "Nessun livello da elencare",
    "ui.table.zoomToSelection": "Zoom sulla selezione",
    "ui.table.highlight": "Evidenzia",
    "ui.table.exportSelection": "Esporta",
    "ui.table.exportShown": "{n} righe visualizzate",
    "ui.table.exportShown_one": "1 riga visualizzata",
    "ui.table.exportTicked": "{n} righe selezionate",
    "ui.table.exportTicked_one": "1 riga selezionata",
    "ui.table.searchCount": "Righe: {n} / {total}",
    "ui.table.capped": "Livello troncato: {kept} su {total} righe mostrate.",
    "ui.table.empty": "Nessuna riga da mostrare.",
    "ui.table.nothingToExport": "Niente da esportare.",
    "aria.table.layerSelect": "Livello da visualizzare nella tabella",
    "aria.table.selectAll": "Seleziona tutte le righe",
    "aria.table.selectRow": "Seleziona la riga {row}",
    "aria.table.openRow": "Apri la scheda: {row}",
    "aria.table.search": "Cerca nella tabella",
};

export default lang_it;
