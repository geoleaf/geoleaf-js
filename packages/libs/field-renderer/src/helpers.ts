/*!
 * @geoleaf/field-renderer — DOM & i18n helpers
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

import { createEl } from "@geoleaf/host-runtime";
import { builtinLabel, FALLBACK_LANG } from "./lang/index.js";

const _g = globalThis as {
    GeoLeaf?: { I18n?: { getLabel?(key: string): string; getActiveLang?(): string } };
};

/**
 * Creates a typed DOM element with optional CSS class.
 * Never use innerHTML — always textContent for user-controlled strings.
 *
 * A local wrapper over `createEl` of `@geoleaf/host-runtime`, which this library bundles: the
 * body is delegated, the signature is written here. ⚠️ Not a re-export, and not
 * `typeof createEl` — either would name a private package in the published declarations.
 *
 * @param tag Tag name; the return type follows it via `HTMLElementTagNameMap`.
 * @param className Assigned verbatim when non-empty.
 * @returns the element, detached.
 */
export function _el<K extends keyof HTMLElementTagNameMap>(
    tag: K,
    className?: string
): HTMLElementTagNameMap[K] {
    return createEl(tag, className);
}

/**
 * The host's active language — `GeoLeaf.I18n.getActiveLang()` — or the built-in fallback when
 * there is no host. The one reader of the language in this package: the form read a
 * `GeoLeaf.I18n.lang` that the host does not have, and spoke French under any language.
 *
 * @returns A language code.
 */
export function _activeLang(): string {
    const lang = _g?.GeoLeaf?.I18n?.getActiveLang?.();
    return typeof lang === "string" && lang.length > 0 ? lang : FALLBACK_LANG;
}

/**
 * Resolves a label, in this order: the host's dictionary, the built-in
 * catalogue, the raw key.
 *
 * 🛑 **THE BUILT-IN CATALOGUE IS THE POINT.** Before it, the library used
 * **43 `form.*` keys it declared nowhere**: a host loading it **alone** —
 * without `editor` or `addpoi` — saw `form.error.imageSize` shown as-is.
 *
 * ⚠️ **The host keeps the last word**: its dictionary is consulted first, so
 * an integrator can always override a label. Reading stays **opportunistic**
 * — the lib does not depend on GeoLeaf and works when it is absent.
 *
 * @param key - Label key.
 * @returns the resolved label, or the key when nobody knows it.
 */
export function _getLabel(key: string): string {
    const hosted = _g?.GeoLeaf?.I18n?.getLabel?.(key);
    // ⚠️ A host that does not know the key returns THE KEY, not `undefined` —
    // `GeoLeaf.I18n`'s contract. Without this test, the built-in catalogue
    // would never be reached.
    if (typeof hosted === "string" && hosted.length > 0 && hosted !== key) return hosted;
    return builtinLabel(key, _activeLang()) ?? key;
}

/**
 * A label whose `{0}`, `{1}`… placeholders are replaced by `args`, in order.
 *
 * @param key - Label key.
 * @param args - The values of the placeholders.
 * @returns the resolved label, filled in.
 */
export function _getLabelWith(key: string, ...args: Array<string | number>): string {
    return args.reduce<string>(
        (label, arg, i) => label.split(`{${i}}`).join(String(arg)),
        _getLabel(key)
    );
}
