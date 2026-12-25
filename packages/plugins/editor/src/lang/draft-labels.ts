/*!
 * @geoleaf-plugins/editor — Labels of the entry kept across a reload, in the six languages
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The labels of the offer to resume an entry, and of its outcomes.
 *
 * ⚠️ Kept OUT of the `lang-<code>.ts` dictionaries on purpose: those boot with the editor, whose
 * boot weight is budgeted, and these are read only by the chunk that offers an entry back
 * (`local-draft-engine.ts`), which registers them when it lands. One file for the six languages:
 * a key added here is added everywhere, or the catalogue test refuses it.
 */
const DRAFT_LABELS: Record<string, Record<string, string>> = {
    fr: {
        "editor.draft.resume.confirm":
            "Une saisie interrompue a été retrouvée. Reprendre la saisie ?",
        "editor.draft.resume.accept": "Reprendre",
        "editor.draft.resume.decline": "Abandonner la saisie",
        "editor.draft.resumed": "Saisie reprise.",
        "editor.draft.resumedMissing": "Saisie reprise. À remettre : {fields}.",
        "editor.draft.discarded.schema":
            "La saisie interrompue n'a pas été reprise : le formulaire de sa couche a changé.",
        "editor.draft.discarded.layer":
            "La saisie interrompue n'a pas été reprise : sa couche n'est plus modifiable.",
        "editor.draft.discarded.unreadable":
            "La saisie interrompue n'a pas été reprise : elle est illisible.",
    },
    en: {
        "editor.draft.resume.confirm": "An interrupted entry was found. Resume your entry?",
        "editor.draft.resume.accept": "Resume",
        "editor.draft.resume.decline": "Discard the entry",
        "editor.draft.resumed": "Entry resumed.",
        "editor.draft.resumedMissing": "Entry resumed. To fill in again: {fields}.",
        "editor.draft.discarded.schema":
            "The interrupted entry was not resumed: the form of its layer has changed.",
        "editor.draft.discarded.layer":
            "The interrupted entry was not resumed: its layer can no longer be edited.",
        "editor.draft.discarded.unreadable":
            "The interrupted entry was not resumed: it cannot be read.",
    },
    es: {
        "editor.draft.resume.confirm":
            "Se ha encontrado una entrada interrumpida. ¿Reanudar la entrada?",
        "editor.draft.resume.accept": "Reanudar",
        "editor.draft.resume.decline": "Descartar la entrada",
        "editor.draft.resumed": "Entrada reanudada.",
        "editor.draft.resumedMissing": "Entrada reanudada. Para volver a rellenar: {fields}.",
        "editor.draft.discarded.schema":
            "La entrada interrumpida no se ha reanudado: el formulario de su capa ha cambiado.",
        "editor.draft.discarded.layer":
            "La entrada interrumpida no se ha reanudado: su capa ya no se puede editar.",
        "editor.draft.discarded.unreadable":
            "La entrada interrumpida no se ha reanudado: no se puede leer.",
    },
    de: {
        "editor.draft.resume.confirm":
            "Eine unterbrochene Eingabe wurde gefunden. Eingabe fortsetzen?",
        "editor.draft.resume.accept": "Fortsetzen",
        "editor.draft.resume.decline": "Eingabe verwerfen",
        "editor.draft.resumed": "Eingabe fortgesetzt.",
        "editor.draft.resumedMissing": "Eingabe fortgesetzt. Erneut auszufüllen: {fields}.",
        "editor.draft.discarded.schema":
            "Die unterbrochene Eingabe wurde nicht fortgesetzt: Das Formular ihrer Ebene hat sich geändert.",
        "editor.draft.discarded.layer":
            "Die unterbrochene Eingabe wurde nicht fortgesetzt: Ihre Ebene kann nicht mehr bearbeitet werden.",
        "editor.draft.discarded.unreadable":
            "Die unterbrochene Eingabe wurde nicht fortgesetzt: Sie ist nicht lesbar.",
    },
    it: {
        "editor.draft.resume.confirm":
            "È stato trovato un inserimento interrotto. Riprendere l'inserimento?",
        "editor.draft.resume.accept": "Riprendi",
        "editor.draft.resume.decline": "Scarta l'inserimento",
        "editor.draft.resumed": "Inserimento ripreso.",
        "editor.draft.resumedMissing": "Inserimento ripreso. Da reinserire: {fields}.",
        "editor.draft.discarded.schema":
            "L'inserimento interrotto non è stato ripreso: il modulo del suo livello è cambiato.",
        "editor.draft.discarded.layer":
            "L'inserimento interrotto non è stato ripreso: il suo livello non è più modificabile.",
        "editor.draft.discarded.unreadable":
            "L'inserimento interrotto non è stato ripreso: non è leggibile.",
    },
    pt: {
        "editor.draft.resume.confirm":
            "Foi encontrada uma introdução interrompida. Retomar a introdução?",
        "editor.draft.resume.accept": "Retomar",
        "editor.draft.resume.decline": "Descartar a introdução",
        "editor.draft.resumed": "Introdução retomada.",
        "editor.draft.resumedMissing": "Introdução retomada. A preencher de novo: {fields}.",
        "editor.draft.discarded.schema":
            "A introdução interrompida não foi retomada: o formulário da sua camada mudou.",
        "editor.draft.discarded.layer":
            "A introdução interrompida não foi retomada: a sua camada já não é editável.",
        "editor.draft.discarded.unreadable":
            "A introdução interrompida não foi retomada: não é legível.",
    },
};

export default DRAFT_LABELS;
