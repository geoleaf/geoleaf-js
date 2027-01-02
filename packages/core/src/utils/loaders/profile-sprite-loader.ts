/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Profile SVG sprite loader.
 *
 * Injects the active profile's SVG sprite into the DOM; the MapLibre POI icon
 * registrar (`adapters/maplibre/maplibre-poi-icons.ts`) then reads that sprite and
 * registers each `<symbol>` as a MapLibre image, while the legend and taxonomy
 * capabilities read the same DOM sprite to render icon swatches.
 *
 * This module is **engine-agnostic** — pure DOM + `fetch`, no MapLibre dependency.
 * It lived under `adapters/maplibre/maplibre-sprite-loader.ts` but was
 * relocated here so the legend and taxonomy capabilities depend on a
 * neutral loader and never import from `adapters/maplibre/` — the capability↔engine
 * boundary is now ESLint-guarded (`no-restricted-imports`, block "6ter ter").
 *
 * Security: the profile-controlled sprite URL is SSRF-validated before fetch, and
 * inline `style="…"` attributes are stripped so an untrusted sprite cannot trip a
 * strict `style-src` CSP. The ids, classes and `data-` attributes that would answer a lookup meant
 * for the page are dropped too (see `_disarmNames`).
 *
 * Ownership: the sprite belongs to the application that injected it. `ConfigModule.destroy()`
 * calls `resetProfileSprite()` with the active profile's reset, so an application unmounted
 * (`GeoLeaf.mount()` handle's `unmount()`) takes its sprite with it. Left in the page, it made the
 * next application — another profile mounted on the same page — skip its own injection (the
 * presence guard saw a sprite) and draw no POI icon at all. ⚠️ Not on the lifecycle seam:
 * `Core.destroy()` alone runs the seam while the legend and the other modules live on, and the
 * swatches they render would lose the `<symbol>` defs they point at.
 */

import { Log } from "../log/index.js";
import { getGeoLeaf } from "../general/geoleaf-global.js";
import { readBounded } from "../general/fetch-bounded.js";
import { ownFolderAddress } from "../general/own-folder-address.js";
import { sanitizeSvgContent, validateUrl } from "../../kernel/security/index.js";
import { readTextWithin } from "../../kernel/geojson/response-ceiling.js";
import { errorMessage } from "../errors/error-message.js";

/** Sprite / icon config (`modules.taxonomy.icons`) as read by the sprite loader. */
type IconsConfig = { spriteUrl?: unknown } | null;

/** Cache slot stashed on `ensureProfileSpriteInjectedSync` to dedupe debug logs. */
type SpriteLoaderFn = (() => Promise<void>) & { _lastConfig?: IconsConfig };

/**
 * CSS selector matching the injected profile-sprite root. `_appendSvgToBody`
 * stamps the `data-geoleaf-sprite="profile"` attribute; this const is the single
 * source of truth for the DOM signal that its `<symbol>` defs are queryable.
 */
const PROFILE_SPRITE_SELECTOR = 'svg[data-geoleaf-sprite="profile"]';

/**
 * The injection currently in flight, or `null` when none is.
 *
 * The DOM presence check ({@link isProfileSpriteReady}) is not, on its own, a
 * sufficient guard: `ensureProfileSpriteInjectedSync` is called ONCE PER LAYER, and
 * the check runs BEFORE the `await fetch`. Every concurrent caller therefore saw an
 * empty DOM, fetched, and appended — a 16-layer profile ended up with dozens of
 * identical `<svg data-geoleaf-sprite="profile">` roots in `document.body` (40
 * observed on the former test-bench profile), each one a full sprite parse. Consumers reading
 * the sprite with `document.querySelector` then resolved against an arbitrary copy,
 * and any strict single-element query broke outright.
 *
 * Memoising the promise closes the window: the first caller arms this slot
 * synchronously (before any `await`), every later caller awaits the same injection.
 * The slot is cleared when the injection settles, so a failed attempt (bad URL, HTTP
 * error, parse error) can still be retried by a later layer.
 */
let _injectionInFlight: Promise<void> | null = null;

/** The sprite root this loader inserted, the only one `resetProfileSprite()` removes. */
let _injectedRoot: Element | null = null;

/**
 * Bumped by every `resetProfileSprite()`. An injection captures it before its `await
 * fetch` and inserts nothing once it has moved: a fetch still in flight when its application
 * is torn down must not put that application's sprite into the next one's page.
 */
let _generation = 0;

/**
 * Whether the active profile's SVG sprite is present in the DOM, so a
 * `<use href="#…">` (a legend or taxonomy icon swatch) can resolve against its
 * `<symbol>` defs. Shared readiness signal: the selector lived, re-typed, at every
 * call site (legend-control, legend public-api) — now it lives here, next to the
 * code that stamps the attribute.
 */
export function isProfileSpriteReady(): boolean {
    return (
        typeof document !== "undefined" && document.querySelector(PROFILE_SPRITE_SELECTOR) !== null
    );
}

function _getTaxonomyIcons(): IconsConfig {
    // Read the shared icon config from the taxonomy capability via the runtime
    // seam. In the Lite bundle the capability is tree-shaken out (no
    // `GeoLeaf.Taxonomy`), so this returns null — correct, since no POI layer
    // carries a `symbolId` without taxonomy and thus needs no sprite.
    return getGeoLeaf()?.Taxonomy?.getIcons?.() ?? null;
}

function _logIconsCfgIfChanged(fn: SpriteLoaderFn, iconsCfg: IconsConfig): void {
    if (fn._lastConfig && JSON.stringify(iconsCfg) === JSON.stringify(fn._lastConfig)) return;
    Log.debug("[POI] IconsConfig retrieved:", iconsCfg);
    fn._lastConfig = iconsCfg;
}

/** Most bytes a sprite may weigh. */
const MAX_SPRITE_BYTES = 5 * 1024 * 1024;

function _getSpriteUrl(iconsCfg: IconsConfig): string | null {
    if (!iconsCfg) return null;
    const spriteUrl = iconsCfg.spriteUrl;
    if (!spriteUrl) return null;
    if (typeof spriteUrl !== "string") return null;
    return ownFolderAddress(spriteUrl);
}

/**
 * What a sprite's text becomes before it is adopted by the page.
 *
 * 🛑 An inert parse is not a clean document. The sprite is written by the profile's author, and
 * once its root is adopted by the page everything it holds is live: an element in the XHTML
 * namespace (a refresh that sends the tab elsewhere, a named image that shadows a property of
 * `document`, a stylesheet), a handler, foreign content. The SVG sanitizer keeps the elements
 * and attributes a drawing is made of — `symbol`, `path`, `use`, presentation attributes — and
 * drops the rest, inline styles included (a literal `style` would break a strict CSP).
 */
function _buildSvgElement(svgText: string): Element | null {
    const svgEl = sanitizeSvgContent(svgText);
    if (svgEl) _disarmNames(svgEl);
    else if (Log) Log.warn("[POI] Profile SVG sprite refused: not a readable SVG document.");
    return svgEl;
}

/** Names GeoLeaf finds its own elements by. */
const OWN_NAME = /^(?:gl-|geoleaf)/i;

/** Another element of the same drawing, as an attribute cites it. */
const CITED = /(?:^|url\(\s*["']?)#([^"')\s]+)/g;

/**
 * Takes out of a sprite what the page looks its own elements up by.
 *
 * The sprite is part of the page: an `id`, a class or a `data-` attribute written in it answers a
 * lookup meant for a panel of the interface, or of the host page. Kept: the id of a `<symbol>`,
 * which is what the sprite is for, and the one the drawing itself cites (a gradient, a mask) —
 * never one of GeoLeaf's own names.
 */
function _disarmNames(svgEl: Element): void {
    const elements = [svgEl, ...svgEl.querySelectorAll("*")];
    const attributes = elements.flatMap((el) => [...el.attributes]);
    const cited = new Set(
        attributes.flatMap((attr) => [...attr.value.matchAll(CITED)].map((match) => match[1]))
    );
    for (const el of elements) {
        for (const { name } of [...el.attributes]) {
            if (name === "class" || name.startsWith("data-")) el.removeAttribute(name);
        }
        const isUsed = el.localName === "symbol" || cited.has(el.id);
        if (!isUsed || OWN_NAME.test(el.id)) el.removeAttribute("id");
    }
}

function _appendSvgToBody(svgEl: Element): void {
    _injectedRoot = svgEl;
    svgEl.setAttribute("data-geoleaf-sprite", "profile");
    svgEl.setAttribute("aria-hidden", "true");
    // Strip any literal inline style parsed from the sprite source (e.g.
    // style="display:none"): a literal style attribute is blocked under a strict
    // CSP (style-src without 'unsafe-inline'). Hiding is re-applied below via
    // the CSSOM (per-property writes are not subject to style-src).
    svgEl.removeAttribute("style");
    (svgEl as HTMLElement).style.position = "absolute";
    (svgEl as HTMLElement).style.width = "0";
    (svgEl as HTMLElement).style.height = "0";
    (svgEl as HTMLElement).style.overflow = "hidden";
    // Last in the page: a symbol named like an element of the host does not answer for it.
    document.body.appendChild(svgEl);
    const symbolCount = svgEl.querySelectorAll("symbol").length;
    Log.info("[POI] Profile SVG sprite injected into DOM (async).", symbolCount, "symbols loaded.");
}

async function _fetchAndInjectSprite(spriteUrl: string, generation: number): Promise<void> {
    // M1: validate the (profile-controlled) sprite URL before fetching to
    // prevent SSRF / unsafe protocols from an untrusted profile.
    let safeUrl: string;
    try {
        safeUrl = validateUrl(spriteUrl);
    } catch (e) {
        Log.warn("[POI] Sprite URL rejected (unsafe):", errorMessage(e));
        return;
    }
    try {
        const svgText = await readBounded(safeUrl, async (response) => {
            // A sprite is a few kilobytes of icons: a host that never stops sending is cut.
            if (response.ok) return readTextWithin(response, safeUrl, MAX_SPRITE_BYTES);
            Log.warn("[POI] Profile sprite load error: HTTP", response.status);
            return null;
        });
        if (svgText === null) return;
        // Torn down while the sprite was on its way: it is no longer this page's to show.
        if (generation !== _generation) return;
        const svgEl = _buildSvgElement(svgText);
        if (!svgEl) return;
        _appendSvgToBody(svgEl);
    } catch (err) {
        Log.warn("[POI] Profile sprite load error (async):", err);
    }
}

/**
 * Injects the active profile's SVG sprite into the DOM (asynchronous). No-op when
 * the icons config or sprite URL is missing, or the running application's sprite is
 * already present — the sprite of an application torn down is removed with it
 * (`resetProfileSprite()`), so it never stands in for the next one's.
 * The profile-controlled sprite URL is SSRF-validated before fetch.
 */
export async function ensureProfileSpriteInjectedSync(): Promise<void> {
    const fn = ensureProfileSpriteInjectedSync as SpriteLoaderFn;
    try {
        const iconsCfg = _getTaxonomyIcons();
        if (!iconsCfg) {
            // Debug, not warn: this function is called once per layer, and a profile
            // that ships no sprite — or that switched taxonomy off on purpose — would
            // otherwise flood the console with a warning about a deliberate choice.
            Log.debug("[POI] No taxonomy icons config — skipping sprite injection.");
            return;
        }
        _logIconsCfgIfChanged(fn, iconsCfg);
        const spriteUrl = _getSpriteUrl(iconsCfg);
        if (!spriteUrl) {
            Log.warn("[POI] spriteUrl missing or invalid:", iconsCfg.spriteUrl);
            return;
        }
        if (isProfileSpriteReady()) {
            Log.debug("[POI] SVG sprite already injected");
            return;
        }
        // Another layer is already injecting: join it instead of starting a second
        // fetch + append. Armed below BEFORE the first `await`, so no caller can slip
        // between the DOM check above and the assignment.
        if (_injectionInFlight) {
            Log.debug("[POI] SVG sprite injection already in flight — joining it");
            await _injectionInFlight;
            return;
        }
        Log.info("[POI] Loading sprite from:", spriteUrl);
        const inFlight = _fetchAndInjectSprite(spriteUrl, _generation).finally(() => {
            // A reset may have dropped this injection already and a newer one taken the slot.
            if (_injectionInFlight === inFlight) _injectionInFlight = null;
        });
        _injectionInFlight = inFlight;
        await inFlight;
    } catch (err) {
        Log.warn("[POI] Profile sprite load error :", err);
    }
}

/**
 * Takes the sprite this loader injected out of the page and forgets every injection, settled or
 * in flight, so the next application loads its own profile's sprite. Removes only the root the
 * loader inserted, never one a host put there. Idempotent.
 *
 * Called by `ConfigModule.destroy()` when the application is unmounted, with the profile it
 * belongs to.
 */
export function resetProfileSprite(): void {
    _generation++;
    _injectionInFlight = null;
    _injectedRoot?.remove();
    _injectedRoot = null;
    delete (ensureProfileSpriteInjectedSync as SpriteLoaderFn)._lastConfig;
}
