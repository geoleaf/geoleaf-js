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
const lang_pt: Record<string, string> = {
    "table.toolbar.button": "Tabela",
    "ui.table.layer_placeholder": "Selecionar uma camada...",
    "ui.table.no_visible_layer": "Nenhuma camada visível",
    "ui.table.zoomToSelection": "Zoom para a seleção",
    "ui.table.highlight": "Realçar",
    "ui.table.exportSelection": "Exportar",
    "ui.table.exportLayer": "Camada",
    "ui.table.searchCount": "Linhas: {n} / {total}",
    "ui.table.capped": "Camada truncada: {kept} de {total} linhas exibidas.",
    "ui.table.empty": "Nenhuma linha a mostrar.",
    "ui.table.nothingToExport": "Nada para exportar.",
    "aria.table.panel": "Tabela de dados",
    "aria.table.resize": "Altura da tabela",
    "aria.table.hide": "Ocultar a tabela",
    "aria.table.layerSelect": "Camada a exibir na tabela",
    "aria.table.selectAll": "Selecionar todas as linhas",
    "aria.table.selectRow": "Selecionar a linha {row}",
    "aria.table.search": "Pesquisar na tabela",
};

export default lang_pt;
