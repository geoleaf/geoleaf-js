/*!
 * @geoleaf-plugins/elevation-profile — The button of a card
 *
 * Answers the action a profile declares on a feature's card: it shows the elevation profile of the
 * line the card is about.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import { getUINotifications, Log, tLabel, type LineTarget } from "@geoleaf/host-runtime";
import { loadPanel, type PanelModule } from "./on-demand.js";
import { OPEN_ACTION } from "./open-action.js";

/** The slice of the action event read here. */
export interface OpenRequest extends LineTarget {
    readonly actionId?: string;
    /** The button pressed. */
    readonly button?: HTMLElement;
    readonly setBusy?: (busy: boolean) => void;
    /** Closes the surface the button is in. */
    readonly close?: () => void;
}

let panel: PanelModule | null = null;
/** Counts the presses and the teardowns: only the last press may open anything. */
let turn = 0;

/** The interface shows the panel, asked from the menu or by a card. */
export async function showPanel(): Promise<void> {
    const mine = turn;
    panel ??= await loadPanel();
    if (mine === turn) panel?.showHint();
}

/** The interface no longer shows it. */
export function leavePanel(): void {
    panel?.onPanelClosed();
}

/** Opens the panel for a press, fetching it the first time. */
async function open(request: OpenRequest): Promise<void> {
    const mine = ++turn;
    if (!panel) {
        const { button } = request;
        const hadFocus = button !== undefined && document.activeElement === button;
        request.setBusy?.(true);
        const loaded = await loadPanel();
        request.setBusy?.(false);
        // A busy button is disabled, and a browser takes the focus off it: given back, or the panel
        // would not know where to return it.
        if (hadFocus && document.activeElement === document.body) button.focus();
        panel ??= loaded;
        // Pressed elsewhere, or taken down, while it was being fetched.
        if (mine !== turn) return;
    }
    if (panel) {
        panel.openProfilePanel(request);
        return;
    }
    const text = tLabel("elevation-profile.action.unavailable");
    const notifications = getUINotifications();
    if (notifications) notifications.warning(text);
    else Log.warn(`[elevation-profile] ${text}`);
}

/**
 * Subscribes to the button of the cards.
 *
 * @returns A function that unsubscribes.
 */
export function wireOpenButton(): () => void {
    const listener = (e: Event): void => {
        const detail = (e as CustomEvent<OpenRequest | undefined>).detail;
        if (detail?.actionId === OPEN_ACTION) void open(detail);
    };
    // ⚠️ A raw `document` listener, not `GeoLeaf.Events.on`: the detail carries a live node and two
    // closures, which the sanitising bus would deliver empty, without any error.
    document.addEventListener("geoleaf:popup:action", listener);
    return () => document.removeEventListener("geoleaf:popup:action", listener);
}

/** Takes the panel down with the application. A panel still being fetched will not open. */
export function destroyPanel(): void {
    turn++;
    panel?.destroyProfilePanel();
}
