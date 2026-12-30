/*!
 * @geoleaf-plugins/studio — the studio controller
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Holds the session and the current route, turns what the interface asks for into commands, and
 * redraws. The only module that knows the domain, the services and the interface at once — the
 * three of them do not know each other.
 */

import { announce, Log, tLabel } from "@geoleaf/host-runtime";

import {
    addLayer,
    addModule,
    addStyle,
    type AssetStore,
    checkNewLayerId,
    checkNewModuleId,
    checkNewStyleId,
    type Command,
    dataExtents,
    type Descriptor,
    drawOrder,
    execute,
    type Extent,
    ICONS_DIR,
    type JsonObject,
    layerAssets,
    layerConfigPath,
    layerFieldNames,
    layerIds,
    layerStyles,
    loadDescriptor,
    loadMenuFunctions,
    materialize,
    MENU_FILE,
    type MenuFunction,
    modifiedPaths,
    PROFILE_FILE,
    type ProfileDraft,
    redo,
    removeLayer,
    removeLayerData,
    removeModule,
    removeSprite,
    removeStyle,
    type Session,
    setDefaultStyle,
    setMenu,
    setThemeStyle,
    setValue,
    startMenu,
    startMissesData,
    startOn,
    startSession,
    switchOff,
    themeIds,
    themeStyles,
    undo,
} from "@geoleaf/profile-kit";
import {
    childrenOf,
    EXPORT_TAB,
    normalizeRoute,
    OVERVIEW_TAB,
    routeOf,
    type TabNode,
    VALIDATION_TAB,
} from "../domain/tree.js";
import { createOutputActions, type OutputActions } from "./output-actions.js";
import { BASEMAP_ROUTE, createDataActions, type DataActions } from "./data-actions.js";
import { createPreviewActions, type PreviewActions, previewRoute } from "./preview-actions.js";
import {
    assistRoute,
    createStyleActions,
    type StyleActions,
    styleAssistView,
} from "./style-actions.js";
import { type QmlActions, createQmlActions, layerQmlFiles, qmlRoute } from "./qml-actions.js";
import { clearMenuPreview, isMenuPreviewed, previewMenu } from "../adapters/menu-preview.js";
import { canConvert } from "../adapters/files.js";
import type { Notice } from "../services/import.js";
import type { Autosave } from "../services/persistence.js";
import type { BasemapWizardView } from "../ui/basemap-wizard.js";
import type { DataTabView, IconsTabView, ImportReport } from "../ui/data-tab.js";
import { type FilterState, initialFilters } from "../ui/param-filters.js";
import type { MenuIntents, MenuTabView } from "../ui/menu-tab.js";
import { renderPanel, type PanelIntents, type PanelView } from "../ui/tab-content.js";
import type { ShellParts } from "../ui/shell.js";
import type { StyleAssistView } from "../ui/style-assist.js";
import type { StyleSetView } from "../ui/styles-tab.js";
import type { PreviewBarView } from "../ui/preview-bar.js";
import { focusFinding } from "../ui/output-tab.js";
import { labelWith } from "../ui/dom.js";
import { renderTabBars, tabElementId, type TabLevel } from "../ui/tabs.js";

/** The studio controller. */
export interface Controller {
    /** Replaces the draft (new profile, resumed draft): history and modifications start over. */
    load(draft: ProfileDraft): void;
    /** The draft as it stands. */
    draft(): ProfileDraft;
    undo(): void;
    redo(): void;
    /** Tells whether the draft holds anything undo could take back. */
    hasHistory(): boolean;
}

/** What the controller's functions share. */
interface Context {
    readonly parts: ShellParts;
    readonly autosave: Autosave;
    /** Where the bytes of the data files are kept. */
    readonly bytes: AssetStore;
    session: Session;
    route: string[];
    /** The settings descriptor, once fetched. */
    descriptor: Descriptor | null;
    /** The functions a menu can place, once fetched. */
    functions: readonly MenuFunction[] | null;
    /** The filter bar's state, shared by every form. */
    readonly filters: FilterState;
    /** The last import's outcome, by the route of the tab that asked for it. */
    readonly reports: Map<string, ImportReport>;
    /** Routes whose import is running. */
    readonly busy: Set<string>;
    /** Imports and source declarations. */
    data: DataActions | null;
    /** The style assistants. */
    style: StyleActions | null;
    /** The preview on the host map. */
    preview: PreviewActions | null;
    /** The QGIS style import. */
    qml: QmlActions | null;
    /** Validation and export. */
    output: OutputActions | null;
}

/**
 * Creates the controller of a built window.
 *
 * @param parts - The window.
 * @param autosave - Where each new draft is saved.
 * @param bytes - Where the bytes of the data files are kept.
 * @param initial - The draft to start on.
 * @returns The controller; the window is drawn when this returns.
 */
export function createController(
    parts: ShellParts,
    autosave: Autosave,
    bytes: AssetStore,
    initial: ProfileDraft
): Controller {
    const ctx: Context = {
        parts,
        autosave,
        bytes,
        session: startSession(initial),
        route: [],
        descriptor: null,
        functions: null,
        filters: initialFilters(),
        reports: new Map(),
        busy: new Set(),
        data: null,
        style: null,
        preview: null,
        qml: null,
        output: null,
    };
    // What the data, style and preview actions share: the draft, a way to change it, the bytes of
    // the data files, and where to report.
    const actionDeps = {
        draft: () => ctx.session.draft,
        run: (command: Command) => run(ctx, command),
        bytes,
        report: (route: readonly string[], notices: readonly Notice[], failed: boolean) => {
            report(ctx, route, notices, failed);
            // A refusal runs no command, so nothing else redraws: the outcome would wait for the
            // next change to show under its form.
            if (failed) draw(ctx);
        },
    };
    ctx.data = createDataActions(actionDeps);
    ctx.style = createStyleActions(actionDeps);
    ctx.preview = createPreviewActions(actionDeps);
    ctx.qml = createQmlActions(actionDeps);
    ctx.output = createOutputActions({
        draft: () => ctx.session.draft,
        bytes,
        descriptor: async () => (ctx.descriptor ??= await loadDescriptor()),
        say: (message) => say(message, parts),
        redraw: () => draw(ctx),
        published: () => (ctx.session = { ...ctx.session, origin: ctx.session.draft }),
    });
    draw(ctx);
    return {
        load(draft) {
            ctx.preview?.reset();
            clearMenuPreview();
            ctx.output?.reset();
            ctx.session = startSession(draft);
            ctx.route = [];
            ctx.reports.clear();
            draw(ctx);
        },
        draft: () => ctx.session.draft,
        undo: () => step(ctx, undo(ctx.session), "studio.undo.done", false),
        redo: () => step(ctx, redo(ctx.session), "studio.redo.done", true),
        hasHistory: () => ctx.session.past.length > 0 || ctx.session.draft !== ctx.session.origin,
    };
}

/**
 * Redraws the window. The focus goes to the tab just activated, else to the control named by
 * `focusId`, else back to the control that held it — a redraw replaces every element, and a
 * keyboard user must not be sent back to the top of the window by an edit.
 */
function draw(ctx: Context, focusRoute?: readonly string[], focusId?: string): void {
    const held = focusId ?? document.activeElement?.id;
    const { parts, session } = ctx;
    ctx.route = normalizeRoute(session.draft, ctx.route);
    drawHeader(parts, session);
    const modified = [...modifiedPaths(session)];
    const isModified = (tab: TabNode): boolean =>
        modified.some((p) => p === tab.path || (tab.path.endsWith("/") && p.startsWith(tab.path)));
    const navigate = (next: string[]): void => {
        ctx.route = next;
        // What the status line said belongs to the last action, not to the tab now open.
        parts.statusLine.textContent = "";
        draw(ctx, next);
    };
    renderTabBars(parts.tabs, {
        levels: levelsOf(session.draft, ctx.route),
        panelId: parts.panel.id,
        isModified,
        navigate,
    });
    parts.panel.setAttribute("aria-labelledby", tabElementId(ctx.route));
    const first = renderPanel(parts.panel, panelView(ctx), intentsOf(ctx));
    const again = held ? document.getElementById(held) : null;
    if (focusRoute) document.getElementById(tabElementId(focusRoute))?.focus();
    else if (again && parts.panel.contains(again)) again.focus();
    else first?.focus();
    if (!ctx.descriptor && wantsDescriptor(ctx.route)) fetchDescriptor(ctx);
    if (!ctx.functions && isMenuRoute(ctx.route)) fetchFunctions(ctx);
}

function isMenuRoute(route: readonly string[]): boolean {
    return route[0] === "core" && route[1] === "menu";
}

function fetchFunctions(ctx: Context): void {
    loadMenuFunctions().then(
        (functions) => {
            if (ctx.functions) return;
            ctx.functions = functions;
            draw(ctx);
        },
        (error: unknown) => Log.error("[Studio] menu functions unavailable", error)
    );
}

/** The menu file as it will be written, or `null` when the profile has none. */
function menuOf(draft: ProfileDraft): JsonObject | null {
    const file = draft.files.get(MENU_FILE);
    return file ? materialize(file, () => undefined) : null;
}

/** What the menu tab asks for. */
function menuIntents(ctx: Context): MenuIntents {
    return {
        write: (menu, focusId) => run(ctx, setMenu(menu), focusId),
        compose: () => {
            const menu = startMenu(ctx.functions ?? []);
            run(ctx, setMenu(menu), "gl-studio-menu-preview");
        },
        remove: () => run(ctx, setMenu(null), "gl-studio-menu-compose"),
        preview: () => {
            if (isMenuPreviewed()) clearMenuPreview();
            else if (!previewMenu(menuOf(ctx.session.draft))) {
                say(tLabel("studio.menu.noPreview"), ctx.parts);
            }
            draw(ctx);
        },
    };
}

/** The previews follow every change of the draft. */
function syncPreviews(ctx: Context): void {
    ctx.preview?.sync();
    if (isMenuPreviewed()) previewMenu(menuOf(ctx.session.draft));
}

/** The tabs whose panel is a form, or offers the known modules. */
function wantsDescriptor(route: readonly string[]): boolean {
    return ["profile", "core", "plugins", "layers"].includes(route[0] ?? "");
}

function fetchDescriptor(ctx: Context): void {
    loadDescriptor().then(
        (descriptor) => {
            if (ctx.descriptor) return;
            ctx.descriptor = descriptor;
            draw(ctx);
        },
        (error: unknown) => Log.error("[Studio] settings descriptor unavailable", error)
    );
}

/**
 * Applies a command, saves, says what was done, redraws on the tab the command leads to.
 *
 * @returns Whether the draft changed — a command that changes nothing is not a step.
 */
function run(ctx: Context, command: Command, focusId?: string): boolean {
    const next = execute(ctx.session, command);
    if (next === ctx.session) return false;
    ctx.session = next;
    if (command.target) ctx.route = [...command.target];
    ctx.autosave.schedule(next.draft);
    syncPreviews(ctx);
    say(commandLabel(command), ctx.parts);
    draw(ctx, undefined, focusId);
    return true;
}

/** Undo or redo, once the domain has computed it; a redone command leads back to its tab. */
function step(ctx: Context, result: ReturnType<typeof undo>, key: string, forward: boolean): void {
    if (!result) return;
    ctx.session = result.session;
    if (forward && result.command.target) ctx.route = [...result.command.target];
    ctx.autosave.schedule(ctx.session.draft);
    syncPreviews(ctx);
    say(tLabel(key).replace("{label}", commandLabel(result.command)), ctx.parts);
    draw(ctx);
}

function intentsOf(ctx: Context): PanelIntents {
    return {
        check: (kind, id) => {
            const draft = ctx.session.draft;
            if (kind === "style") return checkNewStyleId(draft, ctx.route[1] ?? "", id);
            return (kind === "layer" ? checkNewLayerId : checkNewModuleId)(draft, id);
        },
        addStyle: (id, label) => {
            const layerId = ctx.route[1];
            if (layerId) run(ctx, addStyle(layerId, id, label));
        },
        preview: (path) => startImport(ctx, previewRoute(path), () => ctx.preview?.toggle(path)),
        styleSet: (layerId) => ({
            setDefault: (id) => run(ctx, setDefaultStyle(layerId, id)),
            remove: (id) => run(ctx, removeStyle(layerId, id)),
            setThemeStyle: (theme, id) => run(ctx, setThemeStyle(layerId, theme, id)),
            importQmlFile: (file) =>
                startImport(ctx, qmlRoute(layerId), () => ctx.qml?.importFile(layerId, file)),
            importQmlCompanion: (path) =>
                startImport(ctx, qmlRoute(layerId), () => ctx.qml?.importCompanion(layerId, path)),
        }),
        addLayer: (id, options) => run(ctx, addLayer(id, options)),
        removeLayer: (id) => run(ctx, removeLayer(id)),
        startOn: (extent) => run(ctx, startOn(extent)),
        removeLayerData: (id) => run(ctx, removeLayerData(id)),
        removeSprite: (path) => run(ctx, removeSprite(path)),
        addModule: (id) => run(ctx, addModule(id)),
        removeModule: (id) => run(ctx, removeModule(id)),
        setValue: (path, pointer, value, focusId) =>
            run(ctx, setValue(path, pointer, value), focusId),
        switchOff: (path, pointer, focusId) => run(ctx, switchOff(path, pointer), focusId),
        importLayerFile: (layerId, file) =>
            startImport(ctx, ["layers", layerId, "data"], () =>
                ctx.data?.importLayerFile(layerId, file)
            ),
        importSprite: (file) => startImport(ctx, ["icons"], () => ctx.data?.importSprite(file)),
        source: (layerId, action) =>
            startImport(ctx, sourceRoute(layerId), () => ctx.data?.source(layerId, action)),
        basemap: (action) => startImport(ctx, BASEMAP_ROUTE, () => ctx.data?.basemap(action)),
        menu: menuIntents(ctx),
        output: {
            validate: () => void ctx.output?.validate(),
            exportZip: () => void ctx.output?.exportZip(),
            publish: () => void ctx.output?.publish(),
            removeOrphans: () => void ctx.output?.removeOrphans(),
            reveal: (finding) => {
                const route = routeOf(ctx.session.draft, finding.path);
                if (!route) return;
                ctx.route = route;
                draw(ctx);
                focusFinding(ctx.parts.panel, finding.pointer);
            },
        },
        styleAssist: (path) => ({
            categorize: (field) => ctx.style?.categorize(path, field),
            graduate: (request) => ctx.style?.graduate(path, request),
            freeze: () => startImport(ctx, assistRoute(path), () => ctx.style?.freeze(path)),
        }),
    };
}

/** Where the outcome of a layer's source form is kept — apart from its import's. */
function sourceRoute(layerId: string): string[] {
    return ["layers", layerId, "data", "source"];
}

function realtimeRoute(layerId: string): string[] {
    return ["layers", layerId, "data", "realtime"];
}

/** Marks a tab busy, runs an import, and clears the mark however it ends. */
function startImport(
    ctx: Context,
    route: readonly string[],
    go: () => Promise<void> | undefined
): void {
    const key = route.join("/");
    if (ctx.busy.has(key)) return;
    ctx.busy.add(key);
    ctx.reports.delete(key);
    draw(ctx);
    void Promise.resolve(go()).finally(() => {
        ctx.busy.delete(key);
        draw(ctx);
    });
}

/** Keeps an import's outcome for its tab, and says it. */
function report(
    ctx: Context,
    route: readonly string[],
    notices: readonly Notice[],
    failed: boolean
): void {
    ctx.reports.set(route.join("/"), { notices, failed });
    const first = notices[0];
    if (first) say(labelWith(first.key, first.params), ctx.parts);
}

function levelsOf(draft: ProfileDraft, route: readonly string[]): TabLevel[] {
    return route.map((selected, depth) => {
        const parent = route.slice(0, depth);
        return { parent, tabs: childrenOf(draft, parent), selected };
    });
}

function panelView(ctx: Context): PanelView {
    const { draft } = ctx.session;
    const route = ctx.route;
    const siblings = childrenOf(draft, route.slice(0, -1));
    const tab = siblings.find((t) => t.id === route[route.length - 1]) ?? siblings[0];
    if (!tab) throw new Error("A normalized route always ends on a tab.");
    const file = draft.files.get(tab.path);
    return {
        route,
        tab,
        siblings,
        descriptor: ctx.descriptor,
        filters: ctx.filters,
        ...(file ? { file } : {}),
        ...(route[0] === "layers"
            ? { themes: themeIds(draft), fieldNames: layerFieldNames(draft, tab.path) }
            : {}),
        ...(route[0] === "layers" && route.length === 2 && tab.id === OVERVIEW_TAB
            ? { layers: drawOrder(draft, layerIds(draft)) }
            : {}),
        ...assistView(ctx, tab.path),
        ...(isMenuRoute(route) ? { menu: menuView(ctx) } : {}),
        ...styleSetView(ctx, route, tab),
        ...dataViews(ctx),
        ...(tab.id === VALIDATION_TAB && ctx.output ? { validation: ctx.output.validation() } : {}),
        ...(tab.id === EXPORT_TAB && ctx.output ? { exportView: ctx.output.exportView() } : {}),
    };
}

function menuView(ctx: Context): MenuTabView {
    const menu = menuOf(ctx.session.draft);
    return { menu, functions: ctx.functions, isPreviewed: isMenuPreviewed() };
}

/** A layer's styles, on its « all styles » tab. */
function styleSetView(
    ctx: Context,
    route: readonly string[],
    tab: TabNode
): { styleSet?: StyleSetView } {
    const { draft } = ctx.session;
    const [top, layerId, part] = route;
    if (top !== "layers" || !layerId || part !== "styles" || tab.id !== OVERVIEW_TAB) return {};
    const themes = themeStyles(draft, layerId);
    const key = qmlRoute(layerId).join("/");
    const qml = {
        companions: layerQmlFiles(draft, layerId),
        report: ctx.reports.get(key) ?? null,
        busy: ctx.busy.has(key),
    };
    return { styleSet: { layerId, ...layerStyles(draft, layerId), themes, qml } };
}

/** What the assistants of a style show, when the tab is a style. */
function assistView(
    ctx: Context,
    path: string
): { styleAssist?: StyleAssistView; preview?: PreviewBarView } {
    const key = assistRoute(path).join("/");
    const outcome = { report: ctx.reports.get(key) ?? null, busy: ctx.busy.has(key) };
    const view = styleAssistView(ctx.session.draft, path, outcome);
    if (!view) return {};
    const shown = previewRoute(path).join("/");
    const preview: PreviewBarView = {
        path,
        active: ctx.preview?.active() === path,
        report: ctx.reports.get(shown) ?? null,
        busy: ctx.busy.has(shown),
    };
    return { styleAssist: view, preview };
}

/** What the Data tab of a layer or the icons tab shows, when the route is one of them. */
function dataViews(ctx: Context): {
    data?: DataTabView;
    icons?: IconsTabView;
    basemaps?: BasemapWizardView;
} {
    const { draft } = ctx.session;
    const [top, layerId, part] = ctx.route;
    const key = ctx.route.join("/");
    const report = ctx.reports.get(key) ?? null;
    const busy = ctx.busy.has(key);
    if (top === "icons") {
        const sprite = [...draft.assets.values()].find((a) => a.path.startsWith(`${ICONS_DIR}/`));
        return { icons: { sprite: sprite ?? null, report, busy } };
    }
    if (top === "core" && layerId === "basemaps" && part === undefined) {
        const wizard = BASEMAP_ROUTE.join("/");
        return {
            basemaps: {
                report: ctx.reports.get(wizard) ?? null,
                busy: ctx.busy.has(wizard),
                service: ctx.data?.basemapService() ?? null,
            },
        };
    }
    if (top !== "layers" || !layerId || part !== "data") return {};
    const file = draft.files.get(layerConfigPath(layerId));
    if (!file) return {};
    return {
        data: {
            layerId,
            config: materialize(file, () => undefined),
            assets: layerAssets(draft, layerId),
            canConvert: canConvert(),
            report,
            busy,
            sourceReport: ctx.reports.get(sourceRoute(layerId).join("/")) ?? null,
            realtimeReport: ctx.reports.get(realtimeRoute(layerId).join("/")) ?? null,
            sourceBusy: ctx.busy.has(sourceRoute(layerId).join("/")),
            rasterService: ctx.data?.rasterService(layerId) ?? null,
            startMisses: missedExtent(draft, layerId),
        },
    };
}

/** The extent of a layer's data, when the profile's map starts on a view showing none of it. */
function missedExtent(draft: ProfileDraft, layerId: string): Extent | null {
    const profile = draft.files.get(PROFILE_FILE);
    const extents = dataExtents(layerAssets(draft, layerId));
    if (!profile || extents.length === 0) return null;
    if (
        !startMissesData(
            materialize(profile, () => undefined),
            extents
        )
    )
        return null;
    return extents.reduce((a, e): Extent => [
        Math.min(a[0], e[0]),
        Math.min(a[1], e[1]),
        Math.max(a[2], e[2]),
        Math.max(a[3], e[3]),
    ]);
}

function drawHeader(parts: ShellParts, session: Session): void {
    parts.profile.textContent = tLabel("studio.profile").replace("{id}", session.draft.id);
    const count = modifiedPaths(session).size;
    parts.status.textContent =
        count === 0
            ? tLabel("studio.status.clean")
            : tLabel("studio.status.modified").replace("{n}", String(count));
    parts.undo.setAttribute("aria-disabled", String(session.past.length === 0));
    parts.redo.setAttribute("aria-disabled", String(session.future.length === 0));
}

function commandLabel(command: Command): string {
    return labelWith(command.labelKey, command.labelParams);
}

function say(message: string, parts: ShellParts): void {
    parts.statusLine.textContent = message;
    announce(message);
}
