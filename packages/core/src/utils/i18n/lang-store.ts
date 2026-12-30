/*!
 * GeoLeaf Core — i18n / Language store
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The language files this page has downloaded, and how one gets downloaded.
 *
 * Kept apart from `i18n.ts`, which decides WHICH language is displayed and resolves labels: this
 * module knows nothing of the configuration.
 */
import type { LangDict } from "../../lang/lang-fr.js";
import { Log } from "../log/index.js";

/**
 * One language file per language code, each behind its own `import()`:
 * `{ fr: () => import("./lang/lang-fr.js"), en: () => import("./lang/lang-en.js") }`.
 */
export type LangLoaders = Readonly<
    Record<string, () => Promise<{ readonly default: Readonly<LangDict> }>>
>;

/** Name → language code → table. `core` holds the core's own; a plugin's name, its labels. */
export const loadedLangs = new Map<string, Map<string, Readonly<LangDict>>>();

/** Downloads under way, by `name/codes`: two askers share one request. */
const _pending = new Map<string, Promise<string | null>>();

/** The language served when the one asked for has no file, or its file does not arrive. */
export const FALLBACK_LANG = "fr";

async function _fetchLang(name: string, loaders: LangLoaders, code: string): Promise<boolean> {
    const loader = loaders[code];
    if (!loader) return false;
    try {
        const file = await loader();
        const langs = loadedLangs.get(name) ?? new Map<string, Readonly<LangDict>>();
        loadedLangs.set(name, langs.set(code, file.default));
        return true;
    } catch (err) {
        Log.warn(`[GeoLeaf.I18n] The "${code}" labels of "${name}" could not be loaded:`, err);
        return false;
    }
}

/**
 * Makes the labels of `name` available in one language: the first of `codes` whose file arrives.
 *
 * A failed download is not kept: the next call tries again.
 *
 * @param name - `core`, or a plugin's name.
 * @param loaders - The language files of that name.
 * @param codes - The languages to try, in order. One without a file is passed over.
 * @returns The language that is there, `null` when none could be loaded.
 */
export function firstLang(
    name: string,
    loaders: LangLoaders,
    codes: readonly string[]
): Promise<string | null> {
    const [wanted] = codes;
    if (wanted !== undefined && loadedLangs.get(name)?.has(wanted)) return Promise.resolve(wanted);
    const id = `${name}/${codes.join()}`;
    const underWay = _pending.get(id);
    if (underWay) return underWay;
    const run = (async () => {
        for (const code of codes) {
            if (loadedLangs.get(name)?.has(code)) return code;
            if (await _fetchLang(name, loaders, code)) return code;
        }
        return null;
    })().finally(() => _pending.delete(id));
    _pending.set(id, run);
    return run;
}

/**
 * The languages to try for `code`: itself, then French, then the others. A sentence in another
 * language stays readable, a raw key does not — and without a network, the only file at hand may
 * be the one of the language displayed until now.
 *
 * @param loaders - The language files to choose from.
 * @param code - The language wanted.
 */
export function withFallbacks(loaders: LangLoaders, code: string): string[] {
    return [...new Set([code, FALLBACK_LANG, ...Object.keys(loaders)])];
}

/** Resolves once no language file is on its way — the ones asked for meanwhile included. */
export async function settleLangs(): Promise<void> {
    while (_pending.size > 0) await Promise.all(_pending.values());
}
