/*!
 * GeoLeaf — the ambient namespace refuses a name no facade carries.
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 *
 * @description
 * Every facade of the ambient `GeoLeaf` namespace names its members: none ends with a
 * `[key: string]: unknown` tail any more. A tail made any name a member, typed `unknown`, so a
 * misspelled call compiled as a property read and failed only when run.
 *
 * Each `@ts-expect-error` below sits on a name its facade does not carry. The day a tail comes
 * back on one of them, the directive has nothing left to expect — which is an error too, and
 * this file stops compiling. The calls next to them are real members, read the way an
 * integrator reads them.
 *
 * Compiled, never run: nothing imports it, so `rollup.consumer.mjs` (input = `entry.ts` alone)
 * does not bundle it and the `size:consumer` measure is untouched.
 */

import "@geoleaf/core";

type Ns = NonNullable<typeof GeoLeaf>;

/** Real members, with the types their facades return. */
export function realMembers(ns: Ns): void {
    const lang: string | undefined = ns.I18n?.getActiveLang?.();
    const profileId: string | null | undefined = ns.Config?.getActiveProfileId();
    const loaded: Promise<void> | undefined = ns.plugins?.load?.("table");
    const text: string | undefined = ns.Security?.stripHtml?.("<b>x</b>");
    ns.GeoJSON?.showLayer?.("layer");
    ns.Notifications?.success?.("saved");
    ns.Legend?.showLoadingOverlay();
    void [lang, profileId, loaded, text];
}

/** A name no facade carries is a compile error, on every namespace that had a tail. */
export function misspelled(ns: Ns): void {
    // @ts-expect-error — `Config.getActiveProfileID` is not a member (`getActiveProfileId` is)
    void ns.Config?.getActiveProfileID;
    // @ts-expect-error — `Utils.debounced` is not a member (`debounce` is)
    void ns.Utils?.debounced;
    // @ts-expect-error — `DOMSecurity.setSafeHtml` is not a member (`setSafeHTML` is)
    void ns.DOMSecurity?.setSafeHtml;
    // @ts-expect-error — `Security.sanitize` is not a member (`sanitizeHTML` is)
    void ns.Security?.sanitize;
    // @ts-expect-error — `Legend.hide` is not a member (`hideLegend` is)
    void ns.Legend?.hide;
    // @ts-expect-error — `Taxonomy.resolveLabel` is not a member
    void ns.Taxonomy?.resolveLabel;
    // @ts-expect-error — `Core.getMaps` is not a member (`listMaps` is)
    void ns.Core?.getMaps;
    // @ts-expect-error — `plugins.loadPlugin` is not a member (`load` is)
    void ns.plugins?.loadPlugin;
    // @ts-expect-error — `I18n.getLang` is not a member (`getActiveLang` is)
    void ns.I18n?.getLang;
    // @ts-expect-error — `GeoJSON.addData` is not a member (`Layers.setData` replaces it)
    void ns.GeoJSON?.addData;
    // @ts-expect-error — `Notifications.warn` is not a member (`warning` is)
    void ns.Notifications?.warn;
    // @ts-expect-error — `ThemeSelector.setCurrentTheme` is not a member (`setTheme` is)
    void ns.ThemeSelector?.setCurrentTheme;
    // @ts-expect-error — `Storage.DB.open` is not a member (`init` is)
    void ns.Storage?.DB?.open;
}
