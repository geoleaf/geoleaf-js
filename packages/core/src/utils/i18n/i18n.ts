/*!
 * GeoLeaf Core — i18n
 * © 2026 Mattieu Pottier — MIT License
 *
 * Lightweight internationalisation — no external dependency.
 * Resolution order: profile labels override > active lang > French fallback > key.
 * One language file per language: the page downloads the one it displays ({@link loadLang}).
 * Template variables: {0}, {1}, ...
 * https://geoleaf.dev
 */
import type { LangDict } from "../../lang/lang-fr.js";
import { BOOT_SENTENCES } from "../../lang/boot/index.js";
import { CORE_LANGS } from "../../lang/index.js";
import { SHARED_WORDS } from "../../lang/shared-words.js";
import {
    FALLBACK_LANG,
    firstLang,
    loadedLangs,
    settleLangs,
    withFallbacks,
    type LangLoaders,
} from "./lang-store.js";
import { Config } from "../../kernel/config/geoleaf-config/config-core.js";

/**
 * Minimal view of the `Config.get` accessor (attached at boot by
 * `config-accessors.ts`, not declared on the bare `Config` singleton type).
 */
interface ConfigGetter {
    get?<T = unknown>(path: string, defaultValue?: T): T;
}
const ConfigGet = Config as unknown as ConfigGetter;

/** The name the core's own language files are stored under. */
const CORE = "core";

/** Every code the resolution accepts → the language it stands for. */
const LANGS: ReadonlyMap<string, string> = new Map([
    ["fr", "fr"],
    ["en", "en"],
    ["es", "es"],
    ["pt", "pt"],
    ["it", "it"],
    ["de", "de"],
    ["al", "de"], // "al" = Allemand (French shorthand for German)
]);

let _code: string = FALLBACK_LANG;
/** A language whose core file did not arrive → the one the page is displayed in instead. */
const _standIns = new Map<string, string>();
let _overrides: LangDict = {};
/** Set by the boot's {@link initI18n} only: before it, every read resolves live. */
let _initialized = false;
/** Set by the first {@link loadLang}: a plugin declared after it downloads its file at once. */
let _isLoading = false;

/** Plugin → its language files ({@link registerLang}). */
const _pluginLangs = new Map<string, LangLoaders>();
/** Label key → the key that carries its text: the core's table, then those of the plugins. */
const _sharedWords = new Map<string, string>(Object.entries(SHARED_WORDS));
/** Namespace → { lang → dict }: the tables handed over whole ({@link registerDict}). */
const _pluginDicts: Record<string, Record<string, LangDict>> = {};
let _pluginActive: LangDict = {};
let _pluginFr: LangDict = {};

/**
 * Returns the active language code (`"fr"`, `"en"`, …).
 *
 * Resolution order: `?lang=` → `localStorage['gl-lang']` → `ui.language` → `"fr"`. The code
 * is the one the labels are looked up with, never derived a second time, so the code and the
 * labels cannot drift apart.
 *
 * Before the boot's {@link initI18n}, the code follows the live configuration, like
 * {@link getLabel}: it answers what a label asked for right now would be written in.
 * After it, the code is the one the boot fixed for the page.
 *
 * Exposed on `GeoLeaf.I18n` because the code was computed internally and never published:
 * consumers that need to format a number or a date in the profile's language had no way
 * to ask, and hard-coded `"fr-FR"` instead.
 */
export function getActiveLang(): string {
    if (!_initialized) _resolve();
    return _code;
}

/** A plugin's French file, or the only one that arrived when neither it nor the language did. */
function _fallbackFile(name: string): LangDict | undefined {
    const files = loadedLangs.get(name);
    return files?.get(FALLBACK_LANG) ?? files?.values().next().value;
}

/** Merges the plugins' tables: a downloaded file wins over the table its host registered. */
function _rebuildPluginFlat(): void {
    _pluginActive = {};
    _pluginFr = {};
    for (const dict of Object.values(_pluginDicts)) {
        Object.assign(_pluginActive, dict[_code]);
        Object.assign(_pluginFr, dict[FALLBACK_LANG]);
    }
    for (const name of _pluginLangs.keys()) {
        Object.assign(_pluginActive, loadedLangs.get(name)?.get(_code));
        Object.assign(_pluginFr, _fallbackFile(name));
    }
}

/** localStorage key holding the user's standing language choice (`language-switcher`). */
export const LANG_STORAGE_KEY = "gl-lang";

/**
 * Reads the persisted language, or `null`.
 *
 * ⚠️ The `try/catch` is not defensive decoration: every label resolved before the boot,
 * and the boot's own `initI18n()`, go through here, so an exception takes the whole boot
 * down. Storage access throws outright in private browsing on some engines — the only
 * acceptable outcome is a silent fall-through to the configured language.
 */
function _readStoredLang(): string | null {
    try {
        return localStorage.getItem(LANG_STORAGE_KEY)?.toLowerCase() || null;
    } catch {
        return null;
    }
}

/**
 * Resolves the language and the profile's label overrides from the current state, and
 * rebuilds the plugin table accordingly. Writes nothing outside this module.
 *
 * Order: `?lang=` → `localStorage['gl-lang']` → `ui.language` → `"fr"`.
 */
function _resolve(): void {
    const urlLang =
        typeof location === "undefined"
            ? null
            : (new URLSearchParams(location.search).get("lang")?.toLowerCase() ?? null);
    // `ui.language` is a profile's: a number or an object there has no `toLowerCase`.
    const declared: unknown = ConfigGet.get?.("ui.language", "fr");
    const configCode =
        typeof declared === "string" && declared !== "" ? declared.toLowerCase() : "fr";
    // The URL parameter stays on TOP on purpose: a shared link must render the same for
    // its recipient as for its author. Were the stored preference to win, the same URL
    // would show a different language per visitor — the link would stop being a
    // reproducible reference.
    const code = urlLang ?? _readStoredLang() ?? configCode;
    const lang = LANGS.get(code) ?? FALLBACK_LANG;
    _code = _standIns.get(lang) ?? lang;
    _overrides = (ConfigGet.get?.<LangDict>("labels", {}) as LangDict) ?? {};
    _rebuildPluginFlat();
}

/** Loads `code` for every plugin declared by its language files. */
async function _loadPlugins(code: string): Promise<void> {
    await Promise.all(
        [..._pluginLangs].map(([name, langs]) => firstLang(name, langs, withFallbacks(langs, code)))
    );
}

/**
 * Downloads the labels of the language displayed — the core's, and those of every plugin declared
 * with {@link registerLang} — and resolves once they can be read.
 *
 * The boot awaits it twice: before the `beforeBoot` hook, which may show a sign-in window, and
 * after it, since the hook may change the language. The second call costs nothing when it did not.
 * A plugin that speaks before the boot (a session that expires while the profile loads) awaits it
 * too, through `GeoLeaf.I18n.loadLang()`.
 *
 * A language whose core file does not arrive gives way to French, then to whichever can be loaded:
 * the WHOLE page is then in that language, which {@link getActiveLang} and `<html lang>` say. It is
 * what opens the application offline on a link that asks for another language than the one kept.
 *
 * @returns `false` when not one label of the core could be loaded, in any language.
 */
export async function loadLang(): Promise<boolean> {
    if (!_initialized) _resolve();
    _isLoading = true;
    const code = _code;
    const [served] = await Promise.all([
        firstLang(CORE, CORE_LANGS, withFallbacks(CORE_LANGS, code)),
        _loadPlugins(code),
    ]);
    if (served !== null && served !== code) {
        _standIns.set(code, served);
        if (_code === code) _code = served;
        await _loadPlugins(served);
    }
    await settleLangs();
    _rebuildPluginFlat();
    return served !== null;
}

/**
 * Downloads another language than the one displayed, for a page about to reload in it. Nothing on
 * screen changes.
 *
 * @param code - The language to come. One the core does not have is not refused: the reload falls
 *   back to French, as it does for any link that asks for it.
 * @returns `false` when the core's file does not arrive — without a network, a language this device
 *   never displayed: reloading would bring the page back in the former language.
 */
export async function prepareLang(code: string): Promise<boolean> {
    const lang = LANGS.get(code);
    if (lang === undefined) return true;
    const [served] = await Promise.all([
        firstLang(CORE, CORE_LANGS, [lang]),
        ...[..._pluginLangs].map(([name, langs]) => firstLang(name, langs, [lang])),
    ]);
    return served !== null;
}

/**
 * Fixes the page's language. Called by the boot (`SharedModule`), once the configuration,
 * the profile and the `beforeBoot` hook have all run — the first moment the configuration
 * is complete.
 *
 * From here on the language no longer follows the configuration: changing it means a
 * reload, which is what the language switcher does. Before this call, labels already
 * resolve, but from the live configuration and without fixing anything — see {@link getLabel}.
 *
 * Also publishes the resolved language to `<html lang>`, unless `ui.syncDocumentLang` is
 * `false` — see {@link _syncDocumentLang}. The map's own root is {@link publishMapLang}'s.
 */
export function initI18n(): void {
    _resolve();
    _initialized = true;
    _syncDocumentLang();
}

/**
 * Says the map's language on the map's container: `lang` on the element the map was built in,
 * whatever `ui.syncDocumentLang` says.
 *
 * The container is the map's own element, unlike `<html>`. Embedded with the opt-out, it was the
 * only place that could say the map's language, and nothing did: a German map inside a French
 * page was read with French phonetics (WCAG 3.1.2). In the standalone application it carries the
 * same value as `<html>`.
 *
 * Called by the boot once the map exists (`core-map`). That module and `shared`, which runs
 * {@link initI18n}, both depend on `config` alone, so either may come first. By then the
 * configuration is complete (configuration, profile, `beforeBoot`), so the language read here is
 * the one {@link initI18n} fixes, whichever runs first.
 *
 * @param mapRoot - The map's container element.
 */
export function publishMapLang(mapRoot: HTMLElement): void {
    mapRoot.setAttribute("lang", getActiveLang());
}

/**
 * Publishes the resolved language to `<html lang>`, unless `ui.syncDocumentLang` is `false`.
 *
 * The deployed application shipped `<html lang="en">` hard-coded while serving six languages,
 * so a screen reader announced French content with English phonetics on every profile — and
 * the attribute was *wrong* for five of the six, including the default. It is set here, in the
 * function that RESOLVES the language, rather than in the app: any other site would be a second
 * source of truth for the same fact, free to drift from `?lang=` and from the stored preference.
 *
 * ⚠️ The value comes from {@link getActiveLang}, never from the resolution `code` above. `code`
 * can legitimately be `"al"` — a French shorthand for German that {@link LANGS} accepts — and
 * `al` is not a language subtag: writing it into `lang=` would produce an attribute no user
 * agent can interpret, which is worse than the hard-coded one it replaces. `getActiveLang()`
 * resolves the alias and yields the canonical `"de"`.
 *
 * 🛑 `ui.syncDocumentLang: false` opts OUT, and the reason it exists is that `<html lang>` is a
 * PAGE-WIDE attribute the map does not always own. Embedded in a host that sets it for its own
 * session, a map mounted in a form would rewrite the locale of everything around it. The opt-out
 * suppresses only the write: the language still resolves normally, so `getActiveLang()` and every
 * label are unaffected. Default `true` — the standalone application keeps the behaviour above.
 *
 * 🛑 {@link initI18n} is the ONLY writer, and that is the other half of the opt-out. A label
 * resolved before the boot (at a module's import, by a plugin) used to publish the attribute
 * too. At that moment neither the host's `Config.set` nor the profile had run, so the opt-out
 * was read at its default and the page's attribute was rewritten before the host could say
 * `false`. A write that happens before the configuration is complete cannot honour a key
 * of that configuration.
 */
function _syncDocumentLang(): void {
    if (typeof document === "undefined") return;
    if (ConfigGet.get?.<boolean>("ui.syncDocumentLang", true) === false) return;
    document.documentElement.lang = getActiveLang();
}

/**
 * Declares a plugin's language files, of which the page downloads the one it displays.
 *
 * Declared before the boot, the file is downloaded by the boot, which waits for it. Declared
 * after — a plugin loaded on demand —, it is downloaded at once, and `GeoLeaf.plugins.load()`
 * waits for it: a plugin has its labels by the time its first action reaches it.
 *
 * A language without a file falls back to French, so `fr` is the one that must be there.
 *
 * @param name - The plugin's name, e.g. `"print"`.
 * @param langs - Language code → the `import()` of its file, whose default export is a flat table.
 * @param sharedWords - Label key → the key that carries its text, for a word the plugin does not
 *   write itself: `{ "print.modal.close": "common.close" }`. A core key keeps its own text.
 * @returns Resolves once the labels can be read; at once before the boot, which waits for them.
 * @example
 * GeoLeaf.I18n.registerLang("print", {
 *     fr: () => import("./lang/lang-fr.js"),
 *     en: () => import("./lang/lang-en.js"),
 * });
 */
export async function registerLang(
    name: string,
    langs: LangLoaders,
    sharedWords: Readonly<Record<string, string>> = {}
): Promise<void> {
    _pluginLangs.set(name, langs);
    for (const [key, word] of Object.entries(sharedWords)) {
        if (!(key in SHARED_WORDS)) _sharedWords.set(key, word);
    }
    if (!_isLoading) return;
    await firstLang(name, langs, withFallbacks(langs, getActiveLang()));
    _rebuildPluginFlat();
}

/**
 * Registers a plugin i18n dictionary, every language at once. Must be called before
 * `GeoLeaf.boot()`. A plugin that ships several languages rather declares them with
 * {@link registerLang}, which downloads one.
 * Keys are namespaced (e.g. `"print.toolbar.button"`) and merged into the
 * resolution table without overwriting core keys.
 *
 * @param namespace - Plugin identifier used for deduplication (e.g. `"print"`).
 * @param dictsByLang - Map of language code → `LangDict` (keys: `"fr"`, `"en"`, …).
 */
export function registerDict(namespace: string, dictsByLang: Record<string, LangDict>): void {
    _pluginDicts[namespace] = dictsByLang;
    _rebuildPluginFlat();
}

/** The core's table in `code`, empty until its file is there. */
function _core(code: string): Readonly<LangDict> {
    return loadedLangs.get(CORE)?.get(code) ?? {};
}

/** The text written under `key` itself: the language displayed, then French. */
function _lookup(key: string): string | undefined {
    return (
        _core(_code)[key] ??
        _pluginActive[key] ??
        _core(FALLBACK_LANG)[key] ??
        _pluginFr[key] ??
        BOOT_SENTENCES[_code]?.[key]
    );
}

/**
 * Returns the localised label for `key`, optionally interpolating positional args.
 * Resolution order: profile overrides → active lang (core + plugins) → French (core + plugins) →
 * the same for the word it shares, when its text is written under another key → key.
 *
 * Before the boot's {@link initI18n}, each call resolves the language from the live
 * configuration, and fixes and writes nothing. A host's `Config.set` made in the meantime is
 * read by the next label. Until {@link loadLang} has resolved, only the boot sentences and the
 * dictionaries registered whole are known: any other key comes back as is. A string meant to follow the profile's language must therefore be
 * resolved when its control is built, never when its module is imported.
 *
 * @example getLabel("toast.geoloc.position_found")
 * @example getLabel("toast.geoloc.error_timeout", "timeout")
 */
export function getLabel(key: string, ...args: string[]): string {
    if (!_initialized) _resolve();
    const shared = _sharedWords.get(key);
    // The profile's own words first, whether it rewords this label or the word it shares.
    let label: string =
        _overrides[key] ??
        (shared === undefined ? undefined : _overrides[shared]) ??
        _lookup(key) ??
        (shared === undefined ? undefined : _lookup(shared)) ??
        key;
    for (const [i, arg] of args.entries()) {
        label = label.replace(`{${i}}`, arg);
    }
    return label;
}

/** The key of a counted label's form, or `null` when the count takes the label itself. */
function _countForm(key: string, count: number): string | null {
    if (count !== 0 && count !== 1) return null;
    const form = `${key}${count === 0 ? "_zero" : "_one"}`;
    if (_overrides[form] !== undefined) return form;
    // Reworded by the profile, the label holds for every count: a form the profile does not
    // know of must not bring the built-in wording back.
    if (_overrides[key] !== undefined) return null;
    return _core(_code)[form] !== undefined ? form : null;
}

/**
 * The label of a count, in the form that agrees with it: `<key>_zero` for none, `<key>_one` for
 * one, `key` for the rest — and `key` too when the form does not exist. Every form takes the
 * same positional arguments.
 *
 * A profile that rewords `key` through `labels` rewords every count; it may reword one form alone.
 *
 * @param key - The label, worded for several.
 * @param count - How many: picks the form, and is not interpolated.
 * @param args - The positional values, the written count included.
 * @returns The localised label.
 * @example getCountLabel("toast.theme.applied", 1, "Relief", "1")
 */
export function getCountLabel(key: string, count: number, ...args: string[]): string {
    if (!_initialized) _resolve();
    return getLabel(_countForm(key, count) ?? key, ...args);
}

/**
 * Plugin/consumer seam mounted as `GeoLeaf.I18n.t`. Resolves `key`, returning the
 * provided `fallback` (or the key itself) when no dictionary defines it.
 *
 * Distinct from {@link getLabel}, whose extra positional args are interpolation
 * values: the `t(key, fallback)` contract (documented by the field renderer and
 * consumed by feature-info) treats the second argument as a fallback string.
 * Output is byte-identical to the previous inline fallbacks when no dict is
 * registered; a registered dict now actually resolves the key (RM-P2 #7 — the
 * `.t` seam was never mounted, so consumers always fell back).
 */
export function t(key: string, fallback?: string): string {
    const resolved = getLabel(key);
    return resolved === key ? (fallback ?? key) : resolved;
}
