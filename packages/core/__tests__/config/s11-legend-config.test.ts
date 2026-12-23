/**
 * Config-contract Phase C / B7 — config/plugins/legend.json: modules.legend.*
 *
 * Legend reads `modules.legend` via `getLegendConfig()` at init
 * (capabilities/legend/config.ts + public-api.ts) and folds
 * {title, collapsedByDefault, position} into its private `_options`, later handed
 * to `_LegendControl.create(_options)`. We observe `_options` by stubbing that
 * control factory and driving init() + _rebuildDisplay() with a minimal 1-layer
 * profile.
 *
 * S10 F2 — migrated from ui.json `legendConfig` (B3). The config is now LIVE
 * (décision option B): title/position/collapsedByDefault are actually read
 * (previously overwritten by hardcoded lifecycle options). `getLegendConfig` reads
 * `Config.get("modules.legend")` from config-primitives — mocked here (the config-core
 * guard `_initSubModules` would otherwise reset ConfigStore), mirroring
 * filter-config.test.ts. The global `GeoLeaf.Config` stub (installConfig) only
 * satisfies legend-api's `typeof Config.get === "function"` guard + getActiveProfile.
 */

import { vi, describe, it, expect, afterEach } from "vitest";
import {
    installConfig,
    resetConfig,
    makeFakeMap,
    REFERENCE_MODULE_LEGEND,
} from "./_helpers/config-harness.js";

const { configGet } = vi.hoisted(() => ({ configGet: vi.fn() }));
vi.mock("../../src/kernel/config/config-primitives.js", () => ({
    Config: { get: (...a: unknown[]) => configGet(...a) },
}));

const { Legend } = await import("../../src/capabilities/legend/public-api.js");

/** The options object the legend hands to `_LegendControl.create`, as these cases read it. */
type LegendControlOptions = { title?: string; collapsed?: boolean; position?: string };

/** Local view of the global GeoLeaf namespace, which `installConfig` creates. */
type GeoLeafView = {
    GeoLeaf?: { Config?: { getActiveProfile?: unknown }; _LegendControl?: unknown };
};

/** Return `v`, throwing when it is absent — as the property read that follows did in JS. */
function present<T>(v: T | null | undefined): T {
    if (v === undefined || v === null) throw new TypeError("expected a value, got " + String(v));
    return v;
}

/**
 * Drive Legend with the given modules.legend block and return the options object
 * passed to `_LegendControl.create`. The factory returns null so `_control` stays
 * null (the `if (_control) return` guard never trips) and creation is re-callable.
 */
function resolveLegendOptions(legendBlock: object) {
    const create = vi.fn<(options: LegendControlOptions) => null>(() => null);
    configGet.mockImplementation((path, dflt) =>
        path === "modules.legend" ? (legendBlock ?? {}) : dflt
    );
    installConfig({}); // installs global GeoLeaf.Config.get (legend-api's function guard)
    const g = globalThis as GeoLeafView;
    // Minimal active profile: one layer so _rebuildDisplay reaches the control factory.
    present(present(g.GeoLeaf).Config).getActiveProfile = () => ({
        id: "ref",
        layers: [{ id: "l1" }],
    });
    present(g.GeoLeaf)._LegendControl = { create };

    Legend.init(makeFakeMap());
    Legend._rebuildDisplay();
    return create.mock.calls[0]?.[0];
}

describe("config B7 — modules.legend (public-api.ts)", () => {
    afterEach(() => {
        configGet.mockReset();
        resetConfig();
        const g = globalThis as GeoLeafView;
        if (g.GeoLeaf) {
            if (g.GeoLeaf.Config) delete g.GeoLeaf.Config.getActiveProfile;
            delete g.GeoLeaf._LegendControl;
        }
    });

    // ── modules.legend.title → control title ──────────────────────────────────
    describe("modules.legend.title", () => {
        it("title → control title (réveillé)", () => {
            expect(present(resolveLegendOptions({ title: "Légende" })).title).toBe("Légende");
        });
        it("absent → défaut localisé (ex-'Legend', B.24/B.38)", () => {
            // Pinned the ENGLISH string "Legend", served to all six
            // languages in a French interface. The default now comes from
            // `ui.legend.title`; i18n not being initialised here, the
            // dictionary falls back to fr.
            expect(present(resolveLegendOptions({})).title).toBe("Légende");
        });
    });

    // ── modules.legend.collapsedByDefault → control.collapsed ─────────────────
    describe("modules.legend.collapsedByDefault", () => {
        it("true → collapsed === true (réveillé)", () => {
            expect(present(resolveLegendOptions({ collapsedByDefault: true })).collapsed).toBe(
                true
            );
        });
        it("absent → default false", () => {
            expect(present(resolveLegendOptions({})).collapsed).toBe(false);
        });
    });

    // ── modules.legend.position → control position ────────────────────────────
    describe("modules.legend.position", () => {
        it("position → control position (réveillé)", () => {
            expect(present(resolveLegendOptions({ position: "topright" })).position).toBe(
                "topright"
            );
        });
        it("absent → default 'bottomleft'", () => {
            expect(present(resolveLegendOptions({})).position).toBe("bottomleft");
        });
    });

    // ── reference fixture resolves end-to-end ─────────────────────────────────
    it("reference fixture modules.legend resolves end-to-end (config réveillée)", () => {
        const opts = resolveLegendOptions(REFERENCE_MODULE_LEGEND);
        expect(opts).toMatchObject({ title: "Légende", collapsed: true, position: "topright" });
    });
});
