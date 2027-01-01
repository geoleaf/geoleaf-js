/*!
 * @geoleaf-plugins/guided-tour — What the tour does to the interface
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Opens what a step shows, plays the examples, and takes each of them back. One thing is open at a
 * time; an example lasts as long as its sub-tutorial.
 */
import { Log } from "@geoleaf/host-runtime";
import { host, type RevealedFunction, type TourHost } from "./host-view.js";
import { panelOf } from "./marks.js";

/** How long a panel may take: its plugin is fetched at the first press. */
const OPEN_TIMEOUT = 8000;
const POLL = 50;

/** Answers once `read` gives something, or `null` when it is too long or `isOver`. */
export async function waitFor<T>(
    read: () => T | null | undefined | false,
    isOver: () => boolean = () => false,
    timeout = OPEN_TIMEOUT
): Promise<T | null> {
    const end = performance.now() + timeout;
    for (;;) {
        const found = read();
        if (found) return found;
        if (isOver() || performance.now() > end) return null;
        await new Promise((resolve) => setTimeout(resolve, POLL));
    }
}

/** What a sub-tutorial may do for its example. */
export interface Stage {
    readonly host: TourHost;
    /** Registers how to take an example back. Run in reverse order. */
    onLeave(undo: () => unknown): void;
    /** Whether the user has left the step meanwhile. */
    isOver(): boolean;
    /** Waits for something the example brings. */
    until<T>(read: () => T | null | undefined | false, timeout?: number): Promise<T | null>;
}

/** The interface, driven by the tour. */
export interface StageControl {
    /** The stage handed to the example of a step. */
    stageFor(isOver: () => boolean): Stage;
    /** Shows the button of a function. */
    reveal(fn: string): Promise<HTMLElement | null>;
    /** Opens the content of a function, closing what the tour had opened before. */
    open(fn: string, isOver: () => boolean): Promise<boolean>;
    /** Closes what the tour has opened, unless it is the content of `fn`. */
    closeBut(fn: string | undefined): void;
    /** Puts back the tab or the list opened to show a button. */
    hide(): void;
    /** Takes the examples back. */
    leave(): Promise<void>;
}

function isOpen(fn: string): boolean {
    const { UI } = host();
    const panel = panelOf(fn);
    if (panel !== undefined) return UI?.getOpenPanels().includes(panel) ?? false;
    return UI?.getOpenMapTool() === fn;
}

/** Closes the content of a function, as its button would. */
function close(fn: string): void {
    const { UI } = host();
    const panel = panelOf(fn);
    if (panel !== undefined) UI?.closePanel(panel);
    else if (isOpen(fn)) UI?.closeMapTool(fn);
}

/**
 * Creates the control of the interface for one chapter. `isOver`, wherever it is asked for, says
 * whether the user has left the step meanwhile.
 */
export function createStage(): StageControl {
    let shown: RevealedFunction | null = null;
    let opened: { readonly fn: string; readonly close: () => void } | null = null;
    let undos: (() => unknown)[] = [];

    const hide = (): void => {
        shown?.release();
        shown = null;
    };
    const reveal = async (fn: string): Promise<HTMLElement | null> => {
        hide();
        shown = (await host().UI?.revealFunction(fn)) ?? null;
        return shown?.element ?? null;
    };
    const closeBut = (fn: string | undefined): void => {
        if (opened === null || opened.fn === fn) return;
        opened.close();
        opened = null;
    };

    return {
        stageFor: (isOver) => ({
            host: host(),
            onLeave: (undo) => void undos.push(undo),
            isOver,
            until: (read, timeout) => waitFor(read, isOver, timeout),
        }),
        reveal,
        hide,
        closeBut,
        async open(fn, isOver) {
            closeBut(fn);
            if (isOpen(fn)) return true;
            const button = await reveal(fn);
            if (!button) return false;
            if (isOpen(fn)) {
                // The bottom pane opened to show the button, and the content came with it: putting
                // the button back would close both.
                const held = shown;
                shown = null;
                opened = { fn, close: () => held?.release() };
                return true;
            }
            button.click();
            opened = { fn, close: () => close(fn) };
            const isThere = (await waitFor(() => isOpen(fn), isOver)) !== null;
            hide();
            return isThere;
        },
        async leave() {
            const back = undos.reverse();
            undos = [];
            for (const undo of back) {
                try {
                    await undo();
                } catch (error) {
                    Log.warn("[guided-tour] an example could not be taken back.", error);
                }
            }
        },
    };
}
