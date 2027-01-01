/*!
 * @geoleaf-plugins/guided-tour — Marks inside the interface
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Where a step points when it shows the inside of a panel. Every selector that reaches into another
 * module is here, and nowhere else: the end-to-end suite looks for each one on the demonstrations,
 * so an interface that changes elsewhere is seen there.
 */

/** Name of a mark → the elements that may carry it, the first one on screen is taken. */
const MARKS: Readonly<Record<string, string>> = {
    "layers.switch": ".gl-layer-manager__item-toggle",
    "layers.group": ".gl-layer-manager__accordion-header",
    "layers.labels": ".gl-layer-manager__label-toggle",
    "layers.style": ".gl-layer-manager__style-select",
    "layers.basemap":
        ".gl-layer-manager__section:has(.gl-layer-manager__basemap-select) .gl-layer-manager__accordion-header",
    "legend.group": ".gl-legend__accordion-header",
    "map.scale": ".gl-scale-main-wrapper",
    "map.coordinates": ".gl-coordinates-display, .gl-scale-coordinates",
    "filter.search": ".gl-filter-panel .gl-pill-search__input",
    "filter.criteria":
        ".gl-filter-panel__control, .gl-filter-panel__tree, .gl-filter-panel__tags-container",
    "filter.proximity": ".gl-filter-panel__proximity",
    "access.search": ".gl-map-access__search",
    "access.entry": ".gl-map-access__entry",
    card: ".gl-poi-popup, .gl-poi-sidepanel__body",
    "card.more": ".gl-poi-popup__link",
    "card.gallery": ".gl-poi-gallery",
    "card.actions": ".gl-poi-popup__actions",
    "routing.mode": ".gl-routing-modes",
    "routing.address": ".gl-routing-add__field",
    "routing.pick": ".gl-routing-add__pick",
    "routing.steps": ".gl-routing-steps",
    "routing.export": ".gl-routing-panel__export",
    "routing.guide": ".gl-routing-panel__guide",
    "tool.options": ".gl-shell__options",
    "elevation.curve": ".gl-ep-plot",
    "elevation.figures": ".gl-ep-figures",
    "table.layer": ".gl-table-panel__select",
    "table.sort": ".gl-table-panel__sort-btn",
    "table.search": ".gl-table-panel__search-input",
    "table.select": ".gl-table-panel__checkbox",
    "table.export": ".gl-table-panel__btn--export-trigger",
    "timeline.play": ".gl-timeline__button + .gl-timeline__button",
    "timeline.track": ".gl-timeline__track",
    "share.link": ".gl-share__copy",
    "share.qr": ".gl-share__qr-btn",
    "print.area": ".gl-print-area",
    "print.format": ".gl-print-format-select",
    "print.file": ".gl-print-btn--pdf",
    "position.switch": ".gl-position-share-panel [role=switch]",
    "offline.ready": ".gl-cache-preflight__head",
    "offline.download": ".gl-cache-actions .gl-btn--primary",
    "offline.sync": ".gl-cache-sync-status__action",
};

/** Function → the id of the panel it opens. Absent: a tool, or an action of its own. */
const PANELS: Readonly<Record<string, string>> = {
    "core.layers": "layers",
    "legend.panel": "legend",
    "filter.panel": "filters",
    "map-access.list": "map-access",
    "routing.panel": "routing",
    "permalink.share": "share",
    "print.panel": "print.panel",
    "position-share.panel": "position-share.panel",
    "offline-ui.cache": "offline-ui.cache",
    "table.panel": "table",
    "elevation-profile.panel": "elevation-profile",
};

/** Whether the user can see it. */
export function isShown(el: Element): boolean {
    return el.getClientRects().length > 0 && getComputedStyle(el).visibility !== "hidden";
}

/** The element a mark names, when it is on screen. */
export function findMark(mark: string): HTMLElement | null {
    const selector = Object.hasOwn(MARKS, mark) ? MARKS[mark] : undefined;
    if (selector === undefined) return null;
    return [...document.querySelectorAll<HTMLElement>(selector)].find(isShown) ?? null;
}

/** The panel a function opens, when it opens one. */
export function panelOf(fn: string): string | undefined {
    return Object.hasOwn(PANELS, fn) ? PANELS[fn] : undefined;
}
