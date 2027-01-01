/**
 * @geoleaf-plugins/table — public surface of `buildPublicApi()`.
 *
 * 🛑 **This file is this surface's ONLY net, and that is a measured property.**
 * `Table` is not in `EXPECTED_FACADE_KEYS` (`scripts/lib/namespace-surface.mjs`)
 * — it is a plugin, absent from a core boot, so the post-boot golden master
 * does not see it. And `CONSUMER-CONTRACT/CC-03`, which could read it,
 * derives its perimeter from a manifest living OUTSIDE this repo: on a clone
 * without `GEOLEAF_CONSUMERS` it skips with exit 0.
 *
 * ⚠️ It only asserted `api.open` — a member could vanish with nothing turning
 * red. The list below is written by HAND, deliberately: it is not a snapshot,
 * so `vitest -u` cannot rubber-stamp a surface regression.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

import { createFakeInterface } from "@geoleaf/build-config/vitest/fake-interface.mjs";
import { buildPublicApi } from "../public-api.js";
import { Table } from "../table-api.js";
import { tableState } from "../table-state.js";
import { resetGeoLeaf, setGeoLeaf } from "./_helpers/geoleaf-global.js";

/** The 15 published members. Removing a line here is an act, not a side effect. */
const EXPECTED_MEMBERS = [
    "show",
    "hide",
    "toggle",
    "open",
    "isOpen",
    "setLayer",
    "refresh",
    "sortByField",
    "setSelection",
    "getSelectedIds",
    "clearSelection",
    "zoomToSelection",
    "highlightSelection",
    "exportSelection",
    "exportLayer",
    "exportRows",
] as const;

beforeEach(() => {
    resetGeoLeaf();
    setGeoLeaf({ UI: createFakeInterface().UI });
    Table.init({ map: { on: vi.fn(), off: vi.fn(), fire: vi.fn() } });
});

afterEach(() => {
    document.body.replaceChildren();
    resetGeoLeaf();
    tableState._container = null;
    tableState._isVisible = false;
    tableState._map = null;
});

describe("before the panel was ever built", () => {
    const map = { on: vi.fn(), off: vi.fn() };

    /** The table as a page that never pressed its button holds it. */
    function neverOpened(extra: object = {}): ReturnType<typeof buildPublicApi> {
        Table.destroy();
        setGeoLeaf({ UI: createFakeInterface().UI, Core: { getMap: () => map }, ...extra });
        return buildPublicApi();
    }

    it.each(["show", "open", "toggle"] as const)("%s() builds the panel and shows it", (name) => {
        const api = neverOpened();
        expect(tableState._container).toBeNull();
        api[name]();
        expect(tableState._container).not.toBeNull();
        expect(api.isOpen()).toBe(true);
    });

    it("hide() builds nothing", () => {
        neverOpened().hide();
        expect(tableState._container).toBeNull();
    });

    it("show() before the map exists shows nothing, and does not throw", () => {
        const api = neverOpened({ Core: { getMap: () => null } });
        expect(() => api.show()).not.toThrow();
        expect(api.isOpen()).toBe(false);
    });
});

describe("@geoleaf-plugins/table public API", () => {
    it("expose exactement les membres documentés, tous appelables", () => {
        const api = buildPublicApi();

        expect(Object.keys(api).sort()).toEqual([...EXPECTED_MEMBERS].sort());
        for (const name of EXPECTED_MEMBERS) {
            expect(typeof api[name], `\`${name}\` doit rester une fonction`).toBe("function");
        }
    });

    it("isOpen() suit show() et hide()", () => {
        const api = buildPublicApi();

        expect(api.isOpen()).toBe(false);
        api.show();
        expect(api.isOpen()).toBe(true);
        api.hide();
        expect(api.isOpen()).toBe(false);
    });

    it("🛑 isOpen() rend le contournement possible — `open()` BASCULE", () => {
        const api = buildPublicApi();

        // The defect itself, exercised rather than cited: two `open()` calls close again.
        api.open();
        expect(api.isOpen()).toBe(true);
        api.open();
        expect(api.isOpen(), "`open()` est un alias de `toggle()`").toBe(false);

        // The workaround `isOpen()` makes possible, which did not exist before it.
        if (!api.isOpen()) api.open();
        if (!api.isOpen()) api.open();
        expect(api.isOpen()).toBe(true);
    });
});
