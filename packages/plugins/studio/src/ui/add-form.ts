/*!
 * @geoleaf-plugins/studio — the form of a « + » tab
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * What the « + » tab of `layers`, of `plugins` or of a layer's styles asks before adding: an
 * identifier, checked against the draft before any command exists; for a layer, also the name the
 * layer manager shows and the themes that show it; for a style, its name.
 */

import { createEl, tLabel } from "@geoleaf/host-runtime";

import type { IdentifierProblem, NewLayer } from "../domain/commands/structure.js";

import "../css/geoleaf-studio-layers.css";

import { textEl as text } from "./dom.js";

/** Where an add form's gestures go. */
export interface AddIntents {
    /** Checks a new identifier for the list being added to. */
    readonly check: (kind: AddKind, id: string) => IdentifierProblem | null;
    readonly addLayer: (id: string, options: NewLayer) => void;
    readonly addModule: (id: string) => void;
    /** Adds a style to the layer whose styles the tab belongs to. */
    readonly addStyle: (id: string, label: string) => void;
}

/** What a « + » tab adds. */
type AddKind = "layer" | "module" | "style";

/** What an add form offers. */
interface AddChoices {
    /** The modules the descriptor knows, suggested for a module. */
    readonly modules: readonly string[];
    /** The themes a new layer can be shown in. */
    readonly themes: readonly string[];
}

/**
 * Renders the form of a « + » tab.
 *
 * @param panel - The panel to append the form to.
 * @param kind - What the tab adds.
 * @param intents - Where its gestures go.
 * @param choices - The suggestions and the themes.
 * @returns The identifier field, to focus.
 */
export function renderAddForm(
    panel: HTMLElement,
    kind: AddKind,
    intents: AddIntents,
    choices: AddChoices
): HTMLElement {
    const form = createEl("form", "gl-studio-form", { novalidate: "" });
    const inputId = `gl-studio-new-${kind}`;
    const errorId = `${inputId}-error`;
    const input = textInput(inputId, tLabel(`studio.form.${kind}Id`), form);
    const help = text(
        "p",
        "gl-studio-help",
        tLabel(kind === "module" ? "studio.form.moduleIdHelp" : "studio.form.idHelp")
    );
    help.id = `${inputId}-help`;
    input.setAttribute("aria-describedby", help.id);
    if (kind === "module" && choices.modules.length) {
        // The modules the descriptor knows — every capability and plugin with a configuration —
        // offered as suggestions; any identifier stays accepted.
        const list = createEl("datalist", undefined, { id: `${inputId}-known` });
        for (const id of choices.modules) list.append(createEl("option", undefined, { value: id }));
        input.setAttribute("list", list.id);
        form.append(list);
    }
    const error = text("p", "gl-studio-error", "");
    error.id = errorId;
    form.append(help, error);
    const layer = kind === "layer" ? layerFields(form, choices.themes) : null;
    const styleLabel =
        kind === "style"
            ? textInput("gl-studio-new-style-label", tLabel("studio.form.styleLabel"), form)
            : null;
    const submit = text("button", "gl-studio-btn", tLabel("studio.form.add"));
    submit.setAttribute("type", "submit");
    form.append(submit);
    form.addEventListener("submit", (event) => {
        event.preventDefault();
        const id = input.value.trim();
        const problem = intents.check(kind, id);
        error.textContent = problem ? tLabel(problem) : "";
        input.setAttribute("aria-invalid", String(problem !== null));
        input.setAttribute("aria-describedby", problem ? `${errorId} ${help.id}` : help.id);
        if (problem) {
            input.focus();
            return;
        }
        if (layer) intents.addLayer(id, layer());
        else if (styleLabel) intents.addStyle(id, styleLabel.value);
        else intents.addModule(id);
    });
    panel.append(form);
    return input;
}

/**
 * The name and theme fields of a new layer.
 *
 * @param form - The form to append them to.
 * @param themes - The themes the draft declares.
 * @returns What the fields hold, read at submit.
 */
function layerFields(form: HTMLElement, themes: readonly string[]): () => NewLayer {
    const label = textInput("gl-studio-new-layer-label", tLabel("studio.form.layerLabel"), form);
    const boxes: HTMLInputElement[] = [];
    if (themes.length) {
        const set = createEl("fieldset", "gl-studio-fieldset");
        set.append(text("legend", undefined, tLabel("studio.form.layerThemes")));
        themes.forEach((theme, index) => {
            const id = `gl-studio-new-layer-theme-${index}`;
            const box = createEl("input", undefined, { id, type: "checkbox", value: theme });
            const row = text("label", "gl-studio-check", "");
            row.setAttribute("for", id);
            row.append(box, " ", theme);
            boxes.push(box);
            set.append(row);
        });
        form.append(set);
    } else {
        form.append(text("p", "gl-studio-help", tLabel("studio.form.layerNoTheme")));
    }
    return () => ({
        label: label.value,
        styleLabel: tLabel("studio.style.defaultLabel"),
        themes: boxes.filter((b) => b.checked).map((b) => b.value),
    });
}

function textInput(id: string, caption: string, form: HTMLElement): HTMLInputElement {
    const label = text("label", undefined, caption);
    label.setAttribute("for", id);
    const input = createEl("input", "gl-studio-input", {
        id,
        type: "text",
        autocomplete: "off",
        spellcheck: "false",
    });
    form.append(label, input);
    return input;
}
