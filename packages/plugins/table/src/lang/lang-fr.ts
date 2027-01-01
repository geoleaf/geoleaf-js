/*!
 * @geoleaf-plugins/table — French dictionary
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
const lang_fr = {
    "table.toolbar.button": "Tableau",
    "ui.table.layer_placeholder": "Sélectionner une couche...",
    "ui.table.no_visible_layer": "Aucune couche à lister",
    "ui.table.zoomToSelection": "Zoom sur la sélection",
    "ui.table.highlight": "Surbrillance",
    "ui.table.exportSelection": "Exporter",
    "ui.table.exportShown": "{n} lignes affichées",
    "ui.table.exportShown_one": "1 ligne affichée",
    "ui.table.exportTicked": "{n} lignes cochées",
    "ui.table.exportTicked_one": "1 ligne cochée",
    "ui.table.searchCount": "Lignes : {n} / {total}",
    "ui.table.capped": "Couche tronquée : {kept} sur {total} lignes affichées.",
    "ui.table.empty": "Aucune ligne à afficher.",
    "ui.table.nothingToExport": "Rien à exporter.",
    "aria.table.layerSelect": "Couche à afficher dans le tableau",
    "aria.table.selectAll": "Sélectionner toutes les lignes",
    "aria.table.selectRow": "Sélectionner la ligne {row}",
    "aria.table.openRow": "Ouvrir la fiche : {row}",
    "aria.table.search": "Rechercher dans le tableau",
};

/** The table of a language: the keys of the French one, and no other. */
export type LangDict = Record<keyof typeof lang_fr, string>;

export default lang_fr;
