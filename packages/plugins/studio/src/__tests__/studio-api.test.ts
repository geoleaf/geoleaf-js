/*!
 * @geoleaf-plugins/studio — the door: configuration, opening, closing, dictionaries
 * © 2026 Mattieu Pottier — MIT License
 */
import "fake-indexeddb/auto";

import { afterEach, describe, expect, it } from "vitest";

import { getPluginConfig } from "../config.js";
import langEn from "../lang/lang-en.js";
import langFr from "../lang/lang-fr.js";
import { buildPublicApi } from "../public-api.js";
import { endStudio } from "../studio-api.js";
import { createFakeInterface } from "@geoleaf/build-config/vitest/fake-interface.mjs";

/**
 * The page's namespace, reached without assuming the core's global declaration is loaded: the
 * suites are typechecked on their own, and `globalThis.GeoLeaf` alone is TS7017 there.
 */
const host = globalThis as { GeoLeaf?: unknown };
const previous = host.GeoLeaf;

/** Installs a partial namespace: only `Config.get` is read by the code under test. */
function withProfileBranch(branch: Record<string, unknown>): void {
    host.GeoLeaf = {
        UI: createFakeInterface().UI,
        Config: {
            get: (key: string, fallback: unknown) => (key === "modules.studio" ? branch : fallback),
        },
    };
}

afterEach(async () => {
    await endStudio();
    host.GeoLeaf = previous;
    document.body.replaceChildren();
});

describe("configuration", () => {
    it("falls back on the built-in defaults when the profile says nothing", () => {
        expect(getPluginConfig()).toMatchObject({ enabled: true, showButton: true });
    });

    it("lets the profile override a default, from the plugin's own branch", () => {
        withProfileBranch({ enabled: false });
        expect(getPluginConfig().enabled).toBe(false);
    });
});

describe("GeoLeaf.Studio", () => {
    it("stays closed when the profile switches the plugin off", async () => {
        withProfileBranch({ enabled: false });
        await expect(buildPublicApi().open()).resolves.toBe(false);
        expect(document.querySelector(".fake-interface .gl-studio")).toBeNull();
    });

    it("says so when the page has no interface to show it", async () => {
        host.GeoLeaf = {};
        await expect(buildPublicApi().open()).resolves.toBe(false);
    });

    it("opens one panel, however many times it is asked, and closes it", async () => {
        withProfileBranch({});
        const api = buildPublicApi();
        await expect(api.open()).resolves.toBe(true);
        await expect(api.open()).resolves.toBe(true);
        expect(document.querySelectorAll(".gl-studio")).toHaveLength(1);
        await api.close();
        expect(document.querySelector(".fake-interface .gl-studio")).toBeNull();
    });

    it("comes back as it was left, and starts anew once the application has ended it", async () => {
        withProfileBranch({});
        const api = buildPublicApi();
        await api.open();
        const studio = document.querySelector(".gl-studio");
        await api.close();
        await api.open();
        expect(document.querySelector(".gl-studio")).toBe(studio);
        await endStudio();
        await api.open();
        expect(document.querySelector(".gl-studio")).not.toBe(studio);
    });

    it("closing a studio never opened does nothing", async () => {
        await expect(buildPublicApi().close()).resolves.toBeUndefined();
    });
});

describe("dictionaries", () => {
    it("carry the same keys in every language", () => {
        expect(Object.keys(langEn).sort()).toEqual(Object.keys(langFr).sort());
    });
});
