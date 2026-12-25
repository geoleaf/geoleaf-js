// The interface surfaces of deploy-full, each with the gesture that opens it — shared by the specs
// that judge an OPENED surface (axe in `112-a11y-surfaces`, reflow and spacing in
// `118-reflow-and-spacing`). A gesture is written once: two copies drift, and the copy a spec
// keeps stale opens nothing while the scan still passes on an empty root.

import { expect, type Page } from "@playwright/test";
import { installSignals, bootPage } from "./mount.js";
import { armAppReadyWitness, waitAppReadyWitness } from "./boot.js";
import type { EarlyWin, PluginsApi, StoredFeature, Win } from "./page-api.js";
import { positionInExtent } from "./reference-profile.js";

/**
 * What the surfaces need of the profile the page booted. The spec names it: this module holds
 * no layer of its own.
 */
export interface SurfaceBench {
    /** A layer with local rows, for the table. */
    tableLayer: string;
    /** A layer loaded on demand whose entities open a popup. */
    popupLayer: string;
    /** The accessible name of the button that shows `popupLayer` in the layer manager. */
    popupLayerButton: string | RegExp;
    /** How the title of the entity to open starts. */
    popupTitlePrefix: string;
    /**
     * A point inside the profile's extent: where the add form opens and where the guided line
     * starts, heading east.
     */
    anchor: { lat: number; lng: number };
    /** The place the stubbed geocoder answers, and the query typed to get it. */
    geocoder: {
        query: string;
        label: string;
        /** `[lng, lat]`. */
        point: number[];
        /** `[west, south, east, north]`. */
        bbox: number[];
    };
}

/** A surface: how to open it, and the root to scan. */
export interface Surface {
    name: string;
    root: string;
    /** The one layout the surface exists in. */
    only?: "desktop" | "phone";
    open: (page: Page, bench: SurfaceBench) => Promise<void>;
}

/** A GPS fix, as the stubbed `watchPosition` hands it to its callbacks. */
interface Fix {
    coords: {
        longitude: number;
        latitude: number;
        accuracy: number;
        altitude: null;
        altitudeAccuracy: null;
        heading: null;
        speed: number;
    };
    timestamp: number;
}

/** `window` with the feeder of GPS fixes the boot lays. */
type FixWindow = Window &
    typeof globalThis & { __glFix: (lng: number, lat: number, at: number) => void };

/** The members of `GeoLeaf` the gestures call. */
interface SurfacesApi extends PluginsApi {
    Navigation: { start(route: unknown, line: [number, number][], options: unknown): unknown };
    Config: { get(key: string, fallback?: unknown): unknown };
    Geolocation: Record<string, unknown>;
    PositionShare: { start(): unknown };
    Editor: { AddForm: { openAddForm(at: { lat: number; lng: number }): Promise<unknown> } };
    Connector: { configure(options: unknown): Promise<unknown> };
    Share: { openShareDialog(): unknown };
    FeatureInfo: { openSidePanel(feature: unknown, config: unknown): unknown };
    Layers: {
        getFeatureCount(layerId: string): number;
        getFeatures(layerId: string): StoredFeature[];
    };
    MapAccess: {
        openFeature(layerId: string, featureId: unknown): boolean | Promise<boolean>;
        openList(): unknown;
        pickPoint(options: { prompt: string }): Promise<unknown>;
        startPointSession(options: { prompt: string; onPoint: () => void }): Promise<unknown>;
    };
    notify(message: string, level: string): unknown;
}

/** What two gestures wait for, on a page that may not have loaded it yet. */
interface EarlySurfacesApi {
    Editor?: { AddForm?: { openAddForm?: unknown } };
    Filter?: { isEnabled?: () => boolean };
}

/** The middle of the extent of the profile the suite boots. */
const MIDDLE = positionInExtent(0.5, 0.5);

/** Where the stubbed GPS stands — the boot grants `geolocation` here. */
export const HERE = { latitude: MIDDLE.lat, longitude: MIDDLE.lng };

const GEOCODER_HOSTS = [
    "nominatim.openstreetmap.org",
    "data.geopf.fr/geocodage",
    "photon.komoot.io",
];

/** What every stubbed geocoder answers: the one place the spec names. */
function geocoderAnswer(place: SurfaceBench["geocoder"]): unknown {
    return {
        type: "FeatureCollection",
        features: [
            {
                type: "Feature",
                geometry: { type: "Point", coordinates: place.point },
                properties: { geocoding: { label: place.label } },
                bbox: place.bbox,
            },
        ],
    };
}

/** Clicks a toolbar action through the DOM, whatever the layout hosts it. */
export async function clickToolbar(page: Page, action: string): Promise<void> {
    const found = await page.evaluate((a) => {
        const b = document.querySelector<HTMLElement>(`[data-gl-toolbar-action="${a}"]`);
        b?.click();
        return b !== null;
    }, action);
    expect(found, `toolbar action "${action}"`).toBe(true);
}

/**
 * Opens a panel of the core where the layout hosts it: a tab of the desktop panel from 1440 px,
 * a sheet of the toolbar below.
 */
export async function openPanel(page: Page, id: string): Promise<void> {
    const tab = page.locator(`[data-gl-rp-tab="${id}"]:visible`).first();
    if ((await tab.count()) > 0) {
        if ((await tab.getAttribute("aria-selected")) !== "true") await tab.click();
        return;
    }
    await page.locator(`[data-gl-sheet="${id}"]`).filter({ visible: true }).first().click();
}

/**
 * Each surface: how to open it, and the root to scan. The gestures are those of the specs named
 * beside each one, where they were proven.
 * `only` names the one layout a surface exists in.
 */
export const SURFACES: Surface[] = [
    {
        name: "routing", // 75-remount-plugins
        root: ".gl-routing-panel",
        open: async (page) => {
            await clickToolbar(page, "routing");
            await expect(page.locator(".gl-routing-panel").first()).toBeVisible({
                timeout: 20_000,
            });
        },
    },
    {
        name: "geocoding-results", // 20-geocoding
        root: ".gl-geocoding-ctrl",
        open: async (page, bench) => {
            const input = page.locator('.gl-geocoding-ctrl input[role="combobox"]').first();
            if (!(await input.isVisible())) {
                // Under 768 px the pill sits behind the toolbar's search action.
                await clickToolbar(page, "geocoding");
            }
            await expect(input).toBeVisible({ timeout: 10_000 });
            await input.fill(bench.geocoder.query);
            await expect(page.locator(".gl-geocoding-result-item").first()).toBeVisible({
                timeout: 10_000,
            });
        },
    },
    {
        name: "isochrone", // 87-isochrone-layer-order
        root: "section.gl-isochrone__panel",
        open: async (page) => {
            await clickToolbar(page, "isochrone");
            await expect(page.locator("section.gl-isochrone__panel")).toBeVisible({
                timeout: 30_000,
            });
        },
    },
    {
        name: "navigation", // 75-remount-plugins, 36-navigation-guidance
        root: ".gl-nav-banner",
        open: async (page, bench) => {
            // Five points a thousandth of a degree apart, from the anchor eastwards.
            const line = Array.from({ length: 5 }, (_, i): [number, number] => [
                bench.anchor.lng + i * 0.001,
                bench.anchor.lat,
            ]);
            await page.evaluate(async (l) => {
                const gl = (window as Win<SurfacesApi>).GeoLeaf;
                await gl.plugins.load("navigation");
                const route = {
                    distance: 400,
                    duration: 40,
                    geometry: "",
                    provider: "e2e",
                    waypoints: [
                        { coordinates: l[0], name: "Start" },
                        { coordinates: l[4], name: "End" },
                    ],
                    legs: [{ distance: 400, duration: 40, steps: [] }],
                };
                gl.Navigation.start(route, l, {
                    recompute: async () => ({ ok: false, reason: "network" }),
                    decodeGeometry: () => l,
                });
                let at = 1_700_000_000_000;
                for (const [lng, lat] of l.slice(0, 2)) {
                    at += 5000; // the jump filter wants 5 s between two fixes
                    (window as FixWindow).__glFix(lng, lat, at);
                }
            }, line);
            await expect(page.locator(".gl-nav-banner")).toHaveCount(1, { timeout: 15_000 });
        },
    },
    {
        name: "position-share", // 75-remount-plugins
        root: ".gl-position-share-badge",
        open: async (page) => {
            const endpoint = "https://positions.geoleaf-e2e.test/positions";
            await page.route(`${endpoint}**`, (r) =>
                r.fulfill({ status: 200, contentType: "application/json", body: "{}" })
            );
            await page.evaluate(
                async ({ ep, here }) => {
                    const gl = (window as Win<SurfacesApi>).GeoLeaf;
                    const original = gl.Config.get.bind(gl.Config);
                    const cfg = {
                        enabled: true,
                        mode: "manual",
                        transport: "http",
                        endpoint: ep,
                        intervalMs: 500,
                        minDistanceM: 0,
                        showButton: true,
                        receive: { enabled: false },
                    };
                    gl.Config.get = (k: string, d?: unknown) =>
                        k === "modules.position-share" ? cfg : original(k, d);
                    await gl.plugins.load("position-share");
                    const geo = gl.Geolocation;
                    gl.Geolocation = {
                        ...geo,
                        getState: () => ({
                            active: true,
                            watchId: 1,
                            userPosition: {
                                lat: here.latitude,
                                lng: here.longitude,
                                timestamp: Date.now(),
                            },
                        }),
                    };
                    gl.PositionShare.start();
                },
                { ep: endpoint, here: HERE }
            );
            await expect(page.locator(".gl-position-share-badge")).toHaveCount(1, {
                timeout: 15_000,
            });
        },
    },
    {
        name: "editor-form", // 42-form-drawer-keyboard
        root: ".gl-form-modal-panel",
        open: async (page, bench) => {
            await page.evaluate(async () => {
                const gl = (window as Win<SurfacesApi>).GeoLeaf;
                await gl.plugins.load("editor");
            });
            await page.waitForFunction(
                () =>
                    typeof (window as EarlyWin<EarlySurfacesApi>).GeoLeaf?.Editor?.AddForm
                        ?.openAddForm === "function",
                null,
                { timeout: 15_000 }
            );
            // The promise settles when the form closes: never awaited (42-form-drawer-keyboard).
            await page.evaluate((at) => {
                void (window as Win<SurfacesApi>).GeoLeaf.Editor.AddForm.openAddForm(at);
            }, bench.anchor);
            await expect(page.locator(".gl-form-modal-panel").first()).toBeVisible({
                timeout: 8_000,
            });
        },
    },
    {
        name: "table", // 75-remount-plugins, 115-form-plugins-keyboard
        root: ".gl-table-panel",
        open: async (page, bench) => {
            await clickToolbar(page, "table");
            await expect(page.locator(".gl-table-panel.gl-is-visible")).toHaveCount(1, {
                timeout: 20_000,
            });
            // With a layer: an empty table has no header to sort and no row to name. The
            // layer the spec names is a local snapshot, the same rows on every run.
            await page.locator("#geoleaf-table-layer-selector").selectOption(bench.tableLayer);
            await expect(page.locator(".gl-table-panel tr[data-feature-id]").first()).toBeVisible({
                timeout: 15_000,
            });
        },
    },
    {
        name: "print-modal", // 14-print, 115-form-plugins-keyboard
        root: "#gl-print-modal",
        open: async (page) => {
            await clickToolbar(page, "print");
            // The keyboard's way: the current view, without drawing an area.
            await page.locator(".gl-emprise-keyboard").click({ timeout: 15_000 });
            await page
                .locator(".gl-map-pointer--chooser .gl-map-pointer__validate")
                .first()
                .click();
            await expect(page.locator("#gl-print-modal")).toBeVisible({ timeout: 15_000 });
        },
    },
    {
        name: "connector-login", // 11-connector, 115-form-plugins-keyboard
        root: ".gc-overlay",
        open: async (page) => {
            await page.evaluate(async () => {
                const G = (window as Win<SurfacesApi>).GeoLeaf;
                await G.plugins.load("connector");
                // Not awaited: with `auth.ui` and no token, configure() waits for the window.
                void G.Connector.configure({
                    baseUrl: "https://api.geoleaf-e2e.test",
                    auth: { endpoint: "https://api.geoleaf-e2e.test/auth", ui: true },
                }).catch(() => {});
            });
            await expect(page.locator(".gc-overlay")).toBeVisible({ timeout: 10_000 });
        },
    },
    {
        name: "offline-ui", // 02-storage
        root: "#gl-cache-modal",
        open: async (page) => {
            await clickToolbar(page, "offline-ui");
            await expect(page.locator("#gl-cache-modal")).toBeVisible({ timeout: 10_000 });
        },
    },
    {
        name: "filter-panel", // 67-filter-says-no-match (sheet), 100-filter-reset-proximity (tab)
        root: "#gl-filter-panel",
        open: async (page) => {
            await page.waitForFunction(
                () =>
                    !!document.querySelector("#gl-filter-panel") &&
                    (window as EarlyWin<EarlySurfacesApi>).GeoLeaf?.Filter?.isEnabled?.(),
                null,
                { timeout: 20_000 }
            );
            // From 1440 px the panel is a tab of the desktop panel; below, the toggle opens it.
            const tab = page.locator("[id^='gl-rp-tab-filter']:visible").first();
            if ((await tab.count()) > 0) {
                await tab.click();
            } else {
                await page.evaluate(() => document.getElementById("gl-filter-toggle")?.click());
            }
            await expect(page.locator("#gl-filter-panel")).toBeVisible({ timeout: 20_000 });
        },
    },
    {
        name: "share", // 94-focus-trap
        root: "#gl-share-modal",
        open: async (page) => {
            await page.evaluate(() => (window as Win<SurfacesApi>).GeoLeaf.Share.openShareDialog());
            await expect(page.locator("#gl-share-modal")).toBeVisible({ timeout: 10_000 });
        },
    },
    {
        name: "sidepanel", // 05-accessibility, 94-focus-trap
        root: ".gl-poi-sidepanel",
        open: async (page, bench) => {
            await page.evaluate(
                (lngLat) =>
                    (window as Win<SurfacesApi>).GeoLeaf.FeatureInfo.openSidePanel(
                        {
                            layerId: "a11y-e2e",
                            featureId: "a11y-1",
                            properties: { title: "Panneau a11y" },
                            geometry: { type: "Point" },
                            lngLat,
                            point: { x: 0, y: 0 },
                        },
                        {
                            layerId: "a11y-e2e",
                            fields: [{ field: "title", type: "text", label: "Titre" }],
                        }
                    ),
                // Made-up content, placed beside the anchor.
                { lat: bench.anchor.lat, lng: bench.anchor.lng + 0.02 }
            );
            await expect(page.locator(".gl-poi-sidepanel")).toHaveClass(/(^|\s)open(\s|$)/, {
                timeout: 10_000,
            });
        },
    },
    {
        // A REAL entity's popup — the sidepanel above is fed made-up content. The popup's colours
        // come from the map's theme while its box sits under the engine's own (unlayered) sheet:
        // only a real popup, scanned in the dark theme, shows which of the two wins.
        name: "popup",
        root: ".maplibregl-popup",
        open: async (page, bench) => {
            const layer = bench.popupLayer;
            // The layer loads on demand: shown from the layer manager, as a user shows it.
            await openPanel(page, "layers");
            await page.getByRole("button", { name: bench.popupLayerButton }).first().click();
            await page.waitForFunction(
                (id) => (window as Win<SurfacesApi>).GeoLeaf.Layers.getFeatureCount(id) > 0,
                layer,
                { timeout: 20_000 }
            );
            // A phone's sheet would cover the popup: closed the way the keyboard closes it.
            await page.keyboard.press("Escape");
            const opened = await page.evaluate(
                ({ id, prefix }) => {
                    const G = (window as Win<SurfacesApi>).GeoLeaf;
                    const f = G.Layers.getFeatures(id).find((x) =>
                        String(x.properties?.title ?? "").startsWith(prefix)
                    );
                    return f ? G.MapAccess.openFeature(id, f.id ?? f.properties?.id) : false;
                },
                { id: layer, prefix: bench.popupTitlePrefix }
            );
            expect(opened, "popup: the entity to open was not found").toBe(true);
            await expect(page.locator(".gl-poi-popup")).toBeVisible({ timeout: 10_000 });
        },
    },
    {
        name: "map-access-list", // 113-map-access-keyboard
        root: "#gl-map-access",
        open: async (page) => {
            await page.evaluate(() => (window as Win<SurfacesApi>).GeoLeaf.MapAccess.openList());
            await expect(page.locator("#gl-map-access")).toBeVisible({ timeout: 10_000 });
        },
    },
    {
        name: "map-pointer", // 113-map-access-keyboard
        root: ".gl-map-pointer",
        open: async (page) => {
            await page.evaluate(() => {
                // Left pending on purpose: the surface is scanned while the pointer is open.
                void (window as Win<SurfacesApi>).GeoLeaf.MapAccess.pickPoint({ prompt: "Point" });
            });
            await expect(page.locator(".gl-map-pointer")).toBeVisible({ timeout: 10_000 });
        },
    },
    {
        name: "map-pointer-session", // 116-map-input-plugins-keyboard: a run of points, one given
        root: ".gl-map-pointer",
        open: async (page) => {
            await page.evaluate(async () => {
                const access = (window as Win<SurfacesApi>).GeoLeaf.MapAccess;
                // Left open on purpose: the surface is scanned while the session runs.
                await access.startPointSession({ prompt: "Points", onPoint: () => {} });
            });
            const dialog = page.locator(".gl-map-pointer");
            await expect(dialog).toBeVisible({ timeout: 10_000 });
            // One point given: « Undo » and the count are then live, not only drawn.
            await dialog.locator(".gl-map-pointer__validate").click();
        },
    },
    {
        name: "measure-menu", // 13-measure, 116-map-input-plugins-keyboard
        root: ".gl-measure-menu",
        open: async (page) => {
            await clickToolbar(page, "measure");
            await expect(
                page.locator(".gl-measure-menu:not(.gl-measure-menu--hidden)")
            ).toBeVisible({ timeout: 15_000 });
        },
    },
    {
        name: "measure-recap", // 116-map-input-plugins-keyboard: a polygon under way, two vertices
        root: ".gl-measure-recap",
        open: async (page, bench) => {
            await clickToolbar(page, "measure");
            const tool = page.locator('button.gl-measure-tool-btn[data-tool="polygon"]');
            await expect(tool).toBeVisible({ timeout: 15_000 });
            // A click with no pointer behind it (`detail` 0) runs the tool through the pointer.
            await tool.evaluate((b) => (b as HTMLElement).click());
            const dialog = page.locator(".gl-map-pointer");
            await expect(dialog).toBeVisible({ timeout: 10_000 });
            // Two vertices near the bench's anchor, typed as « latitude, longitude ».
            const { lat, lng } = bench.anchor;
            const vertices = [
                [lat + 0.5, lng],
                [lat + 0.4, lng + 0.2],
            ].map(([y = 0, x = 0]) => `${y.toFixed(4)}, ${x.toFixed(4)}`);
            for (const at of vertices) {
                await dialog.locator("input").fill(at);
                await dialog.locator("input").press("Enter");
                await dialog.locator(".gl-map-pointer__validate").click();
            }
            await expect(
                page.locator(".gl-measure-recap:not(.gl-measure-recap--hidden)")
            ).toBeVisible({ timeout: 10_000 });
        },
    },
    {
        name: "editor-menu", // 09-editor, 116-map-input-plugins-keyboard
        root: ".gl-editor-root",
        open: async (page) => {
            await clickToolbar(page, "editor");
            await expect(page.locator(".gl-editor-menu:not(.gl-editor-menu--hidden)")).toBeVisible({
                timeout: 15_000,
            });
        },
    },
    {
        name: "language-popover", // 95-choice-popovers
        root: ".gl-lang-popover",
        open: async (page) => {
            await page.locator(".gl-rp-lang-btn:visible").first().click();
            await expect(page.locator(".gl-lang-popover")).toBeVisible({ timeout: 5_000 });
        },
    },
    {
        name: "palette-popover", // 95-choice-popovers
        root: ".gl-palette-popover",
        open: async (page) => {
            await page.locator(".gl-rp-palette-btn:visible").first().click();
            await expect(page.locator(".gl-palette-popover")).toBeVisible({ timeout: 5_000 });
        },
    },
    // ── The core's own surfaces ──────────────────────────────────────────────────────────────
    {
        name: "layer-manager",
        root: ".gl-layer-manager",
        open: async (page) => {
            await openPanel(page, "layers");
            await expect(page.locator(".gl-layer-manager")).toBeVisible({ timeout: 10_000 });
        },
    },
    {
        name: "legend",
        root: ".gl-map-legend",
        open: async (page) => {
            await openPanel(page, "legend");
            await expect(page.locator(".gl-map-legend")).toBeVisible({ timeout: 10_000 });
        },
    },
    {
        name: "theme-selector",
        root: "#gl-theme-primary-container",
        open: async (page) => {
            await expect(
                page.locator("#gl-theme-primary-container .gl-theme-btn").first()
            ).toBeVisible({ timeout: 10_000 });
        },
    },
    {
        name: "scale",
        root: ".gl-scale-control",
        open: async (page) => {
            await expect(page.locator(".gl-scale-control")).toBeVisible({ timeout: 10_000 });
        },
    },
    {
        name: "map-toolbar",
        root: ".gl-map-toolbar",
        open: async (page) => {
            await expect(page.locator(".gl-map-toolbar")).toBeVisible({ timeout: 10_000 });
        },
    },
    {
        name: "mobile-sheet", // the shell of the phone's sheets: header, handle, close
        root: ".gl-sheet-panel",
        only: "phone",
        open: async (page) => {
            await openPanel(page, "layers");
            await expect(page.locator(".gl-sheet-panel")).toBeVisible({ timeout: 10_000 });
        },
    },
    {
        name: "toasts", // an error stays until it is closed: nothing fades during the scan
        root: "#gl-notifications",
        open: async (page) => {
            await page.evaluate(() =>
                (window as Win<SurfacesApi>).GeoLeaf.notify("Erreur d'essai a11y", "error")
            );
            await expect(page.locator("#gl-notifications .gl-toast").first()).toBeVisible({
                timeout: 5_000,
            });
        },
    },
    {
        name: "sync-banner", // 41-sync-banner: being offline is something to say
        root: ".gl-sync-banner",
        open: async (page) => {
            await page.context().setOffline(true);
            await page.evaluate(() => window.dispatchEvent(new Event("offline")));
            await expect(page.locator(".gl-sync-banner__action")).toBeVisible({ timeout: 10_000 });
        },
    },
    {
        name: "proximity-bar", // 113-map-access-keyboard
        root: ".gl-proximity-bar",
        open: async (page) => {
            await page
                .locator('[data-gl-sheet="proximity"]')
                .filter({ visible: true })
                .first()
                .click();
            await expect(page.locator(".gl-proximity-bar")).toBeVisible({ timeout: 10_000 });
        },
    },
];

/**
 * Boots deploy-full with the stubs the surfaces need: a geocoder that answers without the network,
 * and a GPS that can be fed fixes for the navigation banner.
 *
 * @param bench The place the geocoder answers, named by the spec.
 */
export async function boot(page: Page, bench: Pick<SurfaceBench, "geocoder">): Promise<void> {
    await page.addInitScript(
        ({ answer, hosts }) => {
            const orig = window.fetch.bind(window);
            window.fetch = async (input, init) => {
                const url =
                    typeof input === "string" ? input : (input && (input as Request).url) || "";
                if (url && hosts.some((h) => url.includes(h))) {
                    return new Response(JSON.stringify(answer), {
                        status: 200,
                        headers: { "Content-Type": "application/json" },
                    });
                }
                return orig(input, init);
            };
            const watches = new Map<number, (fix: Fix) => void>();
            let n = 1;
            const geo = {
                watchPosition: (cb: (fix: Fix) => void) => {
                    const id = n++;
                    watches.set(id, cb);
                    return id;
                },
                clearWatch: (id: number) => watches.delete(id),
                getCurrentPosition: () => {},
            };
            Object.defineProperty(navigator, "geolocation", { configurable: true, value: geo });
            Object.defineProperty(navigator, "wakeLock", {
                configurable: true,
                value: {
                    request: async () => ({
                        released: false,
                        release: async () => {},
                        addEventListener() {},
                        removeEventListener() {},
                    }),
                },
            });
            (window as FixWindow).__glFix = (lng: number, lat: number, at: number) =>
                watches.forEach((cb) =>
                    cb({
                        coords: {
                            longitude: lng,
                            latitude: lat,
                            accuracy: 6,
                            altitude: null,
                            altitudeAccuracy: null,
                            heading: null,
                            speed: 10,
                        },
                        timestamp: at,
                    })
                );
        },
        { answer: geocoderAnswer(bench.geocoder), hosts: GEOCODER_HOSTS }
    );
    await installSignals(page);
    await armAppReadyWitness(page);
    await bootPage(page);
    await waitAppReadyWitness(page);
    await expect(page.locator("#gl-loader")).toBeHidden({ timeout: 15_000 });
}
