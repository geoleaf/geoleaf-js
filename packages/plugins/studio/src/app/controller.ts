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

import type { Command } from "../domain/commands/command.js";
import { setValue, switchOff } from "../domain/commands/override.js";
import {
    addLayer,
    addModule,
    checkNewLayerId,
    checkNewModuleId,
    removeLayer,
    removeModule,
} from "../domain/commands/structure.js";
import { ICONS_DIR } from "../domain/assets.js";
import { layerAssets } from "../domain/commands/source.js";
import type { ProfileDraft } from "../domain/draft.js";
import { materialize } from "../domain/materialize.js";
import { layerConfigPath } from "../domain/paths.js";
import {
    execute,
    modifiedPaths,
    redo,
    type Session,
    startSession,
    undo,
} from "../domain/session.js";
import { childrenOf, normalizeRoute, type TabNode } from "../domain/tree.js";
import { BASEMAP_ROUTE, createDataActions, type DataActions } from "./data-actions.js";
import { type Descriptor, loadDescriptor } from "../services/descriptor.js";
import { canConvert } from "../adapters/files.js";
import type { Notice } from "../services/import.js";
import type { AssetStore, Autosave } from "../services/persistence.js";
import type { BasemapWizardView } from "../ui/basemap-wizard.js";
import type { DataTabView, IconsTabView, ImportReport } from "../ui/data-tab.js";
import { type FilterState, initialFilters } from "../ui/param-filters.js";
import { renderPanel, type PanelIntents, type PanelView } from "../ui/tab-content.js";
import type { ShellParts } from "../ui/shell.js";
import { labelWith } from "../ui/dom.js";
import { renderTabBars, tabElementId, type TabLevel } from "../ui/tabs.js";

/** The studio controller. */
export interface Controller {
    /** Replaces the draft (new profile, resumed draft): history and modifications start over. */
    load(draft: ProfileDraft): void;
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
    /** The filter bar's state, shared by every form. */
    readonly filters: FilterState;
    /** The last import's outcome, by the route of the tab that asked for it. */
    readonly reports: Map<string, ImportReport>;
    /** Routes whose import is running. */
    readonly busy: Set<string>;
    /** Imports and source declarations. */
    data: DataActions | null;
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
        filters: initialFilters(),
        reports: new Map(),
        busy: new Set(),
        data: null,
    };
    ctx.data = createDataActions({
        draft: () => ctx.session.draft,
        run: (command) => run(ctx, command),
        bytes,
        report: (route, notices, failed) => report(ctx, route, notices, failed),
    });
    draw(ctx);
    return {
        load(draft) {
            ctx.session = startSession(draft);
            ctx.route = [];
            ctx.reports.clear();
            draw(ctx);
        },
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
}

/** The tabs whose panel is a form, or offers the known modules. */
function wantsDescriptor(route: readonly string[]): boolean {
    return route[0] === "profile" || route[0] === "core" || route[0] === "plugins";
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

/** Applies a command, saves, says what was done, redraws on the tab the command leads to. */
function run(ctx: Context, command: Command, focusId?: string): void {
    const next = execute(ctx.session, command);
    if (next === ctx.session) return;
    ctx.session = next;
    if (command.target) ctx.route = [...command.target];
    ctx.autosave.schedule(next.draft);
    say(commandLabel(command), ctx.parts);
    draw(ctx, undefined, focusId);
}

/** Undo or redo, once the domain has computed it; a redone command leads back to its tab. */
function step(ctx: Context, result: ReturnType<typeof undo>, key: string, forward: boolean): void {
    if (!result) return;
    ctx.session = result.session;
    if (forward && result.command.target) ctx.route = [...result.command.target];
    ctx.autosave.schedule(ctx.session.draft);
    say(tLabel(key).replace("{label}", commandLabel(result.command)), ctx.parts);
    draw(ctx);
}

function intentsOf(ctx: Context): PanelIntents {
    return {
        check: (kind, id) =>
            (kind === "layer" ? checkNewLayerId : checkNewModuleId)(ctx.session.draft, id),
        addLayer: (id) => run(ctx, addLayer(id)),
        removeLayer: (id) => run(ctx, removeLayer(id)),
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
    };
}

/** Where the outcome of a layer's source form is kept — apart from its import's. */
function sourceRoute(layerId: string): string[] {
    return ["layers", layerId, "data", "source"];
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
        ...dataViews(ctx),
    };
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
            sourceBusy: ctx.busy.has(sourceRoute(layerId).join("/")),
        },
    };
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
