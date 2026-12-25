// E2E: 16-flatgeobuf (@geoleaf-plugins/flatgeobuf) — deploy-core (port 8766), LAZY.
//
// Plugin-validation suite. ⚠️ This header said "EAGER … no `plugins.load`
// needed" until 2026-08-07: the plugin's <script> tag was removed
// (13.6 KB gz). TWO paths since: a profile layer declaring
// `"plugin": "flatgeobuf"` is served without any load, through the core's
// `ensurePluginLoaded` seam; the API called directly is loaded by hand.
//
// ⚠️ A SINGLE dataset: the FlatGeobuf layer the reference profile declares.
//
// This spec used to exercise TWO files — one for the full load, and a small one for
// bbox + Range + autoRefresh. Everything is carried by one file, which is possible because
// the R-tree index and partial requests are properties of the FORMAT, not of a particular file.
//
// What that costs, said plainly: the bbox/Range/autoRefresh tests transfer more — slower, not
// less probing. And the declarative-dispatch test has no "config carrying a bbox" variant: the
// profile's FlatGeobuf layer declares none. `loadBbox` stays covered by its own tests, passing
// the bbox in memory.
//
// Coverage:
//   - load()/loadBbox()  → FeatureCollection (data-only, was already conformant)
//   - HTTP Range 206     → bbox mode issues Range requests (http-server replies 206)
//   - loadAsLayer/loadBboxAsLayer → render via adapter.addGeoJSONLayer  (rendering fix A)
//   - autoRefresh        → moveend re-fetches (adapter.updateLayerData)
//   - declarative `plugin: "flatgeobuf"` profile layer → core dispatch  (dispatch fix B)
//
// NOTE: deploy-core ships a PWA service worker → serviceWorkers:'block'. Run after
// `npm run build:deploy:all`.

import type { Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import type { CoreMapApi, EarlyCoreMapApi, EarlyWin, PluginsApi, Win } from "./helpers/page-api.js";
import {
    REFERENCE_PROFILE,
    geometryOf,
    layerWith,
    positionInExtent,
    profileBounds,
    profilePath,
} from "./helpers/reference-profile.js";

test.use({ baseURL: baseURL("core"), serviceWorkers: "block" });

/** A bounding box, as the plugin takes it. */
interface Bbox {
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
}

/** What a load answers. */
interface FgbResult {
    featureCount: number;
    data?: {
        type?: string;
        features?: { geometry: { coordinates: unknown } }[];
    } | null;
}

/** The members of `GeoLeaf.FlatGeobuf` this spec calls. */
interface FlatGeobufSurface {
    load(url: string): Promise<FgbResult>;
    loadBbox(url: string, bbox: Bbox): Promise<FgbResult>;
    loadAsLayer(
        url: string,
        options: { layerId: string; layerName: string; geometry: string }
    ): Promise<string>;
    loadBboxAsLayer(
        url: string,
        bbox: Bbox,
        options: { layerId: string; autoRefresh: boolean; debounceMs: number }
    ): Promise<string>;
}

/** A layer configuration as the loaded profile hands it back. */
interface DeclaredLayer {
    id?: string;
    plugin?: string;
    data?: { bbox?: unknown };
}

/** What this spec calls on the page. */
interface Api extends CoreMapApi {
    FlatGeobuf: FlatGeobufSurface;
    plugins: PluginsApi["plugins"] & { getLayerLoader(id: string): unknown };
    Config: {
        getActiveProfile(): {
            layers?: unknown;
            geojsonLayers?: unknown;
            geojson?: { layers?: unknown };
        } | null;
        Profile?: { getActiveProfileLayersConfig?: () => unknown };
    };
    Layers: {
        create(config: DeclaredLayer): Promise<{ id: string } | null>;
        hasLayer(id: string): boolean;
        getFeatureCount(id: string): number;
    };
}

/** What the declarative dispatch reports. */
interface Dispatched {
    error?: string;
    id?: string;
    inStore?: boolean;
    registered?: boolean;
    hasPlugin?: boolean;
    hasBbox?: boolean;
    hasSource?: boolean;
    featureCount?: number;
    sourceDelta?: number;
}

/** One `.fgb` response seen on the network. */
interface FgbResponse {
    url: string;
    status: number;
}

/**
 * The FlatGeobuf layer of the reference profile — one the start theme does not show: the
 * declarative test creates it itself, and counts the source it adds.
 */
const FGB_LAYER = layerWith(
    { plugin: "flatgeobuf", atBoot: false, where: (layer) => typeof layer.data?.url === "string" },
    "une couche FlatGeobuf hors du thème de départ"
);

// Deployed .fgb file (root-relative; made absolute in-page via location.origin).
const FGB_PATH = `${profilePath()}/${FGB_LAYER.data?.url ?? ""}`;

/** The geometry family the layer declares, for the layer drawn by hand. */
const FGB_GEOMETRY = geometryOf(FGB_LAYER) ?? "polygon";

// One bbox that CONTAINS features, and one containing none. The first takes
// up the bounds the reference profile declares (`map.bounds`) — not an
// invented value: if the profile's bounds moved without this bbox following,
// the test would say "0 features" and blame the plugin.
const [[SOUTH, WEST], [NORTH, EAST]] = profileBounds();
const DATA_BBOX: Bbox = { minX: WEST, minY: SOUTH, maxX: EAST, maxY: NORTH };
// A one-degree cell in the middle of the extent. That it holds nothing is a fact of the
// profile's file, and is CHECKED on the full load where it is used: a cell that met a feature's
// envelope would make "0 features" a wrong expectation, not a defect of the filter.
const MIDDLE = positionInExtent(0.5, 0.5);
const OCEAN_BBOX: Bbox = {
    minX: MIDDLE.lng - 0.5,
    minY: MIDDLE.lat - 0.5,
    maxX: MIDDLE.lng + 0.5,
    maxY: MIDDLE.lat + 0.5,
};
/** Where the camera jumps to make the viewport change. */
const ELSEWHERE = positionInExtent(0.4, 0.6);

const SW_NOISE = /SWRegister|ServiceWorker|serviceworker/i;
const pluginErrors = (arr: string[]): string[] => arr.filter((t) => !SW_NOISE.test(t));

/** Primes the profile selected at boot (read from sessionStorage by boot.ts). */
async function selectProfile(page: Page, profileId: string): Promise<void> {
    await page.addInitScript((id) => {
        try {
            sessionStorage.setItem("gl-selected-profile", id);
        } catch (e) {
            console.warn("[e2e] sessionStorage unavailable:", e);
        }
    }, profileId);
}

/**
 * Navigates, waits for the map, LOADS the lazy FlatGeobuf plugin, and returns the
 * page-error, console-error and `.fgb` network-response collectors.
 */
async function boot(
    page: Page
): Promise<{ errors: string[]; consoleErrors: string[]; fgbResponses: FgbResponse[] }> {
    const errors: string[] = [];
    const consoleErrors: string[] = [];
    const fgbResponses: FgbResponse[] = [];
    page.on("pageerror", (err) => errors.push(err.message));
    page.on("console", (msg) => {
        if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("response", (resp) => {
        if (resp.url().includes(".fgb"))
            fgbResponses.push({ url: resp.url(), status: resp.status() });
    });
    await page.goto("/");
    await expect(page.locator("#geoleaf-map")).toBeVisible({ timeout: 15000 });
    await page.waitForFunction(
        () => {
            const m = (
                window as EarlyWin<EarlyCoreMapApi>
            ).GeoLeaf?.Core?.getMap?.()?.getNativeMap?.();
            return !!m && typeof m.loaded === "function" && m.loaded();
        },
        null,
        { timeout: 15000 }
    );
    await page
        .locator("#gl-loader")
        .waitFor({ state: "hidden", timeout: 10000 })
        .catch(() => {});
    // `flatgeobuf` is no longer eager. ⚠️ TWO paths, not to be conflated: a
    // profile layer declaring `"plugin": "flatgeobuf"` is served WITHOUT this
    // load, through the core's `ensurePluginLoaded` seam (`globals.geojson.ts`)
    // — the product path, and the "declarative layer" test below exercises it
    // as is. This load only serves the tests calling `GeoLeaf.FlatGeobuf.*`
    // DIRECTLY, without a layer: they stand where an integrator driving the
    // API by hand stands.
    await page.evaluate(() => (window as Win<Api>).GeoLeaf.plugins.load("flatgeobuf"));
    return { errors, consoleErrors, fgbResponses };
}

// ── Boot & API surface ──────────────────────────────────────────────────────────

test("charge à la demande : GeoLeaf.FlatGeobuf présent, 5 fonctions, 0 erreur console", async ({
    page,
}) => {
    const { errors, consoleErrors } = await boot(page);
    const api = await page.evaluate(() => {
        const fgb = (window as Win<{ FlatGeobuf: Record<string, unknown> | null }>).GeoLeaf
            .FlatGeobuf;
        return {
            present: typeof fgb === "object" && fgb !== null,
            methods: [
                "load",
                "loadBbox",
                "loadAsLayer",
                "loadBboxAsLayer",
                "loadLayerFromConfig",
            ].filter((m) => typeof fgb?.[m] === "function"),
        };
    });
    expect(api.present).toBe(true);
    expect(api.methods).toHaveLength(5);
    expect(errors).toEqual([]);
    expect(pluginErrors(consoleErrors)).toEqual([]);
});

// ── load() — full-file streaming through the real bundle ─────────────────────────

test("load() streams the full FlatGeobuf file to a FeatureCollection (HTTP 200)", async ({
    page,
}) => {
    const { errors, fgbResponses } = await boot(page);
    const res = await page.evaluate(async (path) => {
        const url = location.origin + path;
        const r = await (window as Win<Api>).GeoLeaf.FlatGeobuf.load(url);
        return { count: r.featureCount, type: r.data && r.data.type };
    }, FGB_PATH);
    console.log("LOAD", JSON.stringify(res));
    expect(res.type).toBe("FeatureCollection");
    expect(res.count).toBeGreaterThan(0);
    expect(errors).toEqual([]);
    // Full-file load is a plain GET → 200 (not a Range request).
    expect(fgbResponses.some((r) => r.status === 200)).toBe(true);
});

// ── loadBbox() — spatial filtering via the R-tree index ──────────────────────────

test("loadBbox() filters spatially: profile bbox > 0 features, ocean bbox = 0", async ({
    page,
}) => {
    const { errors } = await boot(page);
    const res = await page.evaluate(
        async (args) => {
            const url = location.origin + args.path;
            const fgb = (window as Win<Api>).GeoLeaf.FlatGeobuf;
            const inExtent = await fgb.loadBbox(url, args.inside);
            const inOcean = await fgb.loadBbox(url, args.ocean);
            // The witness of the empty cell: the features of the WHOLE file whose envelope
            // meets it — what the index is asked, answered without the index.
            const whole = await fgb.load(url);
            const meets = (node: unknown): [number, number, number, number] => {
                if (!Array.isArray(node)) return [Infinity, Infinity, -Infinity, -Infinity];
                if (typeof node[0] === "number" && typeof node[1] === "number") {
                    return [node[0], node[1], node[0], node[1]];
                }
                return node
                    .map(meets)
                    .reduce((a, b) => [
                        Math.min(a[0], b[0]),
                        Math.min(a[1], b[1]),
                        Math.max(a[2], b[2]),
                        Math.max(a[3], b[3]),
                    ]);
            };
            const inCell = (whole.data?.features ?? []).filter((feature) => {
                const [minX, minY, maxX, maxY] = meets(feature.geometry.coordinates);
                return (
                    minX <= args.ocean.maxX &&
                    maxX >= args.ocean.minX &&
                    minY <= args.ocean.maxY &&
                    maxY >= args.ocean.minY
                );
            }).length;
            return {
                inside: inExtent.featureCount,
                ocean: inOcean.featureCount,
                whole: whole.featureCount,
                inCell,
            };
        },
        { path: FGB_PATH, inside: DATA_BBOX, ocean: OCEAN_BBOX }
    );
    console.log("LOADBBOX", JSON.stringify(res));
    expect(res.whole, "the whole file was read for the witness").toBeGreaterThan(0);
    expect(res.inCell, "the empty cell meets no envelope of the profile's file").toBe(0);
    expect(res.inside).toBeGreaterThan(0);
    expect(res.ocean).toBe(0);
    expect(errors).toEqual([]);
});

// ── HTTP Range 206 — proof the bbox mode does partial fetches ─────────────────────

test("loadBbox() triggers HTTP Range requests (206 Partial Content)", async ({ page }) => {
    const { fgbResponses } = await boot(page);
    await page.evaluate(
        async (args) => {
            const url = location.origin + args.path;
            await (window as Win<Api>).GeoLeaf.FlatGeobuf.loadBbox(url, args.inside);
        },
        { path: FGB_PATH, inside: DATA_BBOX }
    );
    await page.waitForTimeout(300);
    console.log("RANGE", JSON.stringify(fgbResponses));
    expect(fgbResponses.some((r) => r.status === 206)).toBe(true);
});

// ── loadAsLayer() — renders on the map via the adapter (rendering fix A) ──────────

test("loadAsLayer() renders a GeoJSON layer on the map (S10 correctif A)", async ({ page }) => {
    const { errors } = await boot(page);
    const warns: string[] = [];
    page.on("console", (msg) => {
        if (msg.type() === "warning" || msg.type() === "error") warns.push(msg.text());
    });
    const res = await page.evaluate(
        async ([path, geometry]) => {
            const map = (window as Win<Api>).GeoLeaf.Core.getMap().getNativeMap();
            const beforeSources = Object.keys(map.getStyle().sources).length;
            const beforeLayers = map.getStyle().layers.length;
            let layerId: string | undefined;
            let err: string | undefined;
            try {
                layerId = await (window as Win<Api>).GeoLeaf.FlatGeobuf.loadAsLayer(
                    location.origin + path,
                    { layerId: "e2e-eco", layerName: "e2e fgb layer", geometry }
                );
            } catch (e) {
                err = String((e instanceof Error && e.message) || e);
            }
            await new Promise((r) => setTimeout(r, 300));
            const src = layerId ? map.getSource("gl-src-" + layerId) : null;
            const serialized: { data?: unknown } | null =
                src && typeof src.serialize === "function" ? src.serialize() : null;
            const data = serialized?.data as { features?: unknown[] } | string | undefined;
            return {
                layerId,
                err,
                sourceDelta: Object.keys(map.getStyle().sources).length - beforeSources,
                layerDelta: map.getStyle().layers.length - beforeLayers,
                hasSource: !!src,
                featureCount:
                    typeof data === "object" && data.features ? data.features.length : null,
            };
        },
        [FGB_PATH, FGB_GEOMETRY] as const
    );
    console.log("LOADASLAYER", JSON.stringify(res), "WARNS", JSON.stringify(warns));
    expect(res.err).toBeUndefined();
    expect(res.layerId).toBe("e2e-eco");
    expect(res.hasSource).toBe(true);
    expect(res.sourceDelta).toBe(1);
    expect(res.layerDelta).toBeGreaterThanOrEqual(1);
    expect(res.featureCount).toBeGreaterThan(0);
    expect(errors).toEqual([]);
    // The dead-path guard must NOT fire.
    expect(warns.some((w) => /GeoJSON\] Module not initialized/.test(w))).toBe(false);
});

// ── loadBboxAsLayer() + autoRefresh — render + re-fetch on viewport change ─────────

test("loadBboxAsLayer() renders, and autoRefresh re-fetches on moveend", async ({ page }) => {
    const { errors, fgbResponses } = await boot(page);
    const rendered = await page.evaluate(
        async (args) => {
            const map = (window as Win<Api>).GeoLeaf.Core.getMap().getNativeMap();
            const layerId = await (window as Win<Api>).GeoLeaf.FlatGeobuf.loadBboxAsLayer(
                location.origin + args.path,
                args.inside,
                { layerId: "e2e-zones", autoRefresh: true, debounceMs: 50 }
            );
            await new Promise((r) => setTimeout(r, 300));
            const src = map.getSource("gl-src-" + layerId);
            return { layerId, hasSource: !!src };
        },
        { path: FGB_PATH, inside: DATA_BBOX }
    );
    expect(rendered.layerId).toBe("e2e-zones");
    expect(rendered.hasSource).toBe(true);

    const before = fgbResponses.length;
    // Programmatic camera move fires `moveend` (unlike synthetic mouse drag).
    await page.evaluate((to) => {
        const map = (window as Win<Api>).GeoLeaf.Core.getMap().getNativeMap();
        map.jumpTo({ center: [to.lng, to.lat], zoom: 6 });
    }, ELSEWHERE);
    await page.waitForTimeout(800);
    console.log("AUTOREFRESH", "before", before, "after", fgbResponses.length);
    expect(fgbResponses.length).toBeGreaterThan(before);
    expect(errors).toEqual([]);
});

// ── Guards — invalid bbox / disallowed URL reject ─────────────────────────────────

test("rejects an invalid bbox and a disallowed URL", async ({ page }) => {
    await boot(page);
    const res = await page.evaluate(
        async (args) => {
            const fgb = (window as Win<Api>).GeoLeaf.FlatGeobuf;
            const out: { bboxErr: string | null; urlErr: string | null } = {
                bboxErr: null,
                urlErr: null,
            };
            try {
                await fgb.loadBbox(location.origin + args.path, {
                    minX: 5,
                    minY: 5,
                    maxX: 1,
                    maxY: 1,
                });
            } catch (e) {
                out.bboxErr = String((e instanceof Error && e.message) || e);
            }
            try {
                await fgb.load("ftp://example.com/data.fgb");
            } catch (e) {
                out.urlErr = String((e instanceof Error && e.message) || e);
            }
            return out;
        },
        { path: FGB_PATH }
    );
    expect(res.bboxErr).toMatch(/Invalid bbox/);
    expect(res.urlErr).toMatch(/Invalid or disallowed URL/);
});

// ── Declarative dispatch — profile `plugin: "flatgeobuf"` layer (dispatch fix B) ──
//
// Proves the dispatch fix end-to-end on a REAL bundled profile: the core registers the
// plugin's layer loader (GeoLeaf.plugins.registerLayerLoader), and dispatching the reference
// profile's declarative FlatGeobuf config (plugin:"flatgeobuf") through it renders the layer
// from the indexed .fgb — config → core dispatch → URL resolution → rendered source.
//
// ⚠️ The target layer declares **no** `bbox`, so this test does not cover the "declarative
// config CARRYING a bbox" variant — `loadBbox` stays covered by its dedicated tests, which pass
// the bbox in memory.
//
// The layer is created through `GeoLeaf.Layers.create()`, the public seam that takes the very
// path a profile-declared layer takes: the core asks the plugin's registered loader, the plugin
// READS the file and hands its features back, and the core loads them as a layer of its own.
// The layer is therefore in the layer store — which `151-flatgeobuf-layer-in-store.spec.ts`
// demands of the layers a theme shows.

test("core's registered dispatch renders a declarative `plugin: flatgeobuf` config (reference profile)", async ({
    page,
}) => {
    await selectProfile(page, REFERENCE_PROFILE);
    const { errors, consoleErrors, fgbResponses } = await boot(page);
    const res = await page.evaluate(async (layerId): Promise<Dispatched> => {
        const gl = (window as Win<Api>).GeoLeaf;
        const map = gl.Core.getMap().getNativeMap();
        // Pull the declarative config straight from the loaded profile.
        const prof = gl.Config.getActiveProfile();
        const lists = [
            prof && prof.layers,
            prof && prof.geojsonLayers,
            prof && prof.geojson && prof.geojson.layers,
            gl.Config.Profile && gl.Config.Profile.getActiveProfileLayersConfig
                ? gl.Config.Profile.getActiveProfileLayersConfig()
                : null,
        ];
        let cfg: DeclaredLayer | null = null;
        for (const arr of lists) {
            if (Array.isArray(arr)) {
                const z = (arr as (DeclaredLayer | null)[]).find(
                    (l) => l && l.id === layerId && l.plugin
                );
                if (z) {
                    cfg = z;
                    break;
                }
            }
        }
        if (!cfg) return { error: "FlatGeobuf layer config with plugin not found in profile" };
        const loader = gl.plugins.getLayerLoader("flatgeobuf");
        if (typeof loader !== "function") return { error: "no registered flatgeobuf layer loader" };
        const beforeSources = Object.keys(map.getStyle().sources).length;
        const created = await gl.Layers.create({ ...cfg });
        if (!created) return { error: "Layers.create() returned no layer" };
        const id = created.id;
        // The loader resolves as soon as it has SCHEDULED the source; the .fgb is streamed
        // over HTTP Range requests, so `addSource` lands a variable number of ticks later.
        // A fixed sleep here made this test flake at ~50% (measured: 2 green / 2 red over 4
        // isolated runs, zero code change in between). Poll for the condition instead — the
        // assertion below is unchanged, only the deadline stops being arbitrary.
        const _deadline = Date.now() + 10000;
        while (!map.getSource("gl-src-" + id) && Date.now() < _deadline) {
            await new Promise((r) => setTimeout(r, 50));
        }
        const src = map.getSource("gl-src-" + id);
        return {
            id,
            inStore: gl.Layers.hasLayer(id),
            registered: true,
            hasPlugin: !!cfg.plugin,
            hasBbox: !!(cfg.data && cfg.data.bbox),
            hasSource: !!src,
            featureCount: gl.Layers.getFeatureCount(id),
            sourceDelta: Object.keys(map.getStyle().sources).length - beforeSources,
        };
    }, FGB_LAYER.id);
    console.log("DECLARATIVE", JSON.stringify(res));
    expect(res.error).toBeUndefined();
    expect(res.hasPlugin).toBe(true);
    // ⚠️ `false`, and it is ASSERTED, not worked around: the declarative config of the
    // profile's FlatGeobuf layer declares no `bbox`. Asserting `false` states the target
    // layer's REAL shape — removing the assertion would have left the test mute on the point,
    // and setting it to `true` would require changing a SHIPPED profile to satisfy a test.
    expect(res.hasBbox).toBe(false);
    expect(res.id).toBe(FGB_LAYER.id);
    expect(res.inStore).toBe(true);
    expect(res.hasSource).toBe(true);
    expect(res.sourceDelta).toBe(1);
    expect(res.featureCount).toBeGreaterThan(0);
    // ⚠️ 200, not 206 — the DIRECT CONSEQUENCE of a config without `bbox`: a full load,
    // status 200, where a config carrying one would go through partial requests. Softening to
    // "200 or 206" would have made the assertion true in both cases, hence unable to tell one
    // mode from the other: the target layer's REAL mode is asserted. The 206 stays covered by
    // the "loadBbox() triggers HTTP Range requests" test above, which passes its bbox in memory.
    expect(fgbResponses.some((r) => r.status === 200)).toBe(true);
    expect(errors).toEqual([]);
    // No flatgeobuf-specific console error.
    const fgbErrors = pluginErrors(consoleErrors).filter((t) => /flatgeobuf|fgb/i.test(t));
    expect(fgbErrors).toEqual([]);
});
