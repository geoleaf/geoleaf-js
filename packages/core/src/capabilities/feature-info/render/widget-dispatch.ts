/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * GeoLeaf Core (feature-info capability) — The single widget dispatch
 *
 * ONE table, one entry per widget, for the three reading surfaces.
 *
 * ⚠️ There used to be THREE engines, not two — and the roadmap line that ordered
 * this refactor said "merge the two dispatch tables", which was measurably wrong
 * about the shape of the problem:
 *
 *  - `popup-content.ts` held a 17-entry table of direct function REFERENCES;
 *  - `sidepanel-content.ts` held a 19-entry table of LAMBDAS;
 *  - `popup-content.ts` also held the tooltip, which had NO table at all and
 *    joined `String(value)` with `" | "`.
 *
 * The popup table was a strict SUBSET of the side panel's (`comm -23` returned
 * empty), so nothing was "diverging" at the level of the key lists. What diverged
 * was the BODY behind a shared key: `price` reached `formatPrice` on the side
 * panel and raw `renderText` on the popup, which is where `[object Object]` came
 * from — and the tooltip stringified everything, so it had the same defect on
 * more widgets.
 *
 * This module therefore splits the problem the way the surfaces actually differ:
 *
 *  - {@link formatFieldText} is the TEXT projection — the single place a value
 *    becomes a string. The tooltip is nothing but this, and `display.mode: "raw"`
 *    is this on any surface.
 *  - {@link renderFieldNode} is the DOM projection, and it takes the surface as a
 *    PARAMETER rather than being duplicated per surface.
 *
 * Two branches that used to live outside the tables now live inside them, because
 * the signature carries what they needed. The old motive — written on site, and
 * true at the time — was that only the render loop held both `ctx.layerId` and the
 * raw property bag. Passing both here dissolves it, and that is what lets `action`
 * render on the side panel: its absence there was not a missing branch but a
 * missing payload (trou fonctionnel ④).
 */

import { type SafeHtml } from "../../../kernel/security/index.js";
import {
    el,
    escapeHtml,
    isTitleField,
    resolveBadgeStyle,
    resolveTitleIcon,
    svgUseIcon,
    type RenderContext,
    type RenderField,
    type RenderSurface,
} from "./dom.js";
import type { GeoLeafPopupActionDetail } from "../../../contracts/event-bus.contract.js";
import { getActiveLang, getLabel as _getLabel, t as _t } from "../../../utils/i18n/i18n.js";
import { isUnsafeKey } from "../../../utils/general/object-path-guard.js";
import {
    isRecordElement,
    renderBadge,
    renderLink,
    renderList,
    renderRating,
    renderReviews,
    renderTable,
    renderTags,
    renderText,
} from "./fields.js";
import { renderGallery, renderImage } from "./media.js";
import { resolveTitleField } from "../convert.js";
import { buildNormalizedModel, resolvePath } from "../resolve.js";
import { applyActionVariant } from "./action-variant.js";
import { textOfNumber, withFieldLabel } from "./field-label.js";
import { asPrimitive, valueText } from "../../../utils/general/value-text.js";

export type { RenderSurface } from "./dom.js";

/** Structural view of a currency-amount price object formatted by {@link formatPrice}. */
interface PriceValue {
    /** ISO currency code; defaults to `"EUR"`. */
    currency?: unknown;
    /** Monetary amount; coerced to a number (defaulting to `0`). */
    amount?: unknown;
}

/** Structural view of a lat/lng pair formatted by {@link formatCoords}. */
interface CoordsValue {
    /** Latitude in decimal degrees. */
    lat?: unknown;
    /** Longitude in decimal degrees. */
    lng?: unknown;
}

/** Structural view of the object form a `link`, `url` or `email` value may take. */
interface LinkValue {
    /** The address itself. */
    href?: unknown;
    /** Human-readable anchor text; falls back to the field label, then the address. */
    label?: unknown;
}

/** A single opening-hours slot for one day. */
interface HoursSlot {
    /** Opening time (e.g. `"09:00"`) — remote data, so read as text only when it is a string. */
    open?: unknown;
    /** Closing time (e.g. `"18:00"`) — same reading. */
    close?: unknown;
    /** Whether the day/slot is marked closed; any truthy value counts. */
    closed?: unknown;
}

/** The text of one bound of a slot: the value when it is a string, nothing otherwise. */
function slotTime(value: unknown): string {
    return typeof value === "string" ? value : "";
}

/** Ordered day keys used to render an opening-hours table. */
const HOURS_DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;

/**
 * Reports whether a resolved field value should be treated as empty.
 *
 * A `0` is NOT empty — it is a valid price, rating or metric.
 *
 * @param v - Resolved field value.
 * @returns `true` when the value is nullish, an empty string, an empty array, or an
 *   empty plain object.
 */
export function isEmptyFieldValue(v: unknown): boolean {
    if (v === null || v === undefined || v === "") return true;
    if (Array.isArray(v)) return v.length === 0;
    if (typeof v === "object") return Object.keys(v).length === 0;
    return false;
}

/* -------------------------------------------------------------------------- */
/* Value formatters — the text projection, one per widget that needs one       */
/* -------------------------------------------------------------------------- */

/**
 * Formats a price object as a currency string, in the language of the interface.
 *
 * Falls back to a plain `amount currency` concatenation when `Intl.NumberFormat`
 * throws on an unknown currency code.
 *
 * @param value - Resolved price value (object with `amount`/`currency`, or scalar).
 * @returns The formatted price string.
 */
function formatPrice(value: unknown): string {
    if (!value || typeof value !== "object") return valueText(value);
    const price = value as PriceValue;
    try {
        return new Intl.NumberFormat(getActiveLang(), {
            style: "currency",
            currency: valueText(price.currency || "EUR"),
            minimumFractionDigits: 0,
            maximumFractionDigits: 2,
        }).format(Number(asPrimitive(price.amount ?? 0)));
    } catch {
        return `${valueText(price.amount)} ${valueText(price.currency)}`.trim();
    }
}

/**
 * Formats a `{ lat, lng }` coordinate object as `"lat, lng"` with six decimals.
 *
 * @param value - Resolved coordinates value.
 * @returns The formatted coordinate string, or `""` when either component is missing.
 */
function formatCoords(value: unknown): string {
    if (!value || typeof value !== "object") return valueText(value);
    const coords = value as CoordsValue;
    const lat = typeof coords.lat === "number" ? coords.lat.toFixed(6) : "";
    const lng = typeof coords.lng === "number" ? coords.lng.toFixed(6) : "";
    return lat && lng ? `${lat}, ${lng}` : "";
}

/** ISO dates without a time, known to the day, to the month or to the year. */
const DAY_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_ONLY = /^\d{4}-\d{2}$/;
const YEAR_ONLY = /^\d{4}$/;

/** A text that carries a time: `2025-01-09T15:30:00Z`, `2025-01-09 15:30`. */
const HAS_TIME = /\d[T ]\d{1,2}:\d{2}/;

/** Midnight without a time zone: what a source writes for a day whose time it does not know. */
const UNZONED_MIDNIGHT = /[T ]00:00[:0.]*$/;

/**
 * How a date value is written: a timestamp or a text with hours to the minute, in local time.
 *
 * A date without a time names a day, not an instant: the engine reads it as midnight UTC, so it is
 * shown in UTC too — in local time it read as the day before west of Greenwich. A year, or a
 * month, is written alone: its first day would be an invention.
 */
function _dateFormatOf(value: unknown): Intl.DateTimeFormatOptions {
    if (typeof value !== "string") return { dateStyle: "medium", timeStyle: "short" };
    const text = value.trim();
    if (YEAR_ONLY.test(text)) return { timeZone: "UTC", year: "numeric" };
    if (MONTH_ONLY.test(text)) return { timeZone: "UTC", year: "numeric", month: "long" };
    if (DAY_ONLY.test(text)) return { timeZone: "UTC", dateStyle: "medium" };
    const hasTime = HAS_TIME.test(text) && !UNZONED_MIDNIGHT.test(text);
    return { dateStyle: "medium", ...(hasTime && { timeStyle: "short" }) };
}

/**
 * Formats a date value through `Intl.DateTimeFormat`.
 *
 * ⚠️ This ROUTES, it does not implement. The widget was declared and
 * rendered nowhere, so a `date` field disappeared silently from both surfaces. The
 * fix is a compact rendering, not a date library.
 *
 * `options.locale` is honoured per field, with the application's active language underneath —
 * not the browser's: a date reads in the language of the labels around it, as in the table. An
 * unparseable value is returned verbatim rather than becoming `Invalid Date`: a
 * profile that names a field holding free text should show that text, not a
 * diagnostic.
 *
 * A value given without a time (`2025-01-09`) is shown as the day it names, whatever the
 * reader's time zone. One that carries a time — a text with hours, a timestamp, a `Date` — is
 * shown with it, to the minute, in the time zone of the reader's device.
 *
 * @param value - Resolved date value (ISO string, timestamp, or `Date`).
 * @param locale - BCP 47 tag from the field's options, when declared.
 * @returns The formatted date, or the value verbatim when it is not a date.
 */
function formatDate(value: unknown, locale?: unknown): string {
    if (value === null || value === undefined || value === "") return "";
    const date = value instanceof Date ? value : new Date(asPrimitive(value) as string | number);
    if (Number.isNaN(date.getTime())) return valueText(value);
    try {
        const lang = typeof locale === "string" ? locale : getActiveLang();
        return new Intl.DateTimeFormat(lang, _dateFormatOf(value)).format(date);
    } catch {
        return date.toISOString().slice(0, 10);
    }
}

/**
 * Formats a value as text, per widget — the SINGLE place a value becomes a string.
 *
 * The tooltip is nothing but this function, and `display.mode: "raw"` is this
 * function on any surface. Routing all three surfaces through it is what stops
 * `badge`, `link` and `price` — which hold OBJECTS, not scalars — from reading as
 * `[object Object]` anywhere.
 *
 * @param field - Field descriptor; its `type` selects the formatter.
 * @param value - Already-resolved field value.
 * @returns The formatted text, or `""` when the widget has no text projection.
 */
function formatFieldText(field: RenderField, value: unknown): string {
    if (isEmptyFieldValue(value)) return "";
    const formatter = TEXT_FORMATTERS[field.type ?? "text"];
    return formatter ? formatter(value, field) : valueText(value);
}

/** `{label, color}` — only the label is text. */
function textOfBadge(value: unknown): string {
    return typeof value === "object" && value !== null && "label" in value
        ? valueText(value.label)
        : valueText(value);
}

/** `{href, label?}` — prefer the human-readable half. */
function textOfLink(value: unknown): string {
    if (typeof value !== "object" || value === null) return valueText(value);
    const link = value as { label?: unknown; href?: unknown };
    return valueText(link.label ?? link.href);
}

/** Affixes belong to `metric`, and to nothing else — see {@link WIDGET_RENDERERS}. */
function textOfMetric(value: unknown, field: RenderField): string {
    const prefix = typeof field.prefix === "string" ? field.prefix : "";
    const suffix = typeof field.suffix === "string" ? field.suffix : "";
    return prefix + textOfNumber(value) + suffix;
}

/** A widget with no one-line form contributes nothing to a text surface. */
function noTextProjection(): string {
    return "";
}

/** A list of scalars, comma-joined. Shared by `tags` and `list`, which read alike. */
function textOfStringList(value: unknown): string {
    return Array.isArray(value) ? value.map(valueText).join(", ") : valueText(value);
}

/**
 * Widget → text formatter. A widget absent from this table stringifies plainly,
 * which is the right answer for `text`, `longtext` and their kin. `number` and `metric` are written in
 * the active language, as the legend and the attribute table write it.
 *
 * ⚠️ A table rather than a `switch`, for the same reason the renderers are one:
 * a `switch` over 24 widgets is a single function with a cyclomatic complexity the
 * lint budget refuses, and each added widget makes it worse. Flat entries stay flat.
 */
const TEXT_FORMATTERS: Record<string, (value: unknown, field: RenderField) => string> = {
    // A button is a gesture; a URL is not information.
    action: noTextProjection,
    image: noTextProjection,
    gallery: noTextProjection,
    // Structured values have no meaningful one-line form, and a label alone would
    // read as data rather than as an omission.
    hours: noTextProjection,
    table: noTextProjection,
    reviews: noTextProjection,
    price: (value) => formatPrice(value),
    number: (value) => textOfNumber(value),
    coordinates: (value) => formatCoords(value),
    date: (value, field) => formatDate(value, field["locale"]),
    metric: textOfMetric,
    badge: textOfBadge,
    link: textOfLink,
    url: textOfLink,
    email: textOfLink,
    // ⚠️ ONE named function, not two identical arrows. `tags` and `list` carried the
    // same body written twice — two distinct function objects for one behaviour, hence
    // two sites to fix and two to cover. Exactly the structural duplicate the
    // duplication rule forbids, at two lines' scale.
    tags: textOfStringList,
    list: textOfStringList,
};

/**
 * Escapes a value for a text surface, through the security seam when present.
 *
 * @param field - Field descriptor.
 * @param value - Already-resolved field value.
 * @returns The escaped text, or `""` when the widget has no text projection.
 */
export function formatFieldTextEscaped(field: RenderField, value: unknown): SafeHtml {
    return escapeHtml(formatFieldText(field, value));
}

/* -------------------------------------------------------------------------- */
/* The action button — a core-only widget, absent from field-renderer          */
/* -------------------------------------------------------------------------- */

/**
 * Applies (or clears) the pending state of an action button.
 *
 * Three marks, and none is decorative: `disabled` stops a double submit, `aria-busy` is what a
 * screen reader announces, and the BEM modifier is what CSS can hook. The repo had no single
 * pattern to copy — `capabilities/legend/legend-overlay.ts` puts `aria-busy` on a *container*,
 * and `libs/field-renderer/.../responsive-modal.ts` toggles `disabled` + a modifier *without*
 * `aria-busy`. This is deliberately the union of the two, decided on 14/08/2026.
 *
 * Writes to a detached node when the surface has already closed. That is inert, and it is why
 * `setBusy` needs no liveness guard on the caller's side.
 *
 * @param btn - The action button.
 * @param busy - `true` to enter the pending state, `false` to leave it.
 */
function _setActionBusy(btn: HTMLButtonElement, busy: boolean): void {
    btn.disabled = busy;
    btn.setAttribute("aria-busy", String(busy));
    btn.classList.toggle("gl-poi-popup__action--busy", busy);
}

/**
 * Renders an action button emitting `geoleaf:popup:action` on click.
 *
 * Six option keys are honoured, and each is read from the descriptor rather than
 * from prose:
 *
 * - `actionId` — opaque to the core, forwarded verbatim. Absent, nothing renders;
 * - `labelKey` — the button's text in the active language; the field's `label` when no
 *   dictionary holds the key;
 * - `requiresPlugin` — a button whose plugin is missing is not rendered at all,
 *   because rendering it then failing on click would promise an action nothing can
 *   serve;
 * - `confirm` / `confirmKey` — confirmation before emitting;
 * - `payloadFields` — strict whitelist of properties joined to the event. **Without
 *   it, NO property is joined**: the default goes to confidentiality, not
 *   convenience, because this is a document event any script on the page can hear;
 * - `variant` — the button's visual weight (`primary`, `secondary`, `danger`), dressed
 *   by `applyActionVariant`. An unknown value keeps the default look and warns once.
 *
 * ⚠️ Since 14/08/2026 the detail also carries `button`, `setBusy()` and `close()` — a live node
 * and two closures — so the event is dispatched as a **raw `CustomEvent`** and its key lives in
 * `GeoLeafRawEventMap`. `close()` goes through `ctx.onClose`, never through an import of a
 * surface: the graph is `surfaces/* → popup-content → here`, and this widget renders on **both**
 * surfaces, so only the injected closure knows which one to close.
 *
 * @param field - Field descriptor.
 * @param ctx - Render context; carries the identity the event payload promises, and `onClose`.
 * @param rawProperties - Raw feature property bag, filtered by `payloadFields`.
 * @returns The button element, or `null` when it must not render.
 */
function renderActionButton(
    field: RenderField,
    ctx: RenderContext,
    rawProperties: Record<string, unknown>
): HTMLElement | null {
    const actionId = typeof field.actionId === "string" ? field.actionId : "";
    if (!actionId) return null;

    const requires = field.requiresPlugin;
    if (typeof requires === "string" && requires) {
        const registry = (
            globalThis as { GeoLeaf?: { plugins?: { isLoaded?(n: string): boolean } } }
        ).GeoLeaf?.plugins;
        if (typeof registry?.isLoaded === "function" && !registry.isLoaded(requires)) return null;
    }

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "gl-poi-popup__action";
    btn.dataset["glActionId"] = actionId;
    const label = String(field.label ?? actionId);
    btn.textContent = typeof field.labelKey === "string" ? _t(field.labelKey, label) : label;
    applyActionVariant(btn, field.variant, actionId, ctx.layerId);

    btn.addEventListener("click", () => {
        const confirmText = field.confirmKey
            ? _getLabel(String(field.confirmKey))
            : typeof field.confirm === "string"
              ? field.confirm
              : "";
        if (
            confirmText &&
            typeof globalThis.confirm === "function" &&
            !globalThis.confirm(confirmText)
        ) {
            return;
        }

        const allow = Array.isArray(field.payloadFields) ? field.payloadFields : [];
        const properties: Record<string, unknown> = {};
        for (const key of allow) {
            if (typeof key !== "string" || !(key in rawProperties)) continue;
            // ⚠️ `payloadFields` comes from a PROFILE, not from code: `__proto__` is
            // writable there. A dynamic-key write on an object literal sets the
            // prototype instead of adding a property — and `Object.keys()` does not
            // list it, so the leak would be invisible when re-reading the emitted
            // object. The repo's canonical guard, required by
            // `check-dynamic-key-writes.cjs` (SECURITY_CONTRACT §5).
            if (isUnsafeKey(key)) continue;
            properties[key] = rawProperties[key];
        }

        // ⚠️ Emitted as a RAW `CustomEvent`, not through `dispatchGeoLeafEvent` —
        // pattern of `kernel/ui/toolbar-dispatch-seam.ts`. The sanitised bus does
        // `JSON.parse(JSON.stringify(detail))`: `button` would arrive as `{}` and both
        // functions as `undefined`, with NO error. Measured on this path before the
        // change, not deduced. `bubbles: false` like every raw seam — subscribers
        // listen on `document`.
        const detail: GeoLeafPopupActionDetail = {
            actionId,
            layerId: ctx.layerId ?? "",
            featureId: ctx.featureId ?? null,
            properties,
            ...(ctx.lngLat ? { lngLat: { lat: ctx.lngLat.lat, lng: ctx.lngLat.lng } } : {}),
            button: btn,
            setBusy: (busy: boolean) => _setActionBusy(btn, busy),
            close: () => ctx.onClose?.(),
        };
        document.dispatchEvent(new CustomEvent("geoleaf:popup:action", { detail, bubbles: false }));
    });

    return btn;
}

/**
 * Renders an opening-hours table, one row per day (Mon→Sun).
 *
 * A day with no slots, or whose first slot is closed, renders `closedLabel`
 * (defaulting to `"—"`); otherwise the open slots are joined as `open–close, …`.
 *
 * @param config - Field configuration; `closedLabel` overrides the closed marker.
 * @param value - Resolved hours value, keyed by day.
 * @returns The rendered table, or `null` when the value is not an object.
 */
function renderHoursTable(config: RenderField, value: unknown): HTMLElement | null {
    if (!value || typeof value !== "object") return null;
    const hours = value as Record<string, unknown>;
    const table = document.createElement("table");
    table.className = "gl-poi-hours";
    for (const day of HOURS_DAYS) {
        // `?? []` only guards `null`/`undefined`: remote GeoJSON data putting a string
        // (`{"mon": "9h-18h"}`) got through here, then `!slots.length` was false (a
        // non-empty string has a length) and `slots[0]?.closed` was `undefined` — we
        // fell into the `else` and `.filter` does not exist on a string. The exception
        // climbed to `buildSidePanelBody` and the side panel no longer opened. The
        // tests only used the perfect shape.
        // An element of the array is no safer than the array: `[null]` made `s.closed` throw.
        const raw: unknown = hours[day];
        const slots: HoursSlot[] = Array.isArray(raw) ? raw.filter(isRecordElement) : [];
        const tr = document.createElement("tr");
        const dayTd = document.createElement("td");
        dayTd.className = "gl-poi-hours__day";
        dayTd.textContent = day.charAt(0).toUpperCase() + day.slice(1);
        const hoursTd = document.createElement("td");
        hoursTd.className = "gl-poi-hours__slots";
        if (!slots.length || slots[0]?.closed) {
            hoursTd.textContent = (config.closedLabel as string) || "—";
        } else {
            hoursTd.textContent = slots
                .filter((s) => !s.closed)
                .map((s) => `${slotTime(s.open)}–${slotTime(s.close)}`)
                .join(", ");
        }
        tr.appendChild(dayTd);
        tr.appendChild(hoursTd);
        table.appendChild(tr);
    }
    return table;
}

/**
 * Renders a `url` or `email` value as a link.
 *
 * ⚠️ ROUTES, does not implement. Both widgets were declared in the
 * legacy union and absent from BOTH dispatch tables, so a field declaring one
 * disappeared with no warning. `renderLink` already carries the `safeLinkUrl` guard, so
 * routing to it is what makes them safe as well as visible.
 *
 * @param config - Field configuration.
 * @param value - Resolved value: a bare address, or `{href, label?}`.
 * @param scheme - Scheme prefixed when the value carries none.
 * @returns The rendered link, or `null`.
 */
function renderSchemeLink(
    config: RenderField,
    value: unknown,
    scheme: "mailto:" | ""
): HTMLElement | null {
    if (isEmptyFieldValue(value)) return null;

    // ⚠️ The contract declares `link` as an OBJECT (`{href, label?}`), derived from
    // what the capture component holds. The profiles on disk hold plain strings, and
    // `renderLink` reads a string. Accepting both here is what keeps a declaration
    // written for capture readable — reopening the contract for a reading-side
    // convention would be the wrong end.
    const asObject = typeof value === "object" && value !== null ? (value as LinkValue) : null;
    const raw = valueText(asObject ? asObject.href : value);
    if (!raw) return null;

    const href = scheme && !raw.startsWith(scheme) ? `${scheme}${raw}` : raw;
    const label = config.label ?? (asObject?.label !== undefined ? valueText(asObject.label) : raw);

    const anchor = renderLink({ ...config, label }, href);
    if (anchor) return anchor;

    // 🛑 The sanitiser refused the address, and that decision is NOT overridden here.
    // `safeLinkUrl` delegates to `GeoLeaf.Security.validateUrl`, falling back to
    // http(s)-only — so a `mailto:` is refused unless the host allows it. Widening
    // the URL allowlist to make `email` clickable would be a change to the XSS
    // boundary, and this sprint has no mandate for that.
    //
    // ⚠️ But the field must not VANISH either: a silent disappearance is exactly the
    // defect Q4 exists to close. So it degrades to text — the address is readable,
    // simply not clickable. Same reasoning as FE-07's safe mode: never promise an
    // interaction that cannot be served safely.
    const { label: _dropped, ...withoutLabel } = config;
    return renderText(withoutLabel, label);
}

/**
 * Renders a title field, which is the one widget whose DOM genuinely differs per
 * surface: `<h2 class="gl-poi-popup__title">` in the popup, `<h2
 * class="gl-poi-sidepanel__title">` in the side panel. Both are h2: the page has a single
 * h1 and every panel opens one level below it, so an h3 here skipped a level.
 *
 * ⚠️ The difference is real — a popup heading and a panel heading are not built the
 * same way (class, glyph, empty value) — which is why the surface is switched HERE
 * rather than the branch being duplicated in each builder's loop, as it was before.
 *
 * The two surfaces also differ on an empty value, and that is preserved verbatim:
 * the popup skips an empty title, the side panel renders it anyway (it is one of
 * its two "required" fields, alongside `badge`).
 *
 * @param field - Field descriptor.
 * @param value - Already-resolved title value.
 * @param ctx - Render context.
 * @param surface - Which surface is being painted.
 * @param rawProperties - Raw property bag, for the taxonomy glyph seam.
 * @returns The title element, or `null`.
 */
function renderTitleNode(
    field: RenderField,
    value: unknown,
    ctx: RenderContext,
    surface: RenderSurface,
    rawProperties: Record<string, unknown>
): HTMLElement | null {
    const icon = resolveTitleIcon(ctx.layerId, rawProperties, surface);

    if (surface !== "popup") return renderText(field, value, icon);

    if (isEmptyFieldValue(value)) return null;
    const heading = el("h2", "gl-poi-popup__title");
    if (icon) {
        heading.appendChild(svgUseIcon(icon));
        const span = document.createElement("span");
        span.textContent = valueText(value);
        heading.appendChild(span);
    } else {
        heading.textContent = valueText(value);
    }
    return heading;
}

/**
 * The name of the entity a field belongs to — the value of its layer's title field — for the
 * gallery's alternatives. Empty when the layer declares no title or the entity has none.
 */
function entityName(ctx: RenderContext, rawProperties: Record<string, unknown>): string {
    const path = ctx.layerId ? resolveTitleField(ctx.layerId) : null;
    if (!path) return "";
    const value = resolvePath(buildNormalizedModel(rawProperties), path);
    return valueText(value).trim();
}

/* -------------------------------------------------------------------------- */
/* The single dispatch table                                                   */
/* -------------------------------------------------------------------------- */

/**
 * One renderer entry. The context and the raw property bag are threaded to EVERY
 * widget, which is what allows `badge` and `action` — previously stranded in
 * per-surface branches — to live in the table like the others.
 */
type WidgetRenderer = (
    field: RenderField,
    value: unknown,
    ctx: RenderContext,
    surface: RenderSurface,
    rawProperties: Record<string, unknown>
) => HTMLElement | null;

/**
 * Widget → renderer. **The** table: one entry per widget, shared by every surface.
 *
 * Text-family widgets route their value through {@link formatFieldText} rather than
 * through `String(value)`, which is what keeps the popup and the side panel showing
 * the same thing for the same declaration.
 *
 * ⚠️ Affixes apply to `metric` and to nothing else. The popup used to apply them to
 * nine widgets, via an identity comparison on the renderer function
 * (`renderer === renderText`) that the side panel's lambdas had already broken.
 * `MetricOptions` is the only options bag in the contract declaring `prefix` and
 * `suffix`, and the two affixes on disk are both on a `metric` field — so following
 * the contract here is iso-comportement, verified, not a judgement call.
 */
const WIDGET_RENDERERS: Record<string, WidgetRenderer> = {
    action: (field, _value, ctx, _surface, rawProperties) =>
        renderActionButton(field, ctx, rawProperties),
    badge: (field, value, ctx, surface, rawProperties) =>
        renderBadge(
            field,
            value,
            resolveBadgeStyle(ctx.layerId, rawProperties, surface, field.field)
        ),
    checkbox: (field, value) => renderText(field, formatFieldText(field, value)),
    color: (field, value) => renderText(field, formatFieldText(field, value)),
    coordinates: (field, value) => renderText(field, formatFieldText(field, value)),
    date: (field, value) => renderText(field, formatFieldText(field, value)),
    dropdown: (field, value) => renderText(field, formatFieldText(field, value)),
    email: (field, value) => renderSchemeLink(field, value, "mailto:"),
    gallery: (field, value, ctx, _surface, rawProperties) =>
        renderGallery(field, value, entityName(ctx, rawProperties)),
    hours: (field, value) => renderHoursTable(field, value),
    image: (field, value) => renderImage(field, value),
    link: (field, value) => renderSchemeLink(field, value, ""),
    list: (field, value) => renderList(field, value),
    longtext: (field, value) => renderText(field, formatFieldText(field, value)),
    metric: (field, value) => renderText(field, formatFieldText(field, value)),
    number: (field, value) => renderText(field, formatFieldText(field, value)),
    phone: (field, value) => renderText(field, formatFieldText(field, value)),
    price: (field, value) => renderText(field, formatFieldText(field, value)),
    radio: (field, value) => renderText(field, formatFieldText(field, value)),
    rating: (field, value) => renderRating(field, value),
    reviews: (field, value) => renderReviews(field, value),
    table: (field, value) => renderTable(field, value),
    tags: (field, value) => renderTags(field, value),
    text: (field, value, ctx, surface, rawProperties) =>
        isTitleField(field)
            ? renderTitleNode(field, value, ctx, surface, rawProperties)
            : renderText(field, formatFieldText(field, value)),
    url: (field, value) => renderSchemeLink(field, value, ""),
};

/**
 * The widget identifiers this engine renders — the list the parity gate confronts
 * with `AttributeWidget`.
 *
 * ⚠️ Derived from the table, never written by hand. A hand-written twin is exactly
 * the kind of second declaration this sprint exists to remove.
 */
export const RENDERED_WIDGETS: readonly string[] = Object.keys(WIDGET_RENDERERS).sort();

/**
 * Renders one field to DOM, for a given surface.
 *
 * An unknown widget yields `null` AND a runtime warning. It used to
 * yield `null` in silence on one surface and a raw fallback on the other, so a
 * typo'd widget was indistinguishable from a field with no value. It is never
 * fatal: a bad profile must not blank the map.
 *
 * A renderer that throws is not fatal either: the value comes from a layer the application does
 * not control, and one field that cannot be drawn must not keep the popup or the panel of its
 * feature from opening. The field is left out and the failure is logged once per layer and field.
 *
 * @param field - Field descriptor, already projected to the render model.
 * @param value - Already-resolved field value.
 * @param ctx - Per-surface render context.
 * @param surface - Which surface is being painted.
 * @param rawProperties - Raw feature property bag, for the taxonomy seam and the
 *   action payload.
 * @returns The rendered element, or `null` — also when the widget threw on this value.
 */
export function renderFieldNode(
    field: RenderField,
    value: unknown,
    ctx: RenderContext,
    surface: RenderSurface,
    rawProperties: Record<string, unknown>
): HTMLElement | null {
    const widget = field.type ?? "text";
    const renderer = WIDGET_RENDERERS[widget];
    if (!renderer) {
        warnUnknownWidget(widget, field.field, ctx.layerId);
        return null;
    }
    try {
        return renderKnownWidget(renderer, field, value, ctx, surface, rawProperties);
    } catch (error) {
        warnWidgetFailure(widget, field.field, ctx.layerId, error);
        return null;
    }
}

/** The body of {@link renderFieldNode} once the widget is known — it may throw on a hostile value. */
function renderKnownWidget(
    renderer: WidgetRenderer,
    field: RenderField,
    value: unknown,
    ctx: RenderContext,
    surface: RenderSurface,
    rawProperties: Record<string, unknown>
): HTMLElement | null {
    const emptyText = isEmptyFieldValue(value) ? emptyTextOf(field) : null;
    if (emptyText !== null) {
        // Plain text whatever the widget: a link, an image or a badge built from « no data »
        // would promise something the value cannot serve.
        const p = el("p", "gl-poi-sidepanel__desc gl-poi-field--empty");
        p.textContent = emptyText;
        return withFieldLabel(field, p);
    }
    if (field.mode === "raw") {
        const text = formatFieldText(field, value);
        if (!text) return null;
        const p = el("p", "gl-poi-sidepanel__desc");
        p.textContent = text;
        return withFieldLabel(field, p);
    }
    return withFieldLabel(field, renderer(field, value, ctx, surface, rawProperties));
}

/**
 * The text a field shows in place of an empty value — its `display.emptyText` — or `null` when it
 * declares none, or when it is the title (an untitled surface is handled by each surface).
 *
 * @param field - Field descriptor.
 * @returns The text, or `null`.
 * @example
 * emptyTextOf({ field: "rate", type: "number", emptyText: "Sans donnée" }); // → "Sans donnée"
 */
export function emptyTextOf(field: RenderField): string | null {
    const text = field["emptyText"];
    if (typeof text !== "string" || text.length === 0 || isTitleField(field)) return null;
    return text;
}

/** Widgets already reported, so a per-feature render loop warns once, not per click. */
const warnedWidgets = new Set<string>();

/**
 * Warns once per unknown widget, through the logging seam when present.
 *
 * @param widget - The widget identifier no renderer claims.
 * @param field - The dotted path of the field that declared it.
 * @param layerId - The layer that declared it, when known.
 */
function warnUnknownWidget(widget: string, field: string, layerId?: string): void {
    const key = `${layerId ?? "?"}|${field}|${widget}`;
    if (warnedWidgets.has(key)) return;
    warnedWidgets.add(key);
    logWarning(
        `[feature-info] unknown widget "${widget}" on field "${field}"` +
            (layerId ? ` of layer "${layerId}"` : "") +
            " — the field is not rendered. The legal widgets are validated by validate:profiles."
    );
}

/** `layer|field|widget` keys whose render failure was already reported. */
const warnedFailures = new Set<string>();

/**
 * Reports, once per layer and field, a widget that threw while rendering a value.
 *
 * @param widget - The widget that threw.
 * @param field - The dotted path of the field it was rendering.
 * @param layerId - The layer the feature belongs to, when known.
 * @param error - What was thrown.
 */
function warnWidgetFailure(
    widget: string,
    field: string,
    layerId: string | undefined,
    error: unknown
): void {
    const key = `${layerId ?? "?"}|${field}|${widget}`;
    if (warnedFailures.has(key)) return;
    warnedFailures.add(key);
    const reason = error instanceof Error ? error.message : String(error);
    logWarning(
        `[feature-info] widget "${widget}" could not render field "${field}"` +
            (layerId ? ` of layer "${layerId}"` : "") +
            ` — the field is left out, the rest of the surface is rendered. Cause: ${reason}`
    );
}

/** Writes a warning to the application log when it is there, to the console otherwise. */
function logWarning(message: string): void {
    const seam = (globalThis as { GeoLeaf?: { Log?: { warn?(m: string): void } } }).GeoLeaf?.Log;
    if (typeof seam?.warn === "function") seam.warn(message);
    else console.warn(message);
}
