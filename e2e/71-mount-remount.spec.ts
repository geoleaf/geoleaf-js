// E2E: GeoLeaf.mount() — the WHOLE application, unmounted and mounted again ten times.
//
// `10-lifecycle` cycles `Core.destroy` / `Core.init`: the map alone, which by construction comes
// back BARE — no layer, no panel, no basemap. This spec proves the other lifecycle, the one
// `GeoLeaf.mount()` (core 3.13.0) gives a host: `unmount()` takes the application down whole,
// and the next `mount()` gives it back whole.
//
// The page boots as it always does (`init.js` calls `GeoLeaf.boot()`, APP-02 untouched, nothing
// of the application is rewritten); a `mount()` then takes that application over — which exercises
// `boot() → unmount` on the way. What « whole » means is MEASURED, not listed: a snapshot S0 of
// the application `boot()` produced, before any teardown (layer-manager entries, style layers and
// sources, active basemap, running modules, panels, canvases), that every mount must reproduce.
//
// Seen RED by mutation of the SERVED bundle (bytes restored, `sha256sum -c`, the precompressed
// variants set aside so nginx serves the mutation), named in the commit: without the registry
// teardown, the next `ready` never settles (4/4); without the basemap reset, the first mount after
// the takeover is not S0.

import type { Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { installListenerProbe, liveListenersBesideRequests } from "./helpers/listener-probe.js";
import {
    BOOT_TIMEOUT as TIMEOUT,
    MAP_ID,
    bootPage,
    installSignals,
    mountAndWait,
} from "./helpers/mount.js";
import type { EngineMap, Win } from "./helpers/page-api.js";
import {
    REFERENCE_PROFILE,
    boundTaxonomy,
    otherDeliverableProfile,
    rewriteBundle,
    themeShowing,
} from "./helpers/reference-profile.js";

test.use({ baseURL: baseURL("core") });

/** The startup figures a mount reports, reduced to what this spec reads. */
interface Metrics {
    startupTotalMs: number | null;
}

/** The handle `GeoLeaf.mount()` returns. */
interface Handle {
    ready: Promise<unknown>;
    unmount(): Promise<void>;
    getMap(): { getNativeMap(): EngineMap };
}

/** What `ready` rejects with. */
interface MountError {
    name: string;
    reason: string;
}

/** What this spec calls on the page. */
interface Api {
    Core: {
        getMap(): { getNativeMap?: () => EngineMap | null } | null;
        listMaps(): string[];
    };
    Baselayers: { getActiveKey(): string | null };
    registry: { getActiveModules(): { id: string }[]; isInitialized(): boolean };
    Utils: { events: { getCount(): number } };
    mount(
        id: string,
        options?: { profile?: string; onPerformanceMetrics?: (metrics: Metrics) => void }
    ): Handle;
    boot(): unknown;
}

/** `window` as this spec and `helpers/mount.ts` leave it. */
type MountedWin = Win<Api> & {
    __glHandle: Handle;
    __glReady: number;
    __glAborted: string[];
};

/** What « the application » is, as the page shows it. */
interface Snapshot {
    maps: string[];
    canvases: number;
    layerManagerEntries: number;
    styleLayers: number;
    sources: string[];
    basemap: string | null;
    modules: string[];
    headers: number;
    panes: number;
    filterPanels: number;
}

/** What the page holds once a profile is mounted and its icons are registered. */
interface Mounted {
    roots: number;
    symbols: string[];
    images: string[];
    metrics: Metrics[];
    elapsed: number;
}

/**
 * What « the application » is, as the page shows it. Counts and names only — every field must
 * come back identical on every mount.
 */
function snapshot(page: Page): Promise<Snapshot> {
    return page.evaluate(() => {
        const G = (window as MountedWin).GeoLeaf;
        const adapter = G.Core.getMap();
        const native = adapter && adapter.getNativeMap ? adapter.getNativeMap() : null;
        const style = native && native.getStyle ? native.getStyle() : null;
        return {
            maps: G.Core.listMaps(),
            canvases: document.querySelectorAll(".maplibregl-canvas").length,
            layerManagerEntries: document.querySelectorAll(".gl-layer-manager__item").length,
            styleLayers: style ? style.layers.length : 0,
            sources: style ? Object.keys(style.sources).sort() : [],
            basemap: G.Baselayers.getActiveKey(),
            modules: G.registry
                .getActiveModules()
                .map((m) => m.id)
                .sort(),
            headers: document.querySelectorAll(".gl-shell__header").length,
            panes: document.querySelectorAll(".gl-shell__pane").length,
            filterPanels: document.querySelectorAll("#gl-filter-panel").length,
        };
    });
}

/**
 * The snapshot once the application has settled: layers keep loading in the background after
 * `geoleaf:app:ready`, so it is read until two readings 500 ms apart agree.
 */
async function settledSnapshot(page: Page): Promise<Snapshot> {
    let previous: Snapshot | null = null;
    const deadline = Date.now() + TIMEOUT;
    while (Date.now() < deadline) {
        const current = await snapshot(page);
        if (previous && JSON.stringify(previous) === JSON.stringify(current)) return current;
        previous = current;
        await page.waitForTimeout(500);
    }
    throw new Error("the application never settled");
}

/** What the page must look like once the application is unmounted. */
async function expectEmpty(page: Page, label: string): Promise<void> {
    const empty = await page.evaluate(() => ({
        maps: (window as MountedWin).GeoLeaf.Core.listMaps(),
        canvases: document.querySelectorAll(".maplibregl-canvas").length,
        layerManagerEntries: document.querySelectorAll(".gl-layer-manager__item").length,
        interfaceParts: document.querySelectorAll('.gl-shell, [class*="gl-shell__"]').length,
        filterPanels: document.querySelectorAll("#gl-filter-panel").length,
        registryArmed: (window as MountedWin).GeoLeaf.registry.isInitialized(),
        managedListeners: (window as MountedWin).GeoLeaf.Utils.events.getCount(),
    }));
    expect(empty, `${label}: the unmounted application left something`).toEqual({
        maps: [],
        canvases: 0,
        layerManagerEntries: 0,
        interfaceParts: 0,
        filterPanels: 0,
        registryArmed: false,
        managedListeners: 0,
    });
}

/** The other profile mounted on the page: a deliverable one that is not the profile booted. */
const OTHER_PROFILE = otherDeliverableProfile();
/** A profile's sprite prefixes its symbol ids with the profile's id, its leading `_` aside. */
const OWN = `${REFERENCE_PROFILE.replace(/^_/, "")}-`;
const THEIRS = `${OTHER_PROFILE}-`;
/** The layer the profile's taxonomy classifies: its points are drawn with the sprite's icons. */
const ICON_LAYER = boundTaxonomy({ geometry: "point" }, "une couche de points").layer;

test.describe("71-mount-remount — the application, unmounted and mounted again", () => {
    test("ten mount → unmount cycles give the whole application back, without a leak", async ({
        page,
    }) => {
        test.setTimeout(300_000);
        const pageErrors: string[] = [];
        page.on("pageerror", (e) => pageErrors.push(e.message));
        await installSignals(page);
        await installListenerProbe(page);
        await bootPage(page);

        // S0 is the application `init.js` booted — no teardown has run yet, so nothing a teardown
        // forgot can be in it. Every mount must reproduce it, the first included: the takeover
        // unmounts that application, and a reset it misses shows on the very first mount.
        const s0 = await settledSnapshot(page);
        // Non-vacuity: S0 is a real application, not a bare map that would match another one.
        expect(s0.maps).toEqual([MAP_ID]);
        expect(s0.layerManagerEntries, "S0 has no layer-manager entry").toBeGreaterThan(0);
        expect(s0.styleLayers, "S0 has no style layer").toBeGreaterThan(0);
        expect(s0.basemap, "S0 has no active basemap").not.toBeNull();
        expect(s0.modules, "S0 runs no capability").toContain("legend");
        expect(s0.headers).toBe(1);
        expect(s0.panes, "left, right and bottom").toBe(3);

        await mountAndWait(page);
        expect(
            await settledSnapshot(page),
            "the takeover gave the booted application back"
        ).toEqual(s0);

        const CYCLES = 10;
        const counts: number[] = [];
        for (let i = 1; i <= CYCLES; i++) {
            await page.evaluate(() => (window as MountedWin).__glHandle.unmount());
            await expectEmpty(page, `cycle ${i}`);

            await mountAndWait(page);
            expect(await settledSnapshot(page), `cycle ${i}: the application came back`).toEqual(
                s0
            );
            // One `app:ready` per boot: the page's, the takeover's, and one per cycle.
            expect(
                await page.evaluate(() => (window as MountedWin).__glReady),
                `cycle ${i}: app:ready`
            ).toBe(i + 2);
            counts.push(await liveListenersBesideRequests(page));
        }

        // Judged on the series, as in `10-lifecycle`: a leak drifts, jitter does not.
        //
        // ⚠️ EVERY TARGET BUT THE `AbortSignal`. The map engine posts an `abort` listener on a
        // signal per request, and the signal stays live until its request is let go of: their
        // number is a reading of the requests in flight at an arbitrary instant. A profile that
        // loads a whole planet keeps a varying handful of them — measured here, the full count
        // moved by up to nine from one cycle to the next and fell back, every unit of it an
        // `AbortSignal`. What stays counted: the window, the document, the attached nodes, and
        // the targets that are no node — workers, media queries, the service worker.
        const JITTER = 2;
        const first = counts[0] ?? 0;
        expect(first, "listener probe observed nothing — it is not wired").toBeGreaterThan(50);
        expect(
            Math.max(...counts) - first,
            `live listeners drifted across ${CYCLES} cycles: ${counts.join(", ")}`
        ).toBeLessThanOrEqual(JITTER);
        console.info(`[mount-remount] live listeners over ${CYCLES} cycles: ${counts.join(", ")}`);

        expect(await page.evaluate(() => (window as MountedWin).__glAborted)).toEqual([]);
        expect(pageErrors, `uncaught errors: ${pageErrors.join(" | ")}`).toEqual([]);
    });

    test("StrictMode — mount, unmount, mount in one tick: one boot, one map", async ({ page }) => {
        const pageErrors: string[] = [];
        page.on("pageerror", (e) => pageErrors.push(e.message));
        await installSignals(page);
        await bootPage(page);
        await mountAndWait(page);
        const readyBefore = await page.evaluate(() => (window as MountedWin).__glReady);

        const outcome = await page.evaluate(async (id) => {
            const first = (window as MountedWin).GeoLeaf.mount(id);
            void first.unmount();
            const second = (window as MountedWin).GeoLeaf.mount(id);
            await second.ready;
            const firstReady = await first.ready.then(
                () => "resolved",
                (e: MountError) => `${e.name}:${e.reason}`
            );
            await second.unmount();
            return { firstReady };
        }, MAP_ID);

        expect(outcome.firstReady).toBe("GeoLeafMountError:unmounted");
        // The takeover's mount was live when `first` came: the second is the only new boot.
        expect(await page.evaluate(() => (window as MountedWin).__glReady)).toBe(readyBefore + 1);
        await expectEmpty(page, "after the StrictMode sequence");
        expect(pageErrors, `uncaught errors: ${pageErrors.join(" | ")}`).toEqual([]);
    });

    test("unmounted while it starts: the boot ends, no map is left, ready says why", async ({
        page,
    }) => {
        const pageErrors: string[] = [];
        page.on("pageerror", (e) => pageErrors.push(e.message));
        await installSignals(page);
        await bootPage(page);
        await mountAndWait(page);
        await page.evaluate(() => (window as MountedWin).__glHandle.unmount());

        const outcome = await page.evaluate(async (id) => {
            const handle = (window as MountedWin).GeoLeaf.mount(id);
            // Wait for THIS boot to be under way — its configuration requested —, then leave.
            await new Promise<Event>((resolve) =>
                document.addEventListener("geoleaf:config:loaded", resolve, { once: true })
            );
            await handle.unmount();
            return handle.ready.then(
                () => "resolved",
                (e: MountError) => `${e.name}:${e.reason}`
            );
        }, MAP_ID);

        expect(outcome).toBe("GeoLeafMountError:unmounted");
        expect(await page.evaluate(() => (window as MountedWin).__glAborted)).toEqual([
            "unmounted",
        ]);
        await expectEmpty(page, "after an unmount during the boot");
        // Nothing of that boot reaches the page later: no map, no failure screen.
        await page.waitForTimeout(2000);
        await expectEmpty(page, "2 s later");
        expect(await page.locator(".gl-boot-failure").count()).toBe(0);
        expect(pageErrors, `uncaught errors: ${pageErrors.join(" | ")}`).toEqual([]);
    });

    test("boot() after unmount() starts the application again — it is no longer ignored", async ({
        page,
    }) => {
        const pageErrors: string[] = [];
        page.on("pageerror", (e) => pageErrors.push(e.message));
        await installSignals(page);
        await bootPage(page);
        await mountAndWait(page);
        const s0 = await settledSnapshot(page);
        await page.evaluate(() => (window as MountedWin).__glHandle.unmount());

        const readyBefore = await page.evaluate(() => (window as MountedWin).__glReady);
        await page.evaluate(() => (window as MountedWin).GeoLeaf.boot());
        await page.waitForFunction((n) => (window as MountedWin).__glReady > n, readyBefore, {
            timeout: TIMEOUT,
        });

        expect(await settledSnapshot(page)).toEqual(s0);
        expect(pageErrors, `uncaught errors: ${pageErrors.join(" | ")}`).toEqual([]);
    });

    // Another profile mounted on the same page gets ITS icons and ITS startup figures. The sprite
    // of the first profile stayed in the page, its presence made the second skip its own
    // injection, and the second map drew no icon; `onPerformanceMetrics` reported the previous
    // boot's duration. The two served profiles ship sprites whose symbol ids differ by prefix:
    // the profile's own id.
    test("another profile mounted after an unmount: its own sprite, its own icons, its own startup", async ({
        page,
        context,
    }) => {
        test.setTimeout(180_000);
        // A theme that shows the classified layer draws the icons this test judges; the
        // reference profile opens on another.
        const rewritten = await rewriteBundle(context, (bundle) => {
            bundle.themes.defaultTheme = themeShowing(ICON_LAYER.id).id;
        });
        const pageErrors: string[] = [];
        page.on("pageerror", (e) => pageErrors.push(e.message));
        await installSignals(page);
        await bootPage(page);

        /** Mounts `profile`, and reads what the page holds once its icons are registered. */
        const mountProfile = (profile: string, prefix: string | null): Promise<Mounted> =>
            page.evaluate(
                async ({ id, profile, prefix }) => {
                    const G = (window as MountedWin).GeoLeaf;
                    await (window as Partial<MountedWin>).__glHandle?.unmount();
                    const metrics: Metrics[] = [];
                    const before = performance.now();
                    const handle = G.mount(id, {
                        profile,
                        onPerformanceMetrics: (m) => {
                            metrics.push(m);
                        },
                    });
                    Object.assign(window, { __glHandle: handle });
                    await handle.ready;
                    const elapsed = performance.now() - before;
                    const native = handle.getMap().getNativeMap();
                    // The sprite is asked for after `ready` (the legend, layer by layer), and the
                    // icons register once the POI layers have data: give both time, bounded.
                    const deadline = Date.now() + 30_000;
                    const settled = (): boolean =>
                        document.querySelector("svg[data-geoleaf-sprite]") !== null &&
                        (!prefix || native.listImages().some((i) => i.startsWith(prefix)));
                    while (Date.now() < deadline && !settled()) {
                        await new Promise((r) => setTimeout(r, 200));
                    }
                    const roots = Array.from(document.querySelectorAll("svg[data-geoleaf-sprite]"));
                    return {
                        roots: roots.length,
                        symbols: roots.flatMap((r) =>
                            Array.from(r.querySelectorAll("symbol[id]")).map((s) => s.id)
                        ),
                        images: native.listImages(),
                        metrics,
                        elapsed,
                    };
                },
                { id: MAP_ID, profile, prefix }
            );

        // `drawsIcons`: the theme the profile starts on shows a layer with icons on the map. The
        // reference profile's is made to; the other profile's is taken as shipped, so only its
        // sprite is judged — and the reference profile is judged again AFTER it, which is where
        // a sprite left in the page showed.
        const ours = { profile: REFERENCE_PROFILE, own: OWN, other: THEIRS, drawsIcons: true };
        const theirs = { profile: OTHER_PROFILE, own: THEIRS, other: OWN, drawsIcons: false };
        const runs = [ours, theirs, ours];
        for (const { profile, own, other, drawsIcons } of runs) {
            const got = await mountProfile(profile, drawsIcons ? own : null);
            const where = `${profile} mounted`;
            expect(got.roots, `${where}: sprite roots in the page`).toBe(1);
            expect(got.symbols.length, `${where}: its sprite has symbols`).toBeGreaterThan(0);
            expect(
                got.symbols.filter((s) => !s.startsWith(own)),
                `${where}: symbols of another sprite`
            ).toEqual([]);
            if (drawsIcons)
                expect(
                    got.images.some((i) => i.startsWith(own)),
                    `${where}: its icons on the map — images: ${got.images.slice(0, 15).join(", ")}`
                ).toBe(true);
            expect(
                got.images.filter((i) => i.startsWith(other)),
                `${where}: the other profile's icons on the map`
            ).toEqual([]);
            expect(got.metrics, `${where}: one metrics report`).toHaveLength(1);
            const startupTotalMs = got.metrics[0]?.startupTotalMs ?? null;
            expect(startupTotalMs, `${where}: startupTotalMs`).not.toBeNull();
            expect(
                startupTotalMs,
                `${where}: startupTotalMs measures THIS boot`
            ).toBeLessThanOrEqual(got.elapsed);
        }

        expect(rewritten.served, "le bundle servi n'a pas été réécrit").toBeGreaterThan(0);
        await page.evaluate(() => (window as MountedWin).__glHandle.unmount());
        expect(
            await page.locator("svg[data-geoleaf-sprite]").count(),
            "a sprite root left after unmount()"
        ).toBe(0);
        expect(pageErrors, `uncaught errors: ${pageErrors.join(" | ")}`).toEqual([]);
    });
});
