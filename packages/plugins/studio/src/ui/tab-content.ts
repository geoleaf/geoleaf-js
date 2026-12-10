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
 * tab and the icons tab import data files. A layer's configuration and its styles show their
 * forms too, a style with its assistants above.
 */

import { createEl, tLabel } from "@geoleaf/host-runtime";

import type { DraftFile } from "../domain/draft.js";
import type { JsonValue } from "../domain/json.js";
import { keyState } from "../domain/materialize.js";
import { LAYERS_DIR, PROFILE_FILE } from "../domain/paths.js";
import type { Extent } from "../domain/start-view.js";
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
import { type AddIntents, renderAddForm } from "./add-form.js";
import {
    renderStyleAssist,
    type StyleAssistIntents,
    type StyleAssistView,
} from "./style-assist.js";
import { type PreviewBarView, renderPreviewBar } from "./preview-bar.js";
import { renderStyleSet, type StyleSetIntents, type StyleSetView } from "./styles-tab.js";
import { actionButton, textEl as text } from "./dom.js";
import { type FilterState } from "./param-filters.js";
import { fieldSuggestions } from "../domain/field-hints.js";
import { renderFileForm } from "./param-form.js";
import { labelText } from "./tabs.js";
import {
    type ExportView,
    type OutputIntents,
    renderExportTab,
    renderValidationTab,
    type ValidationView,
} from "./output-tab.js";

/** Keys of `profile.json` the studio writes itself: the file list and the bundle name. */
const STUDIO_KEYS = /^(?:Files\.|bundleFile$)/;

/** Keys of a layer configuration the Data tab writes: one source family per layer. */
const SOURCE_KEYS = /^(?:data\.|inlineData\.|plugin$)/;

/** Keys of a layer configuration or a style the studio keeps equal to the files it writes. */
const LAYER_KEYS = /^(?:id$|styles\.)/;

/** The intents a panel can express. The shell turns them into commands. */
export interface PanelIntents extends AddIntents {
    readonly removeLayer: (id: string) => void;
    readonly removeModule: (id: string) => void;
    /** Writes a value at a pointer of a file; `focusId` is focused after the redraw. */
    readonly setValue: (path: string, pointer: string, value: JsonValue, focusId?: string) => void;
    /** Switches a key of a file off. */
    readonly switchOff: (path: string, pointer: string, focusId?: string) => void;
    /** Imports a file as a layer's data. */
    readonly importLayerFile: (layerId: string, file: File) => void;
    /** Imports the icon sprite. */
    readonly importSprite: (file: File) => void;
    /** Makes the profile's map start on an extent. */
    readonly startOn: (extent: Extent) => void;
    /** Takes a layer's source and data files away. */
    readonly removeLayerData: (layerId: string) => void;
    /** Takes the icon sprite away. */
    readonly removeSprite: (path: string) => void;
    /** Runs what a layer's source form asks for. */
    readonly source: (layerId: string, action: SourceAction) => void;
    /** Runs what the basemap wizard asks for. */
    readonly basemap: (action: BasemapAction) => void;
    /** Runs what the assistants of a style ask for, the style file named. */
    readonly styleAssist: (path: string) => StyleAssistIntents;
    /** Runs what the styles tab of a layer asks for, the layer named. */
    readonly styleSet: (layerId: string) => StyleSetIntents;
    /** Shows a style on the host map, or takes its preview away. */
    readonly preview: (path: string) => void;
    /** The validation and export tabs. */
    readonly output: OutputIntents;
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
    /** The last validation, on the validation tab. */
    readonly validation?: ValidationView;
    /** What the export can do, on the export tab. */
    readonly exportView?: ExportView;
    /** The themes a new layer can be shown in, by id. */
    readonly themes?: readonly string[];
    /** What the assistants of a style show, on a style tab. */
    readonly styleAssist?: StyleAssistView;
    /** A layer's styles and their use by the themes, on its « all styles » tab. */
    readonly styleSet?: StyleSetView;
    /** The preview control, on a style tab. */
    readonly preview?: PreviewBarView;
    /** The attribute names the inspector kept for the tab's layer, offered to the keys naming one. */
    readonly fieldNames?: readonly string[];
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
    const focus = renderOutput(panel, view, intents.output) ?? renderTab(panel, view, intents);
    restore();
    return focus;
}

function renderTab(panel: HTMLElement, view: PanelView, intents: PanelIntents): HTMLElement | null {
    const heading = text("h2", "gl-studio-panel__title", labelText(view.tab.label));
    panel.replaceChildren(heading);
    const [top, second] = view.route;
    if (view.tab.id === ADD_TAB) {
        const kind = top !== "layers" ? "module" : view.route.length === 4 ? "style" : "layer";
        return renderAddForm(panel, kind, intents, {
            modules: view.descriptor ? Object.keys(view.descriptor.modules) : [],
            themes: view.themes ?? [],
        });
    }
    if (view.styleSet) {
        renderStyleSet(panel, view.styleSet, intents.styleSet(view.styleSet.layerId));
        return null;
    }
    if (view.tab.id === OVERVIEW_TAB) {
        renderOverview(panel, view);
        return null;
    }
    if (view.tab.path) panel.append(pathLine(view.tab.path));
    if (view.data || view.icons) return renderFileTab(panel, view, intents);
    if (top === "plugins" && view.route.length === 2) {
        panel.append(
            removeButton("studio.action.removeModule", () => intents.removeModule(view.tab.id))
        );
    }
    if (top === "layers" && second && view.route[2] === "config") {
        panel.append(removeButton("studio.action.removeLayer", () => intents.removeLayer(second)));
    }
    if (view.basemaps) renderBasemapWizard(panel, view.basemaps, intents.basemap);
    if (view.preview) {
        const path = view.preview.path;
        panel.append(renderPreviewBar(view.preview, () => intents.preview(path)));
    }
    if (view.styleAssist) {
        const assist = view.styleAssist;
        panel.append(renderStyleAssist(assist, intents.styleAssist(assist.path)));
    }
    if (view.file) renderForm(panel, view, view.file, intents);
    return null;
}

/** Fills a layer's Data tab or the icons tab — the tabs that import a file. */
function renderFileTab(
    panel: HTMLElement,
    view: PanelView,
    intents: PanelIntents
): HTMLElement | null {
    if (view.data) {
        const layerId = view.data.layerId;
        return renderDataTab(
            panel,
            view.data,
            (file) => intents.importLayerFile(layerId, file),
            (action) => intents.source(layerId, action),
            intents.startOn,
            () => intents.removeLayerData(layerId)
        );
    }
    if (!view.icons) return null;
    const sprite = view.icons.sprite?.path;
    return renderIconsTab(panel, view.icons, intents.importSprite, () => {
        if (sprite) intents.removeSprite(sprite);
    });
}

/** Fills the validation or the export tab; `null`, the panel untouched, for any other tab. */
function renderOutput(
    panel: HTMLElement,
    view: PanelView,
    intents: OutputIntents
): HTMLElement | null {
    if (!view.validation && !view.exportView) return null;
    panel.replaceChildren(text("h2", "gl-studio-panel__title", labelText(view.tab.label)));
    if (view.validation) return renderValidationTab(panel, view.validation, intents);
    return view.exportView ? renderExportTab(panel, view.exportView, intents) : null;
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
    if (/^layers\/[^/]+\/[^/]+_config\.json$/.test(file.path)) {
        panel.append(text("p", "gl-studio-help", tLabel("studio.panel.layerKeys")));
    }
    for (const bar of file.path.split("/").length === 4 ? styleBars(file) : []) {
        panel.append(text("p", "gl-studio-help", tLabel(`studio.style.barred.${bar}`)));
    }
    panel.append(
        renderFileForm(
            {
                file,
                entry,
                filters: view.filters,
                ...keyRoles(file),
                ...(view.fieldNames?.length
                    ? { suggest: (key: string) => fieldSuggestions(key, view.fieldNames ?? []) }
                    : {}),
            },
            {
                set: (pointer, value, focusId) =>
                    intents.setValue(file.path, pointer, value, focusId),
                off: (pointer, focusId) => intents.switchOff(file.path, pointer, focusId),
            }
        )
    );
}

/**
 * Which keys of a file the form shows read-only or leaves to another tab.
 *
 * In a style, two pairs exclude each other as the schema says: a `label` written as a string (the
 * style's name) bars the label block, whose keys could not be written into it; and `classes` (a
 * graduated style the map computes) bars `styleRules`, and the reverse — whichever is on first
 * holds the other read-only.
 *
 * @param file - The file.
 * @returns The two predicates.
 */
function keyRoles(file: DraftFile): {
    readOnly: (param: Param) => boolean;
    hidden: (param: Param) => boolean;
} {
    const parts = file.path.split("/");
    const inLayer = parts[0] === LAYERS_DIR;
    const config = inLayer && parts.length === 3;
    const style = inLayer && parts.length === 4;
    const barred = style ? styleBars(file) : [];
    return {
        readOnly: (param) =>
            (file.path === PROFILE_FILE && STUDIO_KEYS.test(param.key)) ||
            (inLayer && LAYER_KEYS.test(param.key)) ||
            barred.some((prefix) => param.key === prefix || param.key.startsWith(`${prefix}.`)),
        hidden: (param) => config && SOURCE_KEYS.test(param.key),
    };
}

/** The key prefixes of a style the current content bars. */
function styleBars(file: DraftFile): string[] {
    const bars: string[] = [];
    if (typeof keyState(file, "/label").value === "string") bars.push("label");
    if (keyState(file, "/classes").on) bars.push("styleRules");
    else if (keyState(file, "/styleRules").on) bars.push("classes");
    return bars;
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

function pathLine(path: string): HTMLElement {
    const line = text("p", "gl-studio-path", tLabel("studio.panel.file"));
    line.append(" ", text("code", undefined, path));
    return line;
}

function removeButton(key: string, onClick: () => void): HTMLElement {
    return actionButton(key, onClick, "gl-studio-btn gl-studio-btn--danger");
}
