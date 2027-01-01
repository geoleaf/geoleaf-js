/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * The interface laid around the map: header, ribbon, three panes and status bar, arranged by the
 * menu of the profile.
 *
 * It draws nothing of its own: the functions come from the catalogue, their place from the menu,
 * the contents of the panes from the capabilities and the plugins.
 */
import { getLabel } from "../../../utils/i18n/i18n.js";
import { closeChoicePopover } from "../../../utils/controls/choice-popover.js";
import { dispatchGeoLeafEvent } from "../../events/index.js";
import {
    closeMapTool,
    getOpenMapTool,
    isMapTool,
    leaveMapTool,
    openMapTool,
    setToolHost,
    type MapTool,
} from "../map-tools.js";
import type { CatalogFunction } from "../menu/function-catalog.js";
import type { PlacedFunction, PlacedItem, PlacedTab } from "../menu/resolve-menu.js";
import {
    getPaneCount,
    getPanelPane,
    openPane,
    preparePane,
    settlePane,
    type PaneCount,
} from "../panel-panes.js";
import { dispatchToolbarAction } from "../toolbar-dispatch-seam.js";
import { createAdopter } from "./adopter.js";
import { createBottomBand, type BottomBand } from "./bottom-band.js";
import { createCardPane, type CardPane } from "./card-pane.js";
import { createContentPane, type ContentPane, type PaneContent } from "./content-pane.js";
import {
    hasOwnElement,
    hasPanel,
    isFunction,
    panelOf,
    panelSelector,
    readDrawnMenu,
    shareSettings,
    type SharedSettings,
    type DrawnMenu,
} from "./drawn-menu.js";
import { createFieldHolders } from "./field-holders.js";
import { createHeader, type Header } from "./header.js";
import { watchKeyboard } from "./keyboard-inset.js";
import { hasBarsAtFoot, isSheetLayout, type ShellLayout } from "./layout.js";
import { createMapButtons, syncPositionButton, type ShellMapLike } from "./map-buttons.js";
import { createPaneResizer } from "./pane-resizer.js";
import type { RevealHost } from "./reveal-function.js";
import { buildSettingsList } from "./settings-list.js";
import { SHELL_ICONS, functionName, shellBlock, shellButton } from "./shell-dom.js";
import { createSlidePane, type PaneSide, type SheetSize, type SlidePane } from "./slide-pane.js";
import { createStatusBar, type StatusBar } from "./status-bar.js";
import { addCounts, createStrip, type StripEntry, type StripFlow } from "./strip.js";
import { createSurfaceStack, type Surface } from "./surface-stack.js";
import { createToolZone } from "./tool-zone.js";

/** The kinds of function that open something, and so are open or closed. */
const OPENS: ReadonlySet<string> = new Set(["panel", "tool", "bottom"]);
/** How many buttons the bar at the foot of a phone holds. */
const PHONE_BUTTONS = 5;
/** Below this height, a page zoomed in four times: two lines of functions would leave no map. */
const LOW_FRAME = 400;
/** The least width of a function on a phone, as the stylesheet lays them out. */
const FUNCTION_WIDTH = 76;

/** What the application gives the shell. */
export interface ShellOptions {
    /** The element that holds the map. The shell is laid around it, in its parent. */
    readonly glMain: HTMLElement;
    readonly map: ShellMapLike | null;
    /** The menu of the profile, as written. Absent: the default menu. */
    readonly menu: unknown;
    /** Whether the user may change the theme of the map. */
    readonly hasThemes: boolean;
    readonly hasGeolocation: boolean;
    /** Whether captures can wait on this device. */
    readonly hasQueue: boolean;
    /** `false`: no header, no ribbon, no status bar — the host page opens the panels itself. */
    readonly hasBars?: boolean;
    /** The panel open at start, where the window is wide enough for it to push the map. */
    readonly openPanel?: string;
}

/** The interface. Built, it is on the page; `unmount()` leaves no trace. */
export class ShellView {
    private readonly _adopter = createAdopter();
    private readonly _ribbon = shellBlock("gl-shell__ribbon");
    private readonly _functions = createStrip({ label: getLabel("ui.shell.ribbon") });
    private readonly _toolZone = createToolZone();
    private readonly _bottomFunctions = createStrip({
        label: getLabel("ui.shell.bottom"),
        doesKeepPressed: true,
    });
    private readonly _surfaces = createSurfaceStack(() => this._focusHome());
    private readonly _showButton = shellButton({
        label: getLabel("ui.shell.show"),
        look: "text",
        path: SHELL_ICONS.show,
        onClick: () => this._setBare(false),
    });
    private readonly _header: Header;
    private readonly _slides: Readonly<Record<PaneSide, SlidePane>>;
    private readonly _left: ContentPane;
    private readonly _bottom: ContentPane;
    private readonly _band: BottomBand;
    private readonly _card: CardPane;
    private readonly _status: StatusBar;
    private readonly _mapButtons: HTMLElement;
    private readonly _fields = createFieldHolders(this._adopter);
    private readonly _stopKeyboard: () => void;
    private readonly _em = shellBlock("gl-shell__em");
    private readonly _resize = new ResizeObserver(() => this._fit());
    /** The menu to draw, as written: the profile's, or the one being tried. */
    private _menu: unknown;
    private _drawn: DrawnMenu;
    private _lastPanel: string | undefined;
    private _tabId: string | undefined;
    private _hasTool = false;
    /** Until the application is shown: what opens takes its room at once. */
    private _isStarting = true;

    constructor(
        private readonly _frame: HTMLElement,
        private readonly _options: ShellOptions,
        private _layout: ShellLayout
    ) {
        this._menu = _options.menu;
        this._drawn = readDrawnMenu(this._menu);
        this._header = createHeader({
            hasThemes: _options.hasThemes,
            onTogglePane: (side, button) => this._togglePane(side, button),
            buildSettings: () => this._buildSettings(),
            onHide: () => this._setBare(true),
        });
        this._slides = {
            left: this._createSlide("left"),
            right: this._createSlide("right"),
            bottom: this._createSlide("bottom"),
        };
        this._left = createContentPane(this._slides.left, this._adopter, {
            onClose: () => this._closeSurface("left"),
        });
        this._band = createBottomBand(
            {
                slide: this._slides.bottom,
                map: _options.glMain,
                overMap: this._fields.el,
            },
            this._adopter,
            () => this._closeSurface("band")
        );
        this._bottom = createContentPane(this._band.contentSlide, this._adopter, {
            head: this._bottomFunctions.el,
            onClose: () => this._closeBottom(),
        });
        this._slides.bottom.el.prepend(
            createPaneResizer(_frame, this._slides.bottom.el, this._bottom.body)
        );
        this._card = createCardPane(this._slides.right, this._adopter, {
            opening: () => this._makeRoom("right"),
            change: (target) => {
                const { right } = this._slides;
                if (!right.isOpen()) this._surfaces.closed("right", right.el);
                else if (this._surfaces.last() !== "right") this._surfaces.opened("right", target);
                this._sync();
            },
        });
        this._status = createStatusBar(this._adopter, _options.hasQueue);
        this._mapButtons = createMapButtons(_options.map, _options.hasGeolocation);
        this._place();
        this._stopKeyboard = watchKeyboard(_frame, _options.glMain);
        setToolHost({
            zone: this._toolZone,
            askToLeave: (leave) => {
                this._slides.left.setSize("half");
                this._toolZone.askToLeave(leave);
            },
            onRun: (tool) => this._onToolRun(tool),
            onDeclare: () => this.redraw(),
        });
        this.setLayout(_layout);
        this._resize.observe(_frame);
        this._resize.observe(this._em);
        // On the window, after the document: what a module closes on the same press comes first.
        window.addEventListener("keydown", this._onKeyDown);
        document.addEventListener("geoleaf:app:ready", this._onReady, { once: true });
        document.addEventListener("geoleaf:geolocation:statechange", this._onPosition);
        // At once: the start view is about to be framed in the room that is left.
        if (_options.openPanel !== undefined && _layout === "wide") {
            this.openPanel(_options.openPanel);
        }
    }

    private _createSlide(side: PaneSide): SlidePane {
        return createSlidePane(this._frame, side, {
            label: getLabel(`ui.shell.${side}`),
            onDismiss: () => this._closeSurface(side),
        });
    }

    /** Lays the same parts out for another width. What is open stays, what is typed too. */
    setLayout(layout: ShellLayout): void {
        this._layout = layout;
        this._frame.dataset.glLayout = layout;
        closeChoicePopover();
        // The settings of a phone hold them; the bar has them back.
        this._status.el.children[0]?.after(this._status.scale);
        // The order of the page is the order of the screen: a phone has its status on the map.
        if (isSheetLayout(layout)) this._status.el.before(this._ribbon, this._header.nav);
        else if (hasBarsAtFoot(layout)) this._status.el.after(this._ribbon, this._header.nav);
        else {
            this._header.el.after(this._ribbon);
            this._header.el.lastElementChild?.before(this._header.nav);
        }
        const last = this._surfaces.last();
        if (last && last !== "band") this._makeRoom(last === "tool" ? "left" : last);
        for (const slide of Object.values(this._slides)) slide.setLayout(layout);
        this._placeBand();
        this._draw();
        this._fit();
    }

    /** Sets the height of the open sheet. `false` when there is none. */
    setPaneSize(size: SheetSize): boolean {
        const last = this._surfaces.last();
        const side = last === "tool" ? "left" : last === "band" ? "bottom" : last;
        const all = Object.values(this._slides);
        const open = [...(side ? [this._slides[side]] : []), ...all].find((s) => s.isOpen());
        if (!open || !isSheetLayout(this._layout)) return false;
        open.setSize(size);
        return true;
    }

    /** Puts every part in the page, around the map. */
    private _place(): void {
        this._ribbon.append(this._functions.el);
        this._mapButtons.append(this._em);
        this._showButton.classList.add("gl-shell__show");
        this._showButton.hidden = true;

        const { glMain } = this._options;
        const { left, right, bottom } = this._slides;
        this._frame.classList.add("gl-shell");
        this._frame.classList.toggle("gl-shell--no-bars", this._options.hasBars === false);
        glMain.before(this._header.el, this._ribbon, left.el);
        glMain.after(right.el, bottom.el, this._status.el, this._showButton);
        // Just before the map: the keyboard follows the order of the screen, messages first.
        const canvas = this._options.map?.getContainer?.();
        const mapEl = [...glMain.children].find((child) => canvas && child.contains(canvas));
        glMain.insertBefore(this._fields.el, mapEl ?? null);
        glMain.append(this._mapButtons);
    }

    /** What takes the focus when the button that opened a pane is gone. */
    private _focusHome(): HTMLElement | null {
        return this._options.hasBars === false
            ? this._options.glMain.querySelector("canvas")
            : this._header.tabs.home();
    }

    /** Draws another menu; the profile's own when none is given. What is open stays open. */
    setMenu(menu: unknown): void {
        this._menu = menu ?? this._options.menu;
        this.redraw();
    }

    /** Reads the menu again and draws what has changed place. */
    redraw(): void {
        this._drawn = readDrawnMenu(this._menu);
        this._draw();
    }

    /** Shows the numbers the closed panels put on their buttons. */
    recount(): void {
        this._sync();
    }

    /** Opens a panel, never toggling. `false` when nobody has declared it. */
    openPanel(id: string): boolean {
        const selector = panelSelector(id);
        if (selector === undefined) return false;
        const owner = this._ownerOf(id);
        if (getPanelPane(id)?.isBand) return this._openBand({ id, selector, title: "" });
        const side = owner?.kind === "bottom" ? this._bottom : this._left;
        const previous = side.current();
        if (previous === id) return true;
        const open = (): void => this._showPanel(side, { id, selector, title: "" }, owner);
        // The left pane shows one thing, and so does a phone: the tool gives way, or is kept.
        if (side === this._left || isSheetLayout(this._layout)) leaveMapTool(open);
        else open();
        return true;
    }

    private _showPanel(
        side: ContentPane,
        { id, selector }: PaneContent,
        owner: CatalogFunction | undefined
    ): void {
        const title = owner ? functionName(owner) : getLabel(getPanelPane(id)?.labelKey ?? "");
        // Read now: the tool that has just stopped may have opened a panel.
        const previous = side.current();
        if (previous !== null && previous !== id) this._tellClosed(previous);
        const surface = side === this._left ? "left" : "bottom";
        this._makeRoom(surface);
        preparePane(id);
        side.show({ id, selector, title }, this._isStarting);
        this._surfaces.opened(surface, side.entry());
        dispatchGeoLeafEvent("geoleaf:panel:opened", { tabId: id });
        this._sync();
    }

    private _openBand(content: PaneContent): boolean {
        if (this._band.current() === content.id) return true;
        preparePane(content.id);
        this._band.show(content, this._isStarting);
        // Shown by the profile, it is no surface the user opened: Escape leaves it.
        if (!this._isStarting) this._surfaces.opened("band");
        dispatchGeoLeafEvent("geoleaf:panel:opened", { tabId: content.id });
        this._sync();
        return true;
    }

    /** Closes one panel, or every panel when none is named. A band closes by its name only. */
    closePanel(id?: string): void {
        if (id !== undefined && this._band.current() === id) this._closeSurface("band");
        for (const pane of [this._left, this._bottom]) {
            if (id === undefined || pane.current() === id) this._closeIn(pane);
        }
    }

    /** The panel shown, or `null`. Of two, the bottom one when it was opened last. */
    openPanelId(): string | null {
        const [left, bottom] = [this._left.current(), this._bottom.current()];
        return this._surfaces.last() === "bottom" ? (bottom ?? left) : (left ?? bottom);
    }

    /** Every panel shown: side pane, bottom pane, band. */
    openPanelIds(): string[] {
        return [this._left, this._bottom, this._band]
            .map((pane) => pane.current())
            .filter((id) => id !== null);
    }

    /** What `reveal-function.ts` reads and moves. */
    revealHost(): RevealHost {
        return {
            frame: this._frame,
            menu: () => readDrawnMenu(this._menu).menu,
            isSheet: () => isSheetLayout(this._layout),
            tab: () => this._tab()?.id,
            pickTab: (id) => this._pickTab(id),
            holderOf: (fn) => this._fields.holderOf(fn),
            isBottomOpen: () => this._slides.bottom.isOpen(),
            openBottom: (fn) => this._run(fn, this._bottomFunctions.home() ?? this._frame),
            closeBottom: () => this._closeBottom(),
            isBare: () => this._frame.classList.contains("gl-shell--bare"),
            setBare: (isBare) => this._setBare(isBare),
        };
    }

    /** Takes the interface off the page, and gives back every element it held. */
    unmount(): void {
        closeChoicePopover();
        for (const pane of [this._left, this._bottom, this._band]) {
            const id = pane.current();
            if (id !== null) settlePane(id);
        }
        window.removeEventListener("keydown", this._onKeyDown);
        document.removeEventListener("geoleaf:app:ready", this._onReady);
        document.removeEventListener("geoleaf:geolocation:statechange", this._onPosition);
        setToolHost(null);
        this._resize.disconnect();
        this._stopKeyboard();
        this._header.dispose();
        this._status.dispose();
        this._card.dispose();
        this._adopter.release();
        for (const slide of Object.values(this._slides)) {
            slide.dispose();
            slide.el.remove();
        }
        const bars = [this._header.el, this._header.nav, this._ribbon, this._status.el];
        for (const el of [
            ...bars,
            this._showButton,
            this._mapButtons,
            this._fields.el,
            this._band.el,
        ]) {
            el.remove();
        }
        this._frame.classList.remove("gl-shell", "gl-shell--bare", "gl-shell--no-bars");
        delete this._frame.dataset.glLayout;
    }

    /** Closes what cannot stay beside `side`: a phone shows one content, a tablet one side pane. */
    private _makeRoom(side: PaneSide): void {
        if (this._layout === "wide") return;
        const isSheet = isSheetLayout(this._layout);
        for (const other of ["left", "right", "bottom"] as const) {
            const isRival = isSheet || (side !== "bottom" && other !== "bottom");
            // What comes over a running tool covers it: the tool is there again once it closes.
            const isTool = other === "left" && this._hasTool;
            if (other !== side && isRival && !isTool) this._closeSurface(other);
        }
    }

    private _closeSurface(surface: Surface): void {
        if (surface === "tool" || (surface === "left" && this._hasTool)) closeMapTool();
        else if (surface === "right") this._card.close();
        else if (surface === "band") this._closeBand();
        else this._closeIn(surface === "left" ? this._left : this._bottom);
    }

    private _closeBand(): void {
        const id = this._band.current();
        if (id === null) return;
        this._band.close();
        this._surfaces.closed("band", this._band.el);
        this._tellClosed(id);
        this._sync();
    }

    /** The bottom pane as a whole: its content, and the band when it is there. */
    private _closeBottom(): void {
        this._closeIn(this._bottom);
        if (this._slides.bottom.isOpen()) this._closeBand();
    }

    private readonly _onPosition = (): void => syncPositionButton(this._mapButtons);

    private readonly _onReady = (): void => {
        this._isStarting = false;
    };

    /** Escape closes the last surface opened. A list or a dialog that is open closes first. */
    private readonly _onKeyDown = (e: KeyboardEvent): void => {
        if (e.key !== "Escape" || e.defaultPrevented) return;
        if (document.activeElement?.closest('[aria-modal="true"]')) return;
        const last = this._surfaces.last();
        if (last) this._closeSurface(last);
    };

    /** The tool takes the left pane, in place of its panel; stopped, it leaves it. */
    private _onToolRun(tool: MapTool | null): void {
        this._hasTool = tool !== null;
        if (tool) {
            const panel = this._left.current();
            this._makeRoom("left");
            const fn = this._drawn.usable.find(({ id }) => id === tool.id);
            const title = fn ? this._nameOf(fn) : getLabel(tool.labelKey ?? "");
            this._left.showOwn(title, this._toolZone.el);
            if (panel !== null) {
                this._lastPanel = panel;
                this._tellClosed(panel);
            }
            this._surfaces.opened("tool", this._left.entry());
        } else {
            if (this._left.current() === null) this._left.close();
            this._surfaces.closed("tool", this._slides.left.el);
        }
        this._sync();
    }

    /** The name of a function, as the menu words it. */
    private _nameOf(fn: CatalogFunction): string {
        return functionName(this._placed().find(({ id }) => id === fn.id) ?? fn);
    }

    /** The functions the menu gives a place around the map, in its order. */
    private _placed(): PlacedFunction[] {
        const { tabs, main, bottom } = this._drawn.menu;
        return [...tabs.flatMap((t) => t.items), ...main, ...bottom].filter(isFunction);
    }

    /** What the header shows of the settings, and what is left to their list: all, on a phone. */
    private _settings(): SharedSettings {
        const { settings } = this._drawn.menu;
        return isSheetLayout(this._layout)
            ? { choices: null, rest: settings }
            : shareSettings(settings);
    }

    private _buildSettings(): HTMLElement {
        // Read again: what a setting depends on may have changed since the menu was drawn.
        this._drawn = readDrawnMenu(this._menu);
        const list = buildSettingsList(this._settings().rest, this._run);
        if (isSheetLayout(this._layout)) list.append(this._status.scale);
        return list;
    }

    /** The function whose panel this is, for its name and its side: as the menu names it first. */
    private _ownerOf(id: string): CatalogFunction | undefined {
        return [...this._placed(), ...this._drawn.usable].find((fn) => panelOf(fn) === id);
    }

    private _closeIn(side: ContentPane): void {
        const id = side.current();
        if (id === null) return;
        side.close();
        if (side === this._left) this._lastPanel = id;
        const surface = side === this._left ? "left" : "bottom";
        this._surfaces.closed(surface, this._slides[surface].el);
        this._tellClosed(id);
        this._sync();
    }

    private _tellClosed(id: string): void {
        settlePane(id);
        dispatchGeoLeafEvent("geoleaf:panel:closed", { tabId: id });
    }

    private _isShown(fn: CatalogFunction): boolean {
        const id = panelOf(fn) ?? null;
        return (
            id !== null && [this._left, this._bottom, this._band].some((p) => p.current() === id)
        );
    }

    private _togglePane(side: PaneSide, button: HTMLElement): void {
        if (side === "right") {
            this._card.toggle();
            return;
        }
        if (this._slides[side].isOpen()) {
            if (side === "left") this._closeSurface("left");
            else this._closeBottom();
        } else if (side === "left") {
            const id = this._lastPanel ?? this._firstPanel();
            if (id !== undefined) openPane(id);
        } else {
            const first = this._drawn.menu.bottom.find(isFunction);
            if (first) this._run(first, button);
        }
    }

    /** What the left button opens: the first panel of the tab, else of the menu. */
    private _firstPanel(): string | undefined {
        const inTab = (this._tab()?.items ?? []).filter(isFunction);
        const fn = [...inTab, ...this._placed()].find((f) => f.kind === "panel" && hasPanel(f));
        return fn && panelOf(fn);
    }

    /** One gesture for every function: what is open closes, what is closed opens. */
    private readonly _run = (fn: PlacedFunction, button: HTMLElement): void => {
        if (getOpenMapTool() === fn.id) closeMapTool();
        else if (isMapTool(fn.id)) openMapTool(fn.id);
        else if (this._isShown(fn)) this.closePanel(panelOf(fn));
        else if (fn.action) {
            button.setAttribute("data-gl-toolbar-action", fn.action);
            dispatchToolbarAction(fn.action, button);
        } else if (fn.opens) openPane(fn.opens);
    };

    private readonly _entryOf = (item: PlacedItem): StripEntry => {
        if (!isFunction(item)) return null;
        const holder = this._fields.holderOf(item);
        const isPressed = (): boolean | undefined => {
            if (isMapTool(item.id)) return getOpenMapTool() === item.id;
            // Its module may not be loaded yet: what opens says « closed » from the start.
            return hasPanel(item) || OPENS.has(item.kind) ? this._isShown(item) : undefined;
        };
        return {
            id: item.id,
            label: functionName(item),
            ...(item.icon !== undefined && { icon: item.icon }),
            ...(item.iconMarkup !== undefined && { iconMarkup: item.iconMarkup }),
            isPressed,
            count: () => getPaneCount(panelOf(item) ?? ""),
            ...(holder && { holder }),
            run: (button) => this._run(item, button),
        };
    };

    /** What the functions of a closed tab have to say: open, their own buttons say it. */
    private _tabCount(tab: PlacedTab): PaneCount | undefined {
        if (tab.id === this._tab()?.id) return undefined;
        return addCounts(tab.items.filter(isFunction).map((fn) => getPaneCount(panelOf(fn) ?? "")));
    }

    private _tab(): PlacedTab | undefined {
        const { tabs, defaultTab } = this._drawn.menu;
        const id = this._tabId ?? defaultTab;
        return tabs.find((t) => t.id === id) ?? tabs[0];
    }

    /** Changes what the ribbon offers. What is open stays: a panel, a running tool. */
    private _pickTab(id: string): void {
        if (id === this._tab()?.id) return;
        this._tabId = id;
        this._drawFunctions();
        this._header.tabs.refresh();
        this._header.tabs.fit();
    }

    private _draw(): void {
        const { menu } = this._drawn;
        this._header.setChoices(this._settings().choices);
        this._header.tabs.setEntries(
            menu.tabs.map((tab) => ({
                id: tab.id,
                label: functionName(tab),
                icon: tab.icon ?? "map",
                isPressed: () => tab.id === this._tab()?.id,
                count: () => this._tabCount(tab),
                run: () => this._pickTab(tab.id),
            }))
        );
        this._header.main.setEntries(menu.main.map(this._entryOf));
        const isSheet = isSheetLayout(this._layout);
        this._header.main.setFlow(isSheet ? "lines" : "list");
        this._header.tabs.setFlow(isSheet ? Math.max(2, PHONE_BUTTONS - menu.main.length) : "list");
        this._drawFunctions();
        this._bottomFunctions.setEntries(menu.bottom.map(this._entryOf));
        this._sync();
    }

    private _drawFunctions(): void {
        const { menu } = this._drawn;
        const tab = this._tab();
        // A phone has no bottom pane of its own: its functions join the first tab.
        const isHome = tab !== undefined && tab.id === (menu.defaultTab ?? menu.tabs[0]?.id);
        const extra = isHome && isSheetLayout(this._layout) ? menu.bottom : [];
        const items = [...(tab?.items ?? []), ...extra];
        // With the bars at the foot, the fields are at the top of the map, whichever tab is open.
        const isOnMap = hasBarsAtFoot(this._layout);
        const fields = menu.tabs.flatMap((t) => t.items).filter(hasOwnElement);
        this._fields.showOnMap(isOnMap ? fields : []);
        const inRow = isOnMap ? items.filter((item) => !hasOwnElement(item)) : items;
        this._functions.setEntries(inRow.map(this._entryOf));
    }

    /** On a phone, every function shows; one row and a list where the lines would take the map. */
    private _functionsFlow(): StripFlow {
        if (this._layout !== "narrow") return "list";
        const { clientWidth, clientHeight } = this._frame;
        const isLow = clientHeight > 0 && clientHeight < LOW_FRAME;
        return isLow ? Math.max(2, Math.floor(clientWidth / FUNCTION_WIDTH)) : "lines";
    }

    /** On a phone, the band gives its room to an open sheet. */
    private _placeBand(): void {
        const isSheet = isSheetLayout(this._layout);
        const isBusy = Object.values(this._slides).some((s) => s.isOpen());
        this._band.setPlace({ isSheet, isBrief: isSheet && isBusy });
    }

    private _sync(): void {
        const { menu } = this._drawn;
        this._placeBand();
        const { tabs, main } = this._header;
        for (const strip of [this._functions, tabs, main, this._bottomFunctions]) {
            strip.refresh();
        }
        this._header.sync({
            open: {
                left: this._slides.left.isOpen(),
                right: this._slides.right.isOpen(),
                bottom: this._slides.bottom.isOpen(),
            },
            offered: {
                left: this._firstPanel() !== undefined,
                right: true,
                bottom: menu.bottom.length > 0,
            },
            hasSettings: this._settings().rest.length > 0 || isSheetLayout(this._layout),
        });
    }

    private _fit(): void {
        this._header.fit();
        this._functions.setFlow(this._functionsFlow());
        this._bottomFunctions.fit();
    }

    /** The map alone, or the interface back. */
    private _setBare(isBare: boolean): void {
        closeChoicePopover();
        this._frame.classList.toggle("gl-shell--bare", isBare);
        this._showButton.hidden = !isBare;
        (isBare ? this._showButton : this._header.hideButton).focus();
    }
}
