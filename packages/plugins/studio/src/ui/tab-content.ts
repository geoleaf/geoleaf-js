/*!
 * @geoleaf-plugins/studio — the content of the selected tab
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * What the panel under the tabs shows for a route. A file tab names its file and, for the profile,
 * the core files and the module files, shows its form — generated from the settings descriptor,
 * which is fetched the first time a form opens. The two growing lists — layers and modules — are
 * added to and removed from here, which is what makes the tabs follow the tree. A layer's Data
 * tab and the icons tab import data files. The layer and style files keep their path only: their
 * forms come with the layer editor.
 */

import { createEl, tLabel } from "@geoleaf/host-runtime";

import type { IdentifierProblem } from "../domain/commands/structure.js";
import type { DraftFile } from "../domain/draft.js";
import type { JsonValue } from "../domain/json.js";
import { ADD_TAB, OVERVIEW_TAB, type TabNode } from "../domain/tree.js";
import { type Descriptor, entryFor, type Param } from "../services/descriptor.js";

import { renderDataTab, renderIconsTab, type DataTabView, type IconsTabView } from "./data-tab.js";
import type { SourceAction } from "./source-form.js";
import { keepTyped } from "./form-parts.js";
import {
    type BasemapAction,
    type BasemapWizardView,
    renderBasemapWizard,
} from "./basemap-wizard.js";
import { actionButton, textEl as text } from "./dom.js";
import { type FilterState } from "./param-filters.js";
import { renderFileForm } from "./param-form.js";
import { labelText } from "./tabs.js";

/** Keys of `profile.json` the studio writes itself: the file list and the bundle name. */
const STUDIO_KEYS = /^(?:Files\.|bundleFile$)/;

/** The intents a panel can express. The shell turns them into commands. */
export interface PanelIntents {
    /** Checks a new identifier for the list being added to. */
    readonly check: (kind: "layer" | "module", id: string) => IdentifierProblem | null;
    readonly addLayer: (id: string) => void;
    readonly removeLayer: (id: string) => void;
    readonly addModule: (id: string) => void;
    readonly removeModule: (id: string) => void;
    /** Writes a value at a pointer of a file; `focusId` is focused after the redraw. */
    readonly setValue: (path: string, pointer: string, value: JsonValue, focusId?: string) => void;
    /** Switches a key of a file off. */
    readonly switchOff: (path: string, pointer: string, focusId?: string) => void;
    /** Imports a file as a layer's data. */
    readonly importLayerFile: (layerId: string, file: File) => void;
    /** Imports the icon sprite. */
    readonly importSprite: (file: File) => void;
    /** Runs what a layer's source form asks for. */
    readonly source: (layerId: string, action: SourceAction) => void;
    /** Runs what the basemap wizard asks for. */
    readonly basemap: (action: BasemapAction) => void;
}

/** What the panel shows. */
export interface PanelView {
    /** The full route. */
    readonly route: readonly string[];
    /** The selected tab of the deepest level. */
    readonly tab: TabNode;
    /** The other tabs of that level — the list an overview shows. */
    readonly siblings: readonly TabNode[];
    /** The draft file the tab shows, if it is a file. */
    readonly file?: DraftFile;
    /** The settings descriptor, once fetched; `null` while it loads. */
    readonly descriptor: Descriptor | null;
    /** The window's filter state. */
    readonly filters: FilterState;
    /** What the Data tab of a layer shows, when the route is one. */
    readonly data?: DataTabView;
    /** What the icons tab shows, when the route is it. */
    readonly icons?: IconsTabView;
    /** What the basemap wizard shows, on the `basemaps` tab. */
    readonly basemaps?: BasemapWizardView;
}

/**
 * Fills the panel for a route, replacing what it held.
 *
 * @param panel - The tab panel element.
 * @param view - The route and its tab.
 * @param intents - What the controls ask for.
 * @returns The element to focus first when the panel was reached from a form, if any.
 */
export function renderPanel(
    panel: HTMLElement,
    view: PanelView,
    intents: PanelIntents
): HTMLElement | null {
    const restore = keepTyped(panel);
    const focus = renderTab(panel, view, intents);
    restore();
    return focus;
}

function renderTab(panel: HTMLElement, view: PanelView, intents: PanelIntents): HTMLElement | null {
    const heading = text("h2", "gl-studio-panel__title", labelText(view.tab.label));
    panel.replaceChildren(heading);
    const [top, second] = view.route;
    if (view.tab.id === ADD_TAB) {
        const kind = top === "layers" ? "layer" : "module";
        return renderAddForm(panel, kind, intents, kind === "module" ? view.descriptor : null);
    }
    if (view.tab.id === OVERVIEW_TAB) {
        renderOverview(panel, view);
        return null;
    }
    if (view.tab.path) panel.append(pathLine(view.tab.path));
    if (view.data) {
        const layerId = view.data.layerId;
        return renderDataTab(
            panel,
            view.data,
            (file) => intents.importLayerFile(layerId, file),
            (action) => intents.source(layerId, action)
        );
    }
    if (view.icons) return renderIconsTab(panel, view.icons, intents.importSprite);
    if (top === "plugins" && view.route.length === 2) {
        panel.append(
            removeButton("studio.action.removeModule", () => intents.removeModule(view.tab.id))
        );
    }
    if (top === "layers" && second && view.route[2] === "config") {
        panel.append(removeButton("studio.action.removeLayer", () => intents.removeLayer(second)));
    }
    if (view.basemaps) renderBasemapWizard(panel, view.basemaps, intents.basemap);
    if (view.file && top !== "layers") renderForm(panel, view, view.file, intents);
    return null;
}

function renderForm(
    panel: HTMLElement,
    view: PanelView,
    file: DraftFile,
    intents: PanelIntents
): void {
    if (!view.descriptor) {
        panel.append(text("p", "gl-studio-help", tLabel("studio.panel.loading")));
        return;
    }
    const entry = entryFor(view.descriptor, file.path);
    if (!entry) {
        panel.append(text("p", "gl-studio-help", tLabel("studio.panel.noForm")));
        return;
    }
    if (entry.origin === "plugin") {
        const plugin = `@geoleaf-plugins/${view.tab.id}`;
        panel.append(
            text("p", "gl-studio-help", tLabel("studio.panel.requires").replace("{plugin}", plugin))
        );
    }
    panel.append(
        renderFileForm(
            {
                file,
                entry,
                filters: view.filters,
                readOnly: (param: Param) =>
                    file.path === "profile.json" && STUDIO_KEYS.test(param.key),
            },
            {
                set: (pointer, value, focusId) =>
                    intents.setValue(file.path, pointer, value, focusId),
                off: (pointer, focusId) => intents.switchOff(file.path, pointer, focusId),
            }
        )
    );
}

function renderOverview(panel: HTMLElement, view: PanelView): void {
    const items = view.siblings.filter((t) => t.id !== OVERVIEW_TAB && t.id !== ADD_TAB);
    if (!items.length) {
        panel.append(text("p", "gl-studio-help", tLabel("studio.panel.none")));
        return;
    }
    const list = createEl("ul", "gl-studio-list");
    for (const item of items) list.append(text("li", undefined, labelText(item.label)));
    panel.append(list);
}

function renderAddForm(
    panel: HTMLElement,
    kind: "layer" | "module",
    intents: PanelIntents,
    descriptor: Descriptor | null
): HTMLElement {
    const form = createEl("form", "gl-studio-form", { novalidate: "" });
    const inputId = `gl-studio-new-${kind}`;
    const errorId = `${inputId}-error`;
    const label = text("label", undefined, tLabel(`studio.form.${kind}Id`));
    label.setAttribute("for", inputId);
    const input = createEl("input", "gl-studio-input", {
        id: inputId,
        type: "text",
        autocomplete: "off",
        spellcheck: "false",
        "aria-describedby": `${inputId}-help`,
    });
    const help = text("p", "gl-studio-help", tLabel("studio.form.idHelp"));
    help.id = `${inputId}-help`;
    const known = descriptor ? Object.keys(descriptor.modules) : [];
    if (known.length) {
        // The modules the descriptor knows — every capability and plugin with a configuration —
        // offered as suggestions; any identifier stays accepted.
        const list = createEl("datalist", undefined, { id: `${inputId}-known` });
        for (const id of known) list.append(createEl("option", undefined, { value: id }));
        input.setAttribute("list", list.id);
        form.append(list);
    }
    const error = text("p", "gl-studio-error", "");
    error.id = errorId;
    const submit = text("button", "gl-studio-btn", tLabel("studio.form.add"));
    submit.setAttribute("type", "submit");
    form.append(label, input, help, error, submit);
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
        if (kind === "layer") intents.addLayer(id);
        else intents.addModule(id);
    });
    panel.append(form);
    return input;
}

function pathLine(path: string): HTMLElement {
    const line = text("p", "gl-studio-path", tLabel("studio.panel.file"));
    line.append(" ", text("code", undefined, path));
    return line;
}

function removeButton(key: string, onClick: () => void): HTMLElement {
    return actionButton(key, onClick, "gl-studio-btn gl-studio-btn--danger");
}
