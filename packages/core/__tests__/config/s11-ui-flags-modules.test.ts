/**
 * Config-contract Phase C / C2 — B3 ui.json: ui.* flags read OUTSIDE app/init.ts.
 *
 *  - showBaseLayerControls → createBaseLayerControlsUI gates #gl-left-panel via
 *    _computeShowControls (basemaps/ui.ts-176).
 *  - ui.language → initI18n reads Config.get("ui.language","fr") and selects the
 *    active dictionary (i18n.ts).
 *
 * Consumers: basemaps/ui.ts, utils/i18n/i18n.ts. Inventory B3.
 */

import { vi, describe, it, expect, beforeEach, afterEach } from "vitest";
import { createBaseLayerControlsUI } from "../../src/kernel/basemaps/ui.js";
import { initI18n, getLabel } from "../../src/utils/i18n/i18n.js";
import { Config } from "../../src/kernel/config/geoleaf-config/config-core.js";
import frenchTable from "../../src/lang/lang-fr.js";
import englishTable from "../../src/lang/lang-en.js";

// ── showBaseLayerControls ─────────────────────────────────────────────────────
describe("config B3 — ui.showBaseLayerControls (basemaps/ui.ts)", () => {
    beforeEach(() => {
        vi.useFakeTimers(); // createBaseLayerControlsUI schedules a deferred refreshUI
        document.body.innerHTML = '<div id="geoleaf-map"></div>';
    });
    afterEach(() => {
        vi.useRealTimers();
    });

    it("false → left panel is not present", () => {
        createBaseLayerControlsUI({ ui: { showBaseLayerControls: false }, basemaps: {} });
        expect(document.getElementById("gl-left-panel")).toBeNull();
    });
    it("true → left panel is created", () => {
        createBaseLayerControlsUI({ ui: { showBaseLayerControls: true }, basemaps: {} });
        expect(document.getElementById("gl-left-panel")).not.toBeNull();
    });
    it("absent flag (ui present) → controls shown", () => {
        createBaseLayerControlsUI({ ui: {}, basemaps: {} });
        expect(document.getElementById("gl-left-panel")).not.toBeNull();
    });
});

// ── ui.language ───────────────────────────────────────────────────────────────
describe("config B3 — ui.language (i18n.ts initI18n)", () => {
    let origGet: typeof Config.get;
    beforeEach(() => {
        origGet = Config.get;
    });
    afterEach(() => {
        Config.get = origGet;
    });

    function setLangAndInit(lang: string) {
        Config.get = ((key: string, dflt?: unknown) =>
            key === "ui.language" ? lang : key === "labels" ? {} : dflt) as typeof Config.get;
        initI18n();
    }

    // A flat key whose string value differs between the bundled fr and en dicts.
    const langFr: Record<string, string> = frenchTable;
    const langEn: Record<string, string> = englishTable;
    const DIFF_KEY = Object.keys(langFr).find(
        (k) =>
            typeof langFr[k] === "string" &&
            typeof langEn[k] === "string" &&
            langFr[k] !== langEn[k]
    );

    it("the bundled fr/en dictionaries expose a differing key (sanity)", () => {
        expect(DIFF_KEY).toBeTruthy();
    });

    it("ui.language selects the active dictionary (fr vs en)", () => {
        setLangAndInit("fr");
        const fr = getLabel(DIFF_KEY as string);
        setLangAndInit("en");
        const en = getLabel(DIFF_KEY as string);
        expect(fr).toBe(langFr[DIFF_KEY as string]);
        expect(en).toBe(langEn[DIFF_KEY as string]);
        expect(fr).not.toBe(en);
    });

    it("absent ui.language → defaults to fr", () => {
        Config.get = ((key: string, dflt?: unknown) =>
            key === "labels" ? {} : dflt) as typeof Config.get; // ui.language → dflt "fr"
        initI18n();
        expect(getLabel(DIFF_KEY as string)).toBe(langFr[DIFF_KEY as string]);
    });
});
