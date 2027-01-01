/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * A row of buttons that never overflows: what does not fit goes to a « More » list beside it.
 * The tabs of the header and the functions of the ribbon are two of them.
 *
 * One stop for the Tab key: the arrows, Home and End move inside the row.
 */
import { getLabel } from "../../../utils/i18n/i18n.js";
import {
    closeChoicePopover,
    initChoiceButton,
    toggleChoicePopover,
} from "../../../utils/controls/choice-popover.js";
import type { PaneCount } from "../panel-panes.js";
import { resolveRovingIndex } from "../roving-tabindex.js";
import { SHELL_ICONS, shellBlock, shellButton, takeOver, type IconSource } from "./shell-dom.js";

/** One button of a strip. */
interface StripItem extends IconSource {
    readonly label: string;
    /** The function, or the tab, it stands for. */
    readonly id: string;
    /**
     * Whether what it opens is open; absent or `undefined`, a plain gesture, without a state. Asked
     * at each refresh: a module loaded at the first press only then says that it has a panel.
     */
    isPressed?(): boolean | undefined;
    run(button: HTMLButtonElement): void;
    /** A number to show on the button, asked at each refresh. */
    count?(): PaneCount | undefined;
    /** Drawn in place of the button, and never put in the list: a field to type in. */
    readonly holder?: HTMLElement;
}

/** An entry: a button, or `null` for a line between two groups. */
export type StripEntry = StripItem | null;

/**
 * How a row that is short of room gives way: a list takes what is over, in width (`"list"`) or beyond
 * a number of buttons, the one of the list included; or everything shows, on as many lines as needed.
 */
export type StripFlow = "list" | "lines" | number;

/** What a strip is. */
interface StripOptions {
    /** Its name, for a screen reader. */
    readonly label: string;
    /** Tabs, of which one is always open; absent, a toolbar. */
    readonly isTabs?: boolean;
    /**
     * Whether the pressed entry stays in the row when room is short: the open tab does, a function
     * does not — the « More » button takes its colour instead.
     */
    readonly doesKeepPressed?: boolean;
}

/** A strip and what drives it. */
export interface Strip {
    readonly el: HTMLElement;
    /** Replaces the entries. */
    setEntries(entries: readonly StripEntry[]): void;
    setFlow(flow: StripFlow): void;
    /** Reads every state again, without rebuilding a button: the focus stays where it is. */
    refresh(): void;
    /** Shares the entries between the row and the list, for the width there is now. */
    fit(): void;
    /** The button of the open tab, or the first one: where a lost focus goes back. */
    home(): HTMLElement | null;
}

interface Drawn {
    readonly entry: StripEntry;
    readonly el: HTMLElement;
}

/** What each button of a row stands for: read at the click, since a button outlives its entry. */
const _items = new WeakMap<Element, StripItem>();

/** The state of an entry, written the way its role says it. A field to type in has none. */
function syncPressed(el: HTMLElement, entry: StripItem): boolean {
    const isPressed = entry.holder ? undefined : entry.isPressed?.();
    if (isPressed === undefined) return false;
    const isTab = el.getAttribute("role") === "tab";
    el.setAttribute(isTab ? "aria-selected" : "aria-pressed", String(isPressed));
    return isPressed;
}

/** One count for several buttons, or nothing when none has any. */
export function addCounts(counts: readonly (PaneCount | undefined)[]): PaneCount | undefined {
    const found = counts.filter((c) => c !== undefined);
    if (found.length === 0) return undefined;
    return {
        count: found.reduce((sum, c) => sum + c.count, 0),
        text: found.map((c) => c.text).join(", "),
    };
}

/** Writes the number of a button: the figure for the eye, the sentence for a screen reader. */
function writeCount(el: HTMLElement, count: PaneCount | undefined): void {
    const drawn = el.querySelector(":scope > .gl-shell__count");
    if (!count) {
        drawn?.remove();
        return;
    }
    const figure = document.createElement("span");
    figure.setAttribute("aria-hidden", "true");
    figure.textContent = String(count.count);
    const words = document.createElement("span");
    words.className = "gl-sr-only";
    words.textContent = count.text;
    const badge = document.createElement("span");
    badge.className = "gl-shell__count";
    badge.append(figure, words);
    if (drawn?.isEqualNode(badge)) return;
    drawn?.remove();
    el.append(badge);
}

/** The state and the number of a button, read again. */
function syncEntry(el: HTMLElement, entry: StripItem): void {
    syncPressed(el, entry);
    if (!entry.holder) writeCount(el, entry.count?.());
}

function drawEntry(entry: StripEntry, look: "text" | "row", isTab = false): HTMLElement {
    if (!entry) return shellBlock("gl-shell__line");
    if (entry.holder && look === "text") return entry.holder;
    const { id, label, path, icon, iconMarkup } = entry;
    const button = shellButton({
        label,
        look,
        ...(!isTab && { fnId: id }),
        ...(path !== undefined && { path }),
        ...(icon !== undefined && { icon }),
        ...(iconMarkup !== undefined && { iconMarkup }),
        onClick: (el) => {
            if (look === "row") closeChoicePopover();
            (_items.get(el) ?? entry).run(el);
        },
    });
    if (isTab) {
        button.setAttribute("role", "tab");
        button.dataset.glTab = id;
    }
    _items.set(button, entry);
    syncEntry(button, entry);
    return button;
}

/** The button already drawn for this entry takes the new one over; a new entry gets its own. */
function redrawEntry(drawn: readonly Drawn[], entry: StripEntry, isTab?: boolean): HTMLElement {
    const next = drawEntry(entry, "text", isTab);
    const kept = drawn.find((d) => entry && d.entry?.id === entry.id)?.el;
    if (!entry || entry.holder || !(kept instanceof HTMLButtonElement)) return next;
    _items.set(kept, entry);
    takeOver(kept, next);
    return kept;
}

/** One Tab stop in the row, moved by the arrows. A field keeps its own stop and its own arrows. */
function rove(row: HTMLElement): { sync(): void } {
    const stops = (): HTMLElement[] =>
        [...row.querySelectorAll<HTMLElement>(":scope > button")].filter((b) => !b.hidden);
    const setStop = (stop: HTMLElement | undefined): void => {
        for (const b of stops()) b.tabIndex = b === stop ? 0 : -1;
    };
    row.addEventListener("keydown", (e) => {
        const all = stops();
        const from = all.findIndex((b) => b === document.activeElement);
        const to = from < 0 ? null : resolveRovingIndex(e.key, from, all.length);
        if (to === null) return;
        e.preventDefault();
        setStop(all[to]);
        all[to]?.focus();
    });
    return {
        sync() {
            const all = stops();
            const active = all.find((b) => b === document.activeElement);
            const pressed = all.find((b) => b.getAttribute("aria-selected") === "true");
            setStop(active ?? pressed ?? all.find((b) => b.tabIndex === 0) ?? all[0]);
        },
    };
}

/**
 * Builds a strip.
 *
 * @param options - Its name, and whether it is a row of tabs.
 * @returns The strip, empty.
 */
export function createStrip(options: StripOptions): Strip {
    const el = shellBlock("gl-shell__strip");
    const row = shellBlock("gl-shell__strip-row");
    row.setAttribute("role", options.isTabs ? "tablist" : "toolbar");
    row.setAttribute("aria-label", options.label);
    const roving = rove(row);
    const moreHolder = shellBlock("gl-shell__anchor");
    let drawn: Drawn[] = [];
    let flow: StripFlow = "list";

    const buildList = (): HTMLElement => {
        const list = shellBlock("gl-shell__list");
        list.setAttribute("aria-label", getLabel("ui.shell.more"));
        for (const { entry, el: button } of drawn) {
            if (entry && button.hidden) list.append(drawEntry(entry, "row"));
        }
        return list;
    };
    const more = shellButton({
        label: getLabel("ui.shell.more"),
        look: "text",
        fnId: "shell.more",
        path: SHELL_ICONS.more,
        onClick: (button) => toggleChoicePopover(button, buildList),
    });
    initChoiceButton(more);
    moreHolder.append(more);
    moreHolder.hidden = true;
    el.append(row, moreHolder);

    const isOver = (): boolean => {
        if (flow === "lines") return false;
        if (flow === "list") return row.scrollWidth > row.clientWidth + 1;
        const shown = drawn.filter(({ el: button }) => !button.hidden).length;
        return shown + (moreHolder.hidden ? 0 : 1) > flow;
    };

    /** Hides from the end what does not fit; one entry stays, the first or the open tab. */
    const hideOverflow = (): void => {
        const isKept = ({ entry, el: button }: Drawn): boolean =>
            options.doesKeepPressed === true && entry !== null && syncPressed(button, entry);
        const first = drawn.some(isKept) ? 0 : 1;
        for (const item of drawn.slice(first).reverse()) {
            if (!isOver()) break;
            if (!item.entry?.holder && !isKept(item)) item.el.hidden = true;
        }
        // A line that now ends the row separates nothing.
        const last = drawn.filter(({ el: button }) => !button.hidden).at(-1);
        if (last?.entry === null) last.el.hidden = true;
    };

    const markMore = (): void => {
        const hasPressed = drawn.some(
            ({ entry, el: button }) => entry && button.hidden && entry.isPressed?.()
        );
        more.classList.toggle("gl-is-active", hasPressed);
        const hidden = drawn.filter(({ el: button }) => button.hidden);
        writeCount(more, addCounts(hidden.map(({ entry }) => entry?.count?.())));
    };

    const fit = (): void => {
        for (const { el: button } of drawn) button.hidden = false;
        moreHolder.hidden = true;
        if (isOver()) {
            moreHolder.hidden = false;
            hideOverflow();
        }
        markMore();
        roving.sync();
    };

    return {
        el,
        fit,
        setFlow(next) {
            flow = next;
            fit();
        },
        setEntries(entries) {
            const focused = document.activeElement;
            const previous = drawn;
            drawn = entries.map((entry) => ({
                entry,
                el: redrawEntry(previous, entry, options.isTabs),
            }));
            row.replaceChildren(...drawn.map((d) => d.el));
            // Taken out and put back, a button keeps its place but not the focus.
            if (focused instanceof HTMLElement && row.contains(focused)) {
                focused.focus({ preventScroll: true });
            }
            fit();
        },
        refresh() {
            for (const { entry, el: button } of drawn) if (entry) syncEntry(button, entry);
            markMore();
            roving.sync();
        },
        home: () =>
            row.querySelector<HTMLElement>('[aria-selected="true"]') ??
            row.querySelector<HTMLElement>("button"),
    };
}
