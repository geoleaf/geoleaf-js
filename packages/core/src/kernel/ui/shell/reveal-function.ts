/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Which functions the interface draws, and how to bring one of them on screen.
 *
 * A function can be one press away: behind another tab, in the « More » list, among the settings,
 * in a pane that is closed. What explains or points at a button has to open that place first, and
 * to put everything back after.
 */
import { holdChoicePopover } from "../../../utils/controls/choice-popover.js";
import type { PlacedFunction, PlacedItem, ResolvedMenu } from "../menu/resolve-menu.js";
import { hasOwnElement, isFunction } from "./drawn-menu.js";
import { functionName } from "./shell-dom.js";

/**
 * A function the interface draws.
 *
 * @since 4.3.0
 */
export interface DrawnFunction {
    /** Its identifier, as a menu file writes it; `shell.*` for a button of the interface itself. */
    readonly id: string;
    /** Its name, in the language of the interface. */
    readonly label: string;
    /** What it does: see the kinds of `MENU_FUNCTIONS.md`; `"shell"` for the interface's own. */
    readonly kind: string;
    /** Where it is: beside the tabs, in a tab, in the bottom pane, among the settings. */
    readonly place: "shell" | "main" | "tab" | "bottom" | "settings";
    /** The tab it is in. */
    readonly tab?: string;
}

/**
 * A function brought on screen.
 *
 * @since 4.3.0
 */
export interface RevealedFunction {
    /** Its button or its field. A menu drawn again may replace it: ask again rather than keep it. */
    readonly element: HTMLElement;
    /** Puts back what was opened to show it: tab, list, pane. Safe to call twice. */
    release(): void;
}

/** What is read and moved of the interface. */
export interface RevealHost {
    readonly frame: HTMLElement;
    menu(): ResolvedMenu;
    isSheet(): boolean;
    tab(): string | undefined;
    pickTab(id: string): void;
    /** The holder of a function drawn as a field. */
    holderOf(fn: PlacedFunction): HTMLElement | undefined;
    isBottomOpen(): boolean;
    /** Opens the content of a function of the bottom pane. */
    openBottom(fn: PlacedFunction): void;
    closeBottom(): void;
    isBare(): boolean;
    setBare(isBare: boolean): void;
}

/** How long a pane may take to open: its plugin is fetched at the first press. */
const PANE_TIMEOUT = 8000;
const POLL = 50;

/** Whether the user can see it. `checkVisibility` is not in every browser the map runs in. */
function isVisible(el: HTMLElement): boolean {
    return el.getClientRects().length > 0 && getComputedStyle(el).visibility !== "hidden";
}

function holds(items: readonly PlacedItem[], id: string): boolean {
    return items.some((item) => isFunction(item) && item.id === id);
}

/** Every drawn copy of a function: a narrow window may hold two, one of them hidden. */
function copies(frame: HTMLElement, id: string): HTMLElement[] {
    return [...frame.querySelectorAll<HTMLElement>("[data-gl-function]")].filter(
        (el) => el.getAttribute("data-gl-function") === id
    );
}

/**
 * Lists what the interface draws, in the order of the screen, without moving anything.
 *
 * @param host - The interface.
 * @returns The functions, the buttons of the interface first.
 */
export function listDrawn(host: RevealHost): DrawnFunction[] {
    const { tabs, main, bottom, settings } = host.menu();
    const of = (
        items: readonly PlacedItem[],
        place: DrawnFunction["place"],
        tab?: string
    ): DrawnFunction[] =>
        items.filter(isFunction).map((fn) => ({
            id: fn.id,
            label: functionName(fn),
            kind: fn.kind,
            place,
            ...(tab !== undefined && { tab }),
        }));
    const own = new Map<string, DrawnFunction>();
    for (const el of host.frame.querySelectorAll<HTMLElement>('[data-gl-function^="shell."]')) {
        const id = el.getAttribute("data-gl-function") ?? "";
        if (own.has(id) || !isVisible(el)) continue;
        const label = el.getAttribute("aria-label") ?? el.textContent ?? "";
        own.set(id, { id, label, kind: "shell", place: "shell" });
    }
    return [
        ...own.values(),
        ...of(main, "main"),
        ...tabs.flatMap((tab) => of(tab.items, "tab", tab.id)),
        ...of(bottom, "bottom"),
        ...of(settings, "settings"),
    ];
}

/** Brings one function on screen: a step at a time, each tried only if the one before was not enough. */
class Reveal {
    private readonly _undo: (() => void)[] = [];

    constructor(
        private readonly _host: RevealHost,
        private readonly _id: string
    ) {}

    /** The button the user can see, or the field drawn in its place. */
    private _shown(): HTMLElement | null {
        const { frame } = this._host;
        const button = copies(frame, this._id).find(isVisible);
        if (button) return button;
        const { tabs, main } = this._host.menu();
        const field = [...tabs.flatMap((t) => t.items), ...main].find(
            (item) => hasOwnElement(item) && item.id === this._id
        );
        const holder = field && isFunction(field) ? this._host.holderOf(field) : undefined;
        return holder && isVisible(holder) ? holder : null;
    }

    private _openList(button: HTMLElement | null | undefined): void {
        if (!button || !isVisible(button)) return;
        const focused = document.activeElement;
        if (button.getAttribute("aria-expanded") !== "true") button.click();
        const release = holdChoicePopover();
        this._undo.push(() => {
            release();
            if (focused instanceof HTMLElement) focused.focus({ preventScroll: true });
        });
    }

    private readonly _leaveBare = (): void => {
        if (!this._host.isBare()) return;
        this._host.setBare(false);
        this._undo.push(() => this._host.setBare(true));
    };

    private readonly _openTab = (): void => {
        const { tabs, bottom, defaultTab } = this._host.menu();
        // A phone puts the functions of the bottom pane in its first tab.
        const home = this._host.isSheet() && holds(bottom, this._id) ? defaultTab : undefined;
        const tab = tabs.find((t) => holds(t.items, this._id))?.id ?? home ?? undefined;
        const before = this._host.tab();
        if (tab === undefined || before === undefined || tab === before) return;
        this._host.pickTab(tab);
        this._undo.push(() => this._host.pickTab(before));
    };

    private readonly _openBottom = async (): Promise<void> => {
        const { bottom } = this._host.menu();
        if (this._host.isSheet() || this._host.isBottomOpen() || !holds(bottom, this._id)) return;
        const fn = bottom.filter(isFunction).find(({ id }) => id === this._id);
        if (!fn) return;
        this._undo.push(() => this._host.closeBottom());
        this._host.openBottom(fn);
        const end = Date.now() + PANE_TIMEOUT;
        while (this._shown() === null && Date.now() < end) {
            await new Promise((resolve) => setTimeout(resolve, POLL));
        }
    };

    private readonly _openSettings = (): void => {
        if (!holds(this._host.menu().settings, this._id)) return;
        this._openList(copies(this._host.frame, "shell.settings").find(isVisible));
    };

    private readonly _openMore = (): void => {
        for (const copy of copies(this._host.frame, this._id)) {
            const strip = copy.closest<HTMLElement>(".gl-shell__strip");
            const more = strip && copies(strip, "shell.more").find(isVisible);
            if (!more) continue;
            this._openList(more);
            return;
        }
    };

    readonly release = (): void => {
        for (const back of this._undo.splice(0).reverse()) back();
    };

    async run(): Promise<RevealedFunction | null> {
        const steps: readonly (() => void | Promise<void>)[] = [
            this._leaveBare,
            this._openTab,
            this._openBottom,
            this._openSettings,
            this._openMore,
        ];
        for (const step of steps) {
            if (this._shown()) break;
            await step();
        }
        const element = this._shown();
        if (!element) {
            this.release();
            return null;
        }
        element.scrollIntoView?.({ block: "nearest", inline: "nearest" });
        return { element, release: this.release };
    }
}

/**
 * Brings a function on screen.
 *
 * @param host - The interface.
 * @param id - The function.
 * @returns Its element and how to put things back, or `null` when it cannot be shown.
 */
export function revealDrawn(host: RevealHost, id: string): Promise<RevealedFunction | null> {
    return new Reveal(host, id).run();
}
