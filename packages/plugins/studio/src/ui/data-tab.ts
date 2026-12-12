/*!
 * @geoleaf-plugins/studio — the Data tab of a layer, and the icons tab
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Where a layer's data comes from: the source it declares now, the plugin it needs, a file to
 * import, and what the last import said. The icons tab is the same import with one target — the
 * sprite. Every name shown — a file name, a link, a field — is text, never markup.
 */

import "../css/geoleaf-studio-data.css";

import { createEl } from "@geoleaf/host-runtime";

import type { DataAsset } from "../domain/assets.js";
import type { JsonObject } from "../domain/json.js";
import type { Extent } from "../domain/start-view.js";
import { pluginsRequiredBy, sourceKindOf } from "../domain/source.js";
import { maskUrl } from "../domain/url-policy.js";
import type { Notice } from "../services/import.js";

import { actionButton, labelWith, textEl as text } from "./dom.js";
import { renderInspector } from "./inspector.js";
import type { ReadService } from "./service-picks.js";
import { renderSourceForm, type SourceAction } from "./source-form.js";

/** The outcome of the last import, shown where it was asked for. */
export interface ImportReport {
    readonly notices: readonly Notice[];
    readonly failed: boolean;
}

/** What the Data tab shows. */
export interface DataTabView {
    readonly layerId: string;
    /** The layer configuration as it will be written. */
    readonly config: JsonObject;
    /** The layer's data files. */
    readonly assets: readonly DataAsset[];
    /** Whether `file-import` can convert here. */
    readonly canConvert: boolean;
    /** The last import's outcome in this tab, if any. */
    readonly report: ImportReport | null;
    /** Whether an import is running. */
    readonly busy: boolean;
    /** The last outcome of the source form — a test, a declaration, a refusal. */
    readonly sourceReport: ImportReport | null;
    /** The outcome of the realtime form. */
    readonly realtimeReport?: ImportReport | null;
    /** Whether a connection test is running. */
    readonly sourceBusy: boolean;
    /** The service read last for the layer's raster source, offered to pick from. */
    readonly rasterService?: ReadService | null;
    /**
     * The extent of this layer's data, when the profile's map starts on a view that shows none of
     * it — the tab then offers to start the map there.
     */
    readonly startMisses?: Extent | null;
}

/** Formats read as they are. */
const NATIVE_ACCEPT = [".geojson", ".json", ".fgb"];
/** Formats `file-import` converts. */
const CONVERTED_ACCEPT = [".gpx", ".kml", ".kmz", ".csv", ".tsv", ".topojson"];

/**
 * Fills the Data tab of a layer.
 *
 * @param panel - The panel, already holding its heading.
 * @param view - What to show.
 * @param onFile - Imports a file the user picked or dropped.
 * @param onSource - Runs what the source form asks for.
 * @param onStartOn - Makes the profile's map start on the extent of this layer's data.
 * @param onRemove - Takes the layer's source and data files away.
 * @returns The file input — the control to focus first.
 */
export function renderDataTab(
    panel: HTMLElement,
    view: DataTabView,
    onFile: (file: File) => void,
    onSource: (action: SourceAction) => void,
    onStartOn: (extent: Extent) => void = () => undefined,
    onRemove: () => void = () => undefined
): HTMLElement {
    panel.append(currentSource(view));
    if (sourceKindOf(view.config) || view.assets.length > 0) {
        panel.append(actionButton("studio.data.remove", onRemove));
    }
    const missed = view.startMisses;
    if (missed) {
        const box = createEl("div", "gl-studio-start");
        box.append(
            text("p", "gl-studio-help", labelWith("studio.data.startMisses")),
            actionButton("studio.data.startOn", () => onStartOn(missed))
        );
        panel.append(box);
    }
    for (const plugin of pluginsRequiredBy(view.config)) {
        panel.append(text("p", "gl-studio-badge", labelWith("studio.data.requires", { plugin })));
    }
    const accept = view.canConvert ? [...NATIVE_ACCEPT, ...CONVERTED_ACCEPT] : NATIVE_ACCEPT;
    const help = view.canConvert ? "studio.data.formats" : "studio.data.formatsNative";
    const input = importForm(panel, {
        id: `gl-studio-data-${view.layerId}`,
        labelKey: "studio.data.import",
        helpKey: help,
        accept,
        report: view.report,
        busy: view.busy,
        onFile,
    });
    // What was imported is read right under where it was dropped, before the remote forms.
    for (const asset of view.assets) {
        if (asset.summary) panel.append(renderInspector(asset.summary));
    }
    renderSourceForm(
        panel,
        {
            layerId: view.layerId,
            config: view.config,
            report: view.sourceReport,
            realtimeReport: view.realtimeReport ?? null,
            busy: view.sourceBusy,
            rasterService: view.rasterService ?? null,
        },
        onSource
    );
    return input;
}

/** What the icons tab shows. */
export interface IconsTabView {
    readonly sprite: DataAsset | null;
    readonly report: ImportReport | null;
    readonly busy: boolean;
}

/**
 * Fills the icons tab: the sprite in place, and a file to replace it.
 *
 * @param panel - The panel, already holding its heading.
 * @param view - What to show.
 * @param onFile - Imports the sprite the user picked or dropped.
 * @param onRemove - Takes the sprite away.
 * @returns The file input.
 */
export function renderIconsTab(
    panel: HTMLElement,
    view: IconsTabView,
    onFile: (file: File) => void,
    onRemove: () => void = () => undefined
): HTMLElement {
    const line = view.sprite
        ? labelWith("studio.icons.current", { path: view.sprite.path })
        : labelWith("studio.icons.none");
    panel.append(text("p", "gl-studio-help", line));
    if (view.sprite) {
        panel.append(
            text("p", "gl-studio-help", labelWith("studio.icons.declare")),
            actionButton("studio.icons.remove", onRemove)
        );
    }
    return importForm(panel, {
        id: "gl-studio-icons",
        labelKey: "studio.icons.import",
        helpKey: "studio.icons.formats",
        accept: [".svg"],
        report: view.report,
        busy: view.busy,
        onFile,
    });
}

function currentSource(view: DataTabView): HTMLElement {
    const kind = sourceKindOf(view.config);
    const box = createEl("div", "gl-studio-source");
    box.append(text("h3", "gl-studio-subtitle", labelWith("studio.data.current")));
    const where = kind ? sourceTarget(view.config, kind) : "";
    const line = kind ? labelWith(`studio.source.kind.${kind}`) : labelWith("studio.data.noSource");
    const p = text("p", "gl-studio-help", line);
    // A key in the address is masked here too: the screen is shared, screenshots are taken.
    if (where) p.append(" ", text("code", undefined, maskUrl(where)));
    box.append(p);
    return box;
}

/** The file or address a source reads, for display. */
function sourceTarget(config: JsonObject, kind: string): string {
    const data = (config.data ?? {}) as JsonObject;
    const pick = (value: unknown): string => (typeof value === "string" ? value : "");
    const nested = (value: unknown, key: string): string =>
        value && typeof value === "object" ? pick((value as JsonObject)[key]) : "";
    switch (kind) {
        case "file":
        case "httpsFile":
            return pick(data.file);
        case "dataUrl":
            return pick(data.dataUrl);
        case "flatgeobuf": {
            // A file of the profile is named by its path from the profile's root: shown by its
            // name, as the other files are; an address stays whole.
            const url = pick(data.url);
            return /^[a-z][a-z0-9+.-]*:/i.test(url) ? url : (url.split("/").pop() ?? url);
        }
        case "ogcApi":
            return nested(data.ogcApi, "url");
        case "vectorTiles":
            return nested(data.vectorTiles, "tilesUrl");
        case "raster": {
            // The address each kind reads: a template, a service, a capabilities document, an image.
            const raster = data.raster as JsonObject;
            const tiles = Array.isArray(raster.tiles) ? pick(raster.tiles[0]) : "";
            return pick(raster.url) || pick(raster.getCapabilitiesUrl) || tiles;
        }
        default:
            return "";
    }
}

/** What a file picker shows and does. */
interface ImportFormOptions {
    readonly id: string;
    readonly labelKey: string;
    readonly helpKey: string;
    readonly accept: readonly string[];
    readonly report: ImportReport | null;
    readonly busy: boolean;
    readonly onFile: (file: File) => void;
}

/**
 * A file picker that also takes a dropped file, with its help and the last outcome. An error is
 * tied to the input (`aria-describedby`, `aria-invalid`); the outcome is also announced by the
 * controller, so it is heard where it is not seen.
 *
 * @param panel - The panel to append to.
 * @param options - What the picker accepts, says and does.
 * @returns The file input.
 */
export function importForm(panel: HTMLElement, options: ImportFormOptions): HTMLInputElement {
    const zone = createEl("div", "gl-studio-drop");
    const label = text("label", "gl-studio-drop__label", labelWith(options.labelKey));
    label.setAttribute("for", options.id);
    const input = createEl("input", "gl-studio-file", {
        id: options.id,
        type: "file",
        accept: options.accept.join(","),
    });
    const help = text("p", "gl-studio-help", labelWith(options.helpKey));
    help.id = `${options.id}-help`;
    const outcome = createEl("ul", "gl-studio-notices", { id: `${options.id}-outcome` });
    for (const notice of options.report?.notices ?? []) {
        outcome.append(text("li", undefined, labelWith(notice.key, notice.params)));
    }
    if (options.report?.failed) outcome.classList.add("gl-studio-notices--error");
    const described = options.report ? `${outcome.id} ${help.id}` : help.id;
    input.setAttribute("aria-describedby", described);
    input.setAttribute("aria-invalid", String(options.report?.failed === true));
    if (options.busy) {
        input.disabled = true;
        zone.setAttribute("aria-busy", "true");
        help.textContent = labelWith("studio.import.busy");
    }
    input.addEventListener("change", () => {
        const file = input.files?.[0];
        if (file) options.onFile(file);
    });
    zone.addEventListener("dragover", (event) => {
        event.preventDefault();
        zone.classList.add("gl-studio-drop--over");
    });
    zone.addEventListener("dragleave", () => zone.classList.remove("gl-studio-drop--over"));
    zone.addEventListener("drop", (event) => {
        event.preventDefault();
        zone.classList.remove("gl-studio-drop--over");
        const file = event.dataTransfer?.files?.[0];
        if (file && !options.busy) options.onFile(file);
    });
    zone.append(label, input, help);
    panel.append(zone, outcome);
    return input;
}
