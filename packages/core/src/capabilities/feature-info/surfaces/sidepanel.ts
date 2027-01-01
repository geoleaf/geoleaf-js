/*!
 * GeoLeaf Core (feature-info capability) — Side-panel surface (selection)
 * © 2026 Mattieu Pottier — MIT License
 *
 * Standalone right-drawer panel appended to `document.body` — self-contained, no
 * external namespace dependency. Reproduces the pre-extraction core side-panel shell
 * (`gl-poi-sidepanel` + header/close + scrollable `__content`) and fills the
 * content with the ported renderers (`buildSidePanelBody`), so the rendered DOM
 * and its theme-driven CSS are identical to before. This is the surface the
 * `ISidePanelRenderer` contract injects into core (S9).
 * https://geoleaf.dev
 */
import { buildSidePanelBody } from "../render/sidepanel-content.js";
import type { RenderField } from "../render/dom.js";
import { isTitleField } from "../render/dom.js";
import { buildNormalizedModel, resolvePath } from "../resolve.js";
import { hasFields, resolveSurfaceFields, resolveTitleField, toRenderFields } from "../convert.js";
import { handleFocusTrap } from "../../../utils/controls/focus-trap.js";
// Through the BARREL, not `events/event-bus.js`: the deep-import rule forbids
// `capabilities/**` to import deep under `kernel/**`. The symbol is already
// re-exported there — nothing to widen.
import { dispatchGeoLeafEvent } from "../../../kernel/events/index.js";
import type {
    FeatureSurfaceOpenOptions,
    GeoLeafFeatureClickDetail,
    ISidePanelRenderer,
    SidePanelLayout,
} from "../types.js";
import { ownDetail, patchContent, rereadFeature } from "./live-content.js";
import { mapFocusTarget, restoreFocus, setReturnFocus } from "./return-focus.js";

interface GeoLeafHost {
    GeoLeaf?: { I18n?: { t?: (key: string, fallback?: string) => string } };
}

function i18n(key: string, fallback: string): string {
    const g = globalThis as unknown as GeoLeafHost;
    return g.GeoLeaf?.I18n?.t?.(key, fallback) ?? fallback;
}

let _el: HTMLDivElement | null = null;
let _content: HTMLDivElement | null = null;
let _outsideHandler: ((e: Event) => void) | null = null;
let _keyHandler: ((e: Event) => void) | null = null;
let _isOpen = false;
/**
 * POI whose panel is open — carried ONLY so `geoleaf:poi:panel:close` can name it.
 * `closeSidePanel()` receives no argument, and the identity of what closes is
 * deducible from nothing else once the panel is emptied.
 */
let _openPoiId: string | null = null;
/** The entity the open panel shows, for `getOpenFeature()`; `null` without an identifier. */
let _openEntity: { layerId: string; featureId: string | number } | null = null;

/** What the open panel was drawn from, and the drawing as it was made: see {@link refreshSidePanel}. */
let _shown: {
    readonly detail: GeoLeafFeatureClickDetail;
    readonly layout: SidePanelLayout | undefined;
    drawn: Node;
} | null = null;

/** Resolves the side-panel field list from a `layout` override or the layer binding. */
function resolveFieldList(
    detail: GeoLeafFeatureClickDetail,
    layout?: SidePanelLayout
): readonly RenderField[] {
    if (layout) return toRenderFields(layout.fields);
    // ⚠️ The former fallback listed every property, then dropped all of them further
    // down because none carried a widget — which is exactly why the one profile
    // writing `"all"` on this surface rendered an EMPTY panel. Both halves are gone.
    const resolved = resolveSurfaceFields(detail.layerId, "sidepanel");
    return hasFields(resolved) ? resolved : [];
}

/**
 * The field list with the entity's title first, when it holds none.
 *
 * The panel is a region read on its own: without the entity's name it says neither what it
 * shows nor whose site a « Website » link opens (RGAA 9.1, 6.1). A profile commonly keeps the
 * title for the popup and the tooltip and fills the panel with details. The title comes from
 * the layout, else from the layer's declared `titleField`; an entity with no value there, and
 * a list that already holds a title, are left as they are.
 */
function _withTitle(
    fields: readonly RenderField[],
    detail: GeoLeafFeatureClickDetail,
    layout?: SidePanelLayout
): readonly RenderField[] {
    if (fields.some((f) => isTitleField(f))) return fields;
    const path = layout?.titleField ?? resolveTitleField(detail.layerId);
    if (!path) return fields;
    const value = resolvePath(buildNormalizedModel(detail.properties), path);
    if (value === undefined || value === null || String(value).trim() === "") return fields;
    return [{ field: path, type: "text", variant: "title" }, ...fields];
}

/** Id of the panel's title, which names the panel when it has text. */
const TITLE_ID = "gl-poi-sidepanel-title";

/**
 * Names the panel after the entity it shows — its title, when the title has text — and by the
 * generic landmark name otherwise.
 */
function _labelPanel(panel: HTMLElement): void {
    const title = _content?.querySelector<HTMLElement>(".gl-poi-sidepanel__title") ?? null;
    if (title && title.textContent?.trim()) {
        title.id = TITLE_ID;
        panel.setAttribute("aria-labelledby", TITLE_ID);
        panel.removeAttribute("aria-label");
        return;
    }
    panel.removeAttribute("aria-labelledby");
    panel.setAttribute("aria-label", i18n("feature-info.sidepanel.landmark", "Panneau de détails"));
}

/** Creates (idempotent) the drawer shell (header + close + scrollable content), appended to `document.body`. */
function ensureContainer(): HTMLDivElement {
    if (_el && _content) return _el;
    const panel = document.createElement("div");
    panel.className = "gl-poi-sidepanel";
    panel.setAttribute("role", "complementary");
    panel.setAttribute("aria-label", i18n("feature-info.sidepanel.landmark", "Panneau de détails"));
    // Closed drawers stay in the DOM (`closeSidePanel` only drops the `.open` class)
    // and CSS hides them with `transform: translateX(100%)` alone — no `display`,
    // `visibility` or `inert`. Off-screen is not hidden: without these attributes the
    // whole panel, its close button and its links remain in the accessibility tree
    // AND in the tab order while invisible. `inert` is what takes them out of the tab
    // order; `aria-hidden` alone over focusable children is itself a violation
    // (axe `aria-hidden-focus`). Both toggled in `openSidePanel` / `closeSidePanel`.
    panel.setAttribute("aria-hidden", "true");
    panel.toggleAttribute("inert", true);

    const header = document.createElement("div");
    header.className = "gl-poi-sidepanel__header";
    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "gl-poi-sidepanel__close";
    closeBtn.setAttribute("data-action", "close");
    closeBtn.setAttribute("aria-label", i18n("feature-info.sidepanel.close", "Fermer"));
    closeBtn.textContent = "×";
    header.appendChild(closeBtn);

    const content = document.createElement("div");
    content.className = "gl-poi-sidepanel__content";

    panel.appendChild(header);
    panel.appendChild(content);
    document.body.appendChild(panel);
    _el = panel;
    _content = content;
    return _el;
}

function _detachListeners(): void {
    if (_outsideHandler) {
        document.removeEventListener("click", _outsideHandler, true);
        _outsideHandler = null;
    }
    if (_keyHandler) {
        document.removeEventListener("keydown", _keyHandler);
        _keyHandler = null;
    }
}

/**
 * Whether a pane of the interface holds the card. It then stands BESIDE the map: a click elsewhere
 * is work going on, and the keyboard goes on through the page. Read at each event: the pane takes
 * the card in only after its first opening.
 */
function _isInPane(el: HTMLElement): boolean {
    return el.closest(".gl-shell") !== null;
}

function _attachListeners(el: HTMLDivElement): void {
    _detachListeners();
    el.querySelector("[data-action='close']")?.addEventListener("click", closeSidePanel);
    _outsideHandler = (e: Event) => {
        const target = e.target as Node | null;
        if (!target || el.contains(target) || _isInPane(el)) return;
        closeSidePanel();
    };
    document.addEventListener("click", _outsideHandler, true);
    _keyHandler = (e: Event) => {
        const ke = e as KeyboardEvent;
        // In a pane, the interface closes what was opened last: this card, or something else.
        if (_isInPane(el)) return;
        if (ke.key === "Escape") closeSidePanel();
        else handleFocusTrap(el, ke);
    };
    document.addEventListener("keydown", _keyHandler);
}

/** Draws the body of the panel for an entity. */
function _buildBody(
    fields: readonly RenderField[],
    detail: GeoLeafFeatureClickDetail
): HTMLElement {
    return buildSidePanelBody(fields, detail.properties, {
        layerId: detail.layerId,
        featureId: detail.featureId,
        lngLat: detail.lngLat,
        onClose: closeSidePanel,
    });
}

/**
 * Brings the open panel to what its entity now says, when its layer was written again. Nothing
 * opens, nothing is announced and the focus does not move.
 *
 * @param layerId - The layer that was written.
 */
export function refreshSidePanel(layerId: string): void {
    const body = _content?.firstChild;
    if (!_isOpen || !_el || !_shown || !body || !rereadFeature(_shown.detail, layerId)) return;
    const { detail, layout } = _shown;
    const next = _buildBody(_withTitle(resolveFieldList(detail, layout), detail, layout), detail);
    const drawn = next.cloneNode(true);
    patchContent(body, _shown.drawn, next);
    _shown.drawn = drawn;
    _labelPanel(_el);
}

/**
 * Opens the side-panel — standalone DOM, self-contained. Reuses the
 * same shell across successive calls (re-opens on a new feature). `layout`, when
 * provided, fully overrides the auto-resolved layer binding.
 */
export function openSidePanel(
    detail: GeoLeafFeatureClickDetail,
    layout?: SidePanelLayout,
    options?: FeatureSurfaceOpenOptions
): void {
    // Only an opening that names a trigger replaces it: "see more" from a popup opened by
    // the keyboard passes no option and keeps the popup's trigger for the panel.
    if (options?.returnFocusTo) setReturnFocus(options.returnFocusTo);
    const el = ensureContainer();
    const fields = _withTitle(resolveFieldList(detail, layout), detail, layout);

    // ⚠️ This context carried only `layerId` until 14/08/2026, while the popup already
    // passed all three fields. Measured consequence: a `type: "action"` button clicked
    // IN THE PANEL emitted `featureId: null` and no `lngLat` — the widget is in the
    // shared dispatch table, so it renders here too. `render/dom.ts` and the
    // capability's spec sheet nonetheless declared this point settled: it only was on
    // the popup side.
    const own = ownDetail(detail);
    const body = _buildBody(fields, own);
    _shown = { detail: own, layout, drawn: body.cloneNode(true) };
    if (_content) {
        _content.replaceChildren(body);
    }
    _labelPanel(el);
    _attachListeners(el);
    _isOpen = true;
    _openEntity =
        detail.featureId === null || detail.featureId === undefined
            ? null
            : { layerId: detail.layerId, featureId: detail.featureId };
    // Force a synchronous reflow so the browser commits the closed transform
    // (translateX(100%)) before the .open class flips it — otherwise the very
    // first open on a freshly-inserted element can skip the CSS transition.
    void el.offsetHeight;
    el.classList.add("open");
    // Re-expose to assistive tech and to the tab order BEFORE moving focus: an
    // `inert` / `aria-hidden="true"` subtree cannot legally hold the focus, and
    // `.focus()` on an inert node is a no-op.
    el.toggleAttribute("inert", false);
    el.setAttribute("aria-hidden", "false");
    document.body.classList.add("gl-poi-sidepanel-open");
    // Move focus to the close button on open (keyboard/screen-reader users land inside).
    el.querySelector<HTMLElement>("[data-action='close']")?.focus();
    _emitPanelOpened(detail, fields);
}

/**
 * Emits `geoleaf:poi:panel:open`, and nothing else — the opening is already done.
 *
 * 🛑 **This key was TYPED WITHOUT AN EMITTER from the start**: an integrator
 * subscribing to it wrote code that compiles and never fires. The arbitration was to
 * **wire the emitter** rather than remove the key — removing a published interface is
 * a major break, and this adds surface, it does not take any away.
 *
 * ⚠️ **We do NOT emit when `featureId` is absent.** `poiId` is declared `string` in a
 * published interface: widening its shape would be precisely the break being avoided,
 * and forging an identifier (`""`, an index) would be worse than staying silent — the
 * subscriber could not tell two id-less POIs apart. A layer without a stable
 * identifier therefore does not emit.
 *
 * `poiName` resolves through the SAME path as the displayed title — the field marked
 * `title` by the layer binding, resolved against the normalised model. The name the
 * event carries is thus, by construction, the one the user reads.
 */
function _emitPanelOpened(detail: GeoLeafFeatureClickDetail, fields: readonly RenderField[]): void {
    if (detail.featureId === null || detail.featureId === undefined) {
        _openPoiId = null;
        return;
    }
    const poiId = String(detail.featureId);
    const titleField = fields.find((f) => isTitleField(f));
    const rawName = titleField
        ? resolvePath(buildNormalizedModel(detail.properties), titleField.field)
        : undefined;
    _openPoiId = poiId;
    dispatchGeoLeafEvent("geoleaf:poi:panel:open", {
        poiId,
        poiName: rawName === undefined || rawName === null ? "" : String(rawName),
    });
}

/** Closes the side-panel (slide-out). Does not remove it from the DOM. */
export function closeSidePanel(): void {
    if (!_el || !_isOpen) return;
    _el.classList.remove("open");
    // Focus may still sit on the close button that triggered this. It goes back to the
    // trigger the opening named (an entry of a list), else to the map — an opening through
    // the API names none, and `<body>` would send a keyboard user to the top of the page —
    // and only with no map either is it dropped. All before the subtree is hidden, so no
    // focused node ends up inside an `aria-hidden` container.
    if (!restoreFocus(_el) && _el.contains(document.activeElement)) {
        mapFocusTarget()?.focus();
        if (_el.contains(document.activeElement)) {
            (document.activeElement as HTMLElement | null)?.blur();
        }
    }
    _el.setAttribute("aria-hidden", "true");
    _el.toggleAttribute("inert", true);
    document.body.classList.remove("gl-poi-sidepanel-open");
    _detachListeners();
    _isOpen = false;
    _openEntity = null;
    _shown = null;
    // The `!_el || !_isOpen` guard at the top of the function means this NEVER fires
    // on an empty close — all four paths (button, outside click, Escape,
    // `FeatureInfo.close()`) go through it. `_openPoiId` is null when the opening had
    // no identifier: we stay silent then too, symmetrically.
    if (_openPoiId !== null) {
        const poiId = _openPoiId;
        _openPoiId = null;
        dispatchGeoLeafEvent("geoleaf:poi:panel:close", { poiId });
    }
}

/** Returns `true` when the side-panel is currently open. */
export function isSidePanelOpen(): boolean {
    return _isOpen;
}

/**
 * The entity the open side-panel shows: its layer and identifier, or `null` when the panel is
 * closed or the entity has no identifier.
 */
export function getSidePanelFeature(): { layerId: string; featureId: string | number } | null {
    return _isOpen ? _openEntity : null;
}

/**
 * Removes the side-panel element from the DOM. Called on plugin destroy / reset.
 *
 * ⚠️ **Does NOT emit `geoleaf:poi:panel:close`, deliberately.** This is a TEARDOWN,
 * not a close: nobody closed the panel, the capability is being pulled from under it.
 * Emitting here would fake a user gesture in the middle of a `Core.destroy()`, and do
 * so at a moment when the subscribers are themselves being detached. What the
 * lifecycle should announce at destruction is a distinct question, left open on
 * purpose. `_openPoiId` is still reset: letting it survive would emit a `close` for a
 * stale POI at the next open-close.
 */
export function destroySidePanel(): void {
    _detachListeners();
    if (_el) {
        _el.remove();
        _el = null;
        _content = null;
    }
    _isOpen = false;
    _openPoiId = null;
    _openEntity = null;
    _shown = null;
    document.body.classList.remove("gl-poi-sidepanel-open");
}

/**
 * Structural check (compile-time only): these three exports collectively satisfy
 * `ISidePanelRenderer` — the contract the core-side delegate relies on
 * structurally, without ever importing this file. Catches signature drift here.
 */
const _isidePanelRendererContract: ISidePanelRenderer = {
    openSidePanel,
    closeSidePanel,
    isSidePanelOpen,
};
void _isidePanelRendererContract;
