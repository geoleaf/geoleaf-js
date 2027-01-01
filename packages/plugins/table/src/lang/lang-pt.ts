/*!
 * @geoleaf-plugins/table — Portuguese dictionary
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

const lang_pt: LangDict = {
    "table.toolbar.button": "Tabela",
    "ui.table.layer_placeholder": "Selecionar uma camada...",
    "ui.table.no_visible_layer": "Nenhuma camada para listar",
    "ui.table.zoomToSelection": "Zoom para a seleção",
    "ui.table.highlight": "Realçar",
    "ui.table.exportSelection": "Exportar",
    "ui.table.exportShown": "{n} linhas apresentadas",
    "ui.table.exportShown_one": "1 linha apresentada",
    "ui.table.exportTicked": "{n} linhas marcadas",
    "ui.table.exportTicked_one": "1 linha marcada",
    "ui.table.searchCount": "Linhas: {n} / {total}",
    "ui.table.capped": "Camada truncada: {kept} de {total} linhas exibidas.",
    "ui.table.empty": "Nenhuma linha a mostrar.",
    "ui.table.nothingToExport": "Nada para exportar.",
    "aria.table.layerSelect": "Camada a exibir na tabela",
    "aria.table.selectAll": "Selecionar todas as linhas",
    "aria.table.selectRow": "Selecionar a linha {row}",
    "aria.table.openRow": "Abrir a ficha: {row}",
    "aria.table.search": "Pesquisar na tabela",
};

export default lang_pt;
