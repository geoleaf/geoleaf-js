/*!
 * @geoleaf-plugins/offline-ui
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * @fileoverview The offline panel: its two tabs — what is prepared on the device, what waits to be
 * sent — and the body `ExportLogic` fills. The interface shows it, names it and closes it.
 */

import {
    Log,
    hidePane,
    isPaneShown,
    parkElements,
    registerPane,
    resolveRovingIndex,
    showPane,
    tLabel as t,
} from "@geoleaf/host-runtime";
import { createElement } from "../../utils/dom-helpers.js";

/** How the offline panel opens — see {@link CachePane.openModal}. */
export interface OpenModalOptions {
    /**
     * `"simple"`: the field panel — zone, download, progress and stop, the state in one line,
     * the storage warning. `"full"` (default): the whole panel, with its two tabs.
     */
    mode?: "simple" | "full";
}

interface ExportLogicLike {
    initializeCacheContent(mode?: "simple" | "full"): void;
    initializeExportContent(): void;
    /** Releases the control mounted in the body. Optional: test doubles omit it. */
    releaseCacheContent?(): void;
}

/** The panel, by the id of the menu function that opens it. */
const PANE = "offline-ui.cache";

/** The tabs, in order, with their labels' keys. */
const TABS = [
    ["import", "storage.modal.tab.import"],
    ["export", "storage.modal.tab.export"],
] as const;

let _exportLogic: ExportLogicLike | null = null;
/** Kept from one opening to the next: a download goes on while the panel is closed. */
let _element: HTMLElement | null = null;
/** The mode of the next opening; the menu asks for none, and gets the whole panel. */
let _mode: "simple" | "full" = "full";

const _tabs = (): HTMLElement[] => [
    ...(_element?.querySelectorAll<HTMLElement>(".gl-cache-panel__tab") ?? []),
];

/**
 * Marks the tab named `tabName` as the active one: its class, `aria-selected`, and the only one
 * in the Tab order (roving tabindex); the body is the panel it labels.
 */
function _markActiveTab(tabName: string): void {
    for (const el of _tabs()) {
        const isActive = el.dataset.tab === tabName;
        el.classList.toggle("gl-cache-panel__tab--active", isActive);
        el.setAttribute("aria-selected", String(isActive));
        el.tabIndex = isActive ? 0 : -1;
    }
    _element
        ?.querySelector("#gl-cache-panel-body")
        ?.setAttribute("aria-labelledby", `gl-cache-panel-tab-${tabName}`);
}

/** Arrow keys, Home and End move between the tabs and activate the one reached. */
function _onTabKey(e: KeyboardEvent): void {
    const tabs = _tabs();
    const current = tabs.findIndex((tab) => tab === e.target);
    if (current < 0) return;
    const next = resolveRovingIndex(e.key, current, tabs.length);
    const target = next === null ? undefined : tabs[next];
    if (!target?.dataset.tab) return;
    e.preventDefault();
    target.focus();
    CachePane.switchTab(target.dataset.tab);
}

function _create(): HTMLElement {
    const root = createElement("div", "gl-cache-panel");
    root.id = "gl-cache-panel";
    const tabs = createElement("div", "gl-cache-panel__tabs", root);
    tabs.setAttribute("role", "tablist");
    tabs.addEventListener("keydown", _onTabKey);
    for (const [name, labelKey] of TABS) {
        const tab = createElement("button", "gl-cache-panel__tab", tabs);
        tab.id = `gl-cache-panel-tab-${name}`;
        tab.type = "button";
        tab.textContent = t(labelKey);
        tab.dataset.tab = name;
        tab.setAttribute("role", "tab");
        // No `aria-controls`: from the tab that controls them, NVDA reads the value of each list
        // of the panel as it is built — « Défaut, 1 sur 1 », ten times. The panel names its tab.
        tab.addEventListener("click", () => CachePane.switchTab(name));
    }
    const body = createElement("div", "gl-cache-panel__body", root);
    body.id = "gl-cache-panel-body";
    body.setAttribute("role", "tabpanel");
    return root;
}

/** Builds the panel for the mode asked for; each opening starts on the first tab. */
function _open(): void {
    const mode = _mode;
    _mode = "full";
    if (!_element) {
        _element = _create();
        parkElements(_element);
    }
    _element.setAttribute("data-mode", mode);
    // The tabs are the whole panel's: the field one has neither.
    const tabs = _element.querySelector<HTMLElement>(".gl-cache-panel__tabs");
    if (tabs) tabs.hidden = mode === "simple";
    _markActiveTab("import");
    _exportLogic?.initializeCacheContent(mode);
}

/** The offline panel. */
const CachePane = {
    _setExportLogic(ref: ExportLogicLike) {
        _exportLogic = ref;
    },

    /** Declares the panel to the interface. */
    register(): void {
        registerPane({
            id: PANE,
            labelKey: "storage.toolbar.button",
            selector: ".gl-cache-panel",
            onOpen: _open,
        });
    },

    /**
     * Opens the offline panel.
     *
     * @param options - `{ mode: "simple" }` for the field panel; anything else opens the whole
     *   one. An unknown mode is warned about and opens the whole panel.
     */
    openModal(options?: OpenModalOptions): void {
        const requested = options?.mode;
        if (requested !== undefined && requested !== "simple" && requested !== "full") {
            Log.warn(`[CacheButton] openModal: unknown mode "${String(requested)}" — full panel.`);
        }
        _mode = requested === "simple" ? "simple" : "full";
        // Already shown: the interface has nothing to open, the mode may still change.
        if (isPaneShown(PANE)) _open();
        else if (!showPane(PANE)) Log.warn("[CacheButton] No interface to show the offline panel.");
    },

    /** Closes the panel. */
    closeModal(): void {
        hidePane(PANE);
    },

    /** Closes the panel, releases what its body listens to, and removes it from the page. */
    destroy(): void {
        hidePane(PANE);
        // While the body is still in the document: its listeners are on `document`, and removing
        // the node does not remove them.
        if (_element && !_element.isConnected) parkElements(_element);
        _exportLogic?.releaseCacheContent?.();
        _element?.remove();
        _element = null;
    },

    /**
     * Shows a tab of the whole panel.
     *
     * @param tabName - `"import"` (what is prepared) or `"export"` (what waits to be sent).
     */
    switchTab(tabName: string): void {
        _markActiveTab(tabName);
        // The tabs exist in full mode only.
        if (tabName === "import") _exportLogic?.initializeCacheContent("full");
        else if (tabName === "export") _exportLogic?.initializeExportContent();
    },
};

export { CachePane };
