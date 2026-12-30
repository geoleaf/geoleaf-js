/**
 * __PLUGIN_PKG__ — starter tests
 *
 * They hold what the scaffold actually does: the façade delegates, the configuration is read
 * from the plugin's own branch of the profile, and `enabled: false` switches the plugin off.
 * Replace them as the plugin grows — but keep the coverage threshold met: the two files the
 * measure excludes (`entry.ts`, `public-api.ts`) are not where the logic lives.
 */
import { afterEach, describe, expect, it } from "vitest";
/* <ui> */
import { createFakeInterface } from "@geoleaf/build-config/vitest/fake-interface.mjs";

import {
    destroy__PLUGIN_NAMESPACE__Panel,
    register__PLUGIN_NAMESPACE__Panel,
} from "../__PLUGIN_NAME__-api.js";
/* </ui> */
import { getPluginConfig } from "../config.js";
import { buildPublicApi } from "../public-api.js";
/* <i18n> */
import langEn from "../lang/lang-en.js";
import langFr from "../lang/lang-fr.js";
import { LANGS } from "../lang/index.js";
/* </i18n> */

/**
 * The page's namespace, reached without assuming the core's global declaration is loaded: the
 * suites are typechecked on their own, and `globalThis.GeoLeaf` alone is TS7017 there.
 */
const host = globalThis as { GeoLeaf?: unknown };
const previous = host.GeoLeaf;

/** Installs a partial namespace: the profile, and the interface when the plugin has one. */
function withProfileBranch(branch: Record<string, unknown>, UI?: object): void {
    host.GeoLeaf = {
        UI,
        Config: {
            get: (key: string, fallback: unknown) =>
                key === "modules.__PLUGIN_NAME__" ? branch : fallback,
        },
    };
}

afterEach(() => {
    host.GeoLeaf = previous;
    /* <ui> */
    document.body.replaceChildren();
    /* </ui> */
});

describe("__PLUGIN_PKG__ configuration", () => {
    it("falls back on the built-in defaults when the profile says nothing", () => {
        expect(getPluginConfig().enabled).toBe(true);
    });

    it("lets the profile override a default, from the plugin's own branch", () => {
        withProfileBranch({ enabled: false });
        expect(getPluginConfig().enabled).toBe(false);
    });
});

describe("__PLUGIN_PKG__ public API", () => {
    it("stays closed when the profile switches the plugin off", () => {
        withProfileBranch({ enabled: false });
        expect(buildPublicApi().open()).toBe(false);
    });

    it("opens when the plugin is enabled", () => {
        withProfileBranch({}, { openPane: () => true });
        expect(buildPublicApi().open()).toBe(true);
    });
});
/* <ui> */

describe("__PLUGIN_PKG__ panel", () => {
    afterEach(destroy__PLUGIN_NAMESPACE__Panel);
    const roots = () => document.querySelectorAll(".gl-__PLUGIN_NAME__");

    it("is shown by the interface, and built once however many times it is opened", () => {
        const { UI, holder } = createFakeInterface();
        withProfileBranch({}, UI);
        register__PLUGIN_NAMESPACE__Panel();
        const api = buildPublicApi();
        expect(api.open()).toBe(true);
        UI.closePane();
        expect(api.open()).toBe(true);
        expect(UI.getOpenPanel()).toBe("__PLUGIN_NAME__");
        expect(roots()).toHaveLength(1);
        expect(holder.contains(roots()[0] ?? null)).toBe(true);
    });

    it("says no on a page without an interface", () => {
        expect(buildPublicApi().open()).toBe(false);
        expect(roots()).toHaveLength(0);
    });

    it("leaves the page with its application", () => {
        const { UI } = createFakeInterface();
        withProfileBranch({}, UI);
        register__PLUGIN_NAMESPACE__Panel();
        buildPublicApi().open();
        destroy__PLUGIN_NAMESPACE__Panel();
        expect(roots()).toHaveLength(0);
    });
});
/* </ui> */
/* <i18n> */

describe("__PLUGIN_PKG__ dictionaries", () => {
    it("carry the same keys in every language", () => {
        expect(Object.keys(langEn).sort()).toEqual(Object.keys(langFr).sort());
    });

    it("are each reached by their language code", async () => {
        expect((await LANGS.fr()).default).toBe(langFr);
        expect((await LANGS.en()).default).toBe(langEn);
    });
});
/* </i18n> */
