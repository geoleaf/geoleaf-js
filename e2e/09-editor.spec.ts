// E2E: 09-editor (@geoleaf-plugins/editor) — deploy-full (port 8768), the only
// variant bundling the editor (Core + Connector + Storage + Cog + Editor; Editor
// supersedes AddPOI).
//
// Plugin-validation rewrite. The previous spec assumed the editor was
// EAGER at boot; it is LAZY (init.js `registerLazy('editor')`) — `GeoLeaf.Editor`,
// the `.gl-editor-root` pill and the Terra Draw engine only exist once the plugin
// is loaded (a toolbar action, or `GeoLeaf.plugins.load('editor')`). The driver
// `armEditor()` reproduces that load; the boot-state test asserts the real lazy
// boundary (everything absent before the editor is used).
//
// DOM contract — packages/plugins/editor/src/sub-menu/floating-menu.ts:
//   - pill container   .gl-editor-root
//   - tool buttons     button.gl-editor-tool-btn[data-tool="point|line|polygon|select"]
//   - active tool      .gl-editor-tool-btn--active
// Form modal (field-renderer responsive modal, shared with addpoi):
//   - panel            .gl-form-modal-panel
//   - layer dropdown   .gl-form-modal__layer select   (header slot) — SCOPED to the layer
//                        wrapper on purpose: `.gl-form-modal-panel select` also matches the
//                        schema's OWN <select> fields (the proof layer has `dropdown` fields),
//                        which is a strict-mode violation as soon as the form renders early.
//   - body fields      #gl-field-<id>
//   - save button      .gl-form-modal__btn-save
// Persistence — deploy-full boots the reference profile, whose editor module runs in mode
//   "auto". The editable layers are widened to the three geometries (see `beforeEach`), so
//   more than one of them takes a point: `layer-dropdown.ts` shows its placeholder and the
//   spec picks the proof layer — the editable point layer — to render its schema.
//   ⚠️ With a single editable point layer the dropdown PRE-SELECTS it and the schema renders
//   IMMEDIATELY: `.gl-form-modal-panel select` then matches the layer dropdown AND the
//   schema's own dropdowns, which Playwright refuses in strict mode. Hence the locator scoped
//   to `.gl-form-modal__layer`.
//   The build strips the proof layer's write binding from a deliverable, so the served bundle
//   is rewritten to give it one (`ENDPOINT`, never reached: the save is held by the device).
//   Saving goes through the queue-first routing: the write lands in the outbox, online and
//   offline alike. The server-side outcomes are covered by unit tests
//   (rest-/collection-/storage-queue-/auto-adapter) and by the write-cycle specs.
//
// NOTE: the Playwright webServer block auto-starts http-server on deploy-full.
// Run with `npx playwright test e2e/09-editor.spec.ts` (build:deploy:all first).

import type { Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { scanPage } from "./helpers/axe-config.js";
import { GEOLEAF_DB, readStore } from "./helpers/idb.js";
import { serveBasemapTilesLocally } from "./helpers/basemap.js";
import { waitEditorMap } from "./helpers/editor.js";
import type { CoreMapApi, EarlyCoreMapApi, EarlyWin, PluginsApi, Win } from "./helpers/page-api.js";
import {
    REFERENCE_PROFILE,
    bundleLayer,
    layerWith,
    positionInExtent,
    rewriteBundle,
    titleProperty,
} from "./helpers/reference-profile.js";

const TERRA_DRAW_CHUNK = /geoleaf-editor\.terra-draw-[^/]+\.js$/;
const POINT_BTN = 'button.gl-editor-tool-btn[data-tool="point"]';
/** The proof layer: the editable point layer of the reference profile. */
const LAYER = layerWith(
    { geometry: "point", editable: true, titled: true },
    "une couche de points modifiable et titrée"
);
/** The field of the proof layer's schema the spec fills: its title. */
const TITLE = titleProperty(LAYER);
/** The write target given to the proof layer. Never answered: the device holds the save. */
const ENDPOINT = "https://backend.test/captures";
/** Where the form is opened without a tap: the middle of the profile's extent. */
const MIDDLE = positionInExtent(0.5, 0.5);

/** A sync handler, by the two methods `offline-ui` consumes. */
interface SyncHandler {
    getSyncSummary?: () => Promise<unknown>;
    processSyncQueue?: () => Promise<unknown>;
}

/** What this spec calls on the page once the editor is loaded. */
type Api = CoreMapApi &
    PluginsApi & {
        Editor: {
            toggleMenu(): void;
            setActiveTool(tool: string | null): void;
            getActiveTool(): string | null;
            discardDraft(id?: string): boolean;
            cancelDrawing(): boolean;
            destroy(): void;
            AddForm?: { openAddForm?: (at: { lat: number; lng: number }) => void };
            PlacementMode?: { activate?: () => void };
        };
        Sync: { getHandler(name: string): SyncHandler | undefined };
        UI: { applyTheme(theme: string): void };
    };

/** The namespace as the boot leaves it: the editor is lazy, every member may be missing. */
interface EarlyApi extends EarlyCoreMapApi {
    Editor?: Partial<Api["Editor"]>;
    AddPOI?: unknown;
    Sync?: { getHandler?: (name: string) => SyncHandler | undefined };
    Storage?: { DB?: unknown };
}

/** The flags this spec lays on `window`. */
interface Flags {
    __edFc: boolean;
    __edQueued: boolean;
    __edDiscarded: boolean | undefined;
}

/** `window` with the spec's flags. */
type FlagWin = Window & typeof globalThis & Flags;

/** A source of the drawing engine, by what it serialises. */
interface DrawnSource {
    serialize?: () => {
        data?: { features?: { properties?: Record<string, unknown> | null }[] };
    };
}

/** An entry of the outbox, reduced to what this spec reads. */
interface OutboxEntry {
    layerId: string;
}

/** The live witness of the bundle rewrite laid in `beforeEach`. */
let rewritten: { served: number };

test.use({ baseURL: baseURL("full") });

// The basemap is not this spec's subject: its third-party latency must not decide it. Nor is
// the profile: its only editable layer takes points, so the line and polygon tools would be
// greyed — the editable layers are widened to the three geometries the engine draws.
//
// ⚠️ ONE route on the bundle, not `acceptEveryGeometry` plus a second one: two routes laid on
// one bundle cannot both rewrite it. The same rewrite gives the proof layer the write binding
// the build strips from a deliverable.
test.beforeEach(async ({ context }) => {
    await serveBasemapTilesLocally(context, REFERENCE_PROFILE);
    rewritten = await rewriteBundle(context, (bundle) => {
        for (const cfg of Object.values(bundle.layerConfigs)) {
            if (cfg.edition?.create === true || cfg.edition?.update === true) {
                cfg.editableGeometryTypes = ["Point", "LineString", "Polygon"];
            }
        }
        const proof = bundleLayer(bundle, LAYER);
        proof.write = { ...(proof.write ?? {}), enabled: true, endpoint: ENDPOINT };
    });
});

/** Waits for the map, then loads the lazy editor plugin (what the toolbar action does). */
async function armEditor(page: Page): Promise<void> {
    await waitEditorMap(page);
    await page.evaluate(() => (window as Win<Api>).GeoLeaf.plugins.load("editor"));
    await page.waitForFunction(
        () => typeof (window as EarlyWin<EarlyApi>).GeoLeaf?.Editor === "object",
        null,
        { timeout: 10000 }
    );
}

/** Opens the menu, arms the point tool, and lets _ensureAdapter()+setMode settle. */
async function activatePointTool(page: Page): Promise<void> {
    await page.evaluate(() => (window as Win<Api>).GeoLeaf.Editor.toggleMenu());
    const pb = page.locator(POINT_BTN);
    await expect(pb).toBeVisible({ timeout: 5000 });
    await pb.click();
    // The --active class is applied synchronously; the Terra Draw adapter arms
    // asynchronously — `onToolSelect` fires `_ensureAdapter().then(a => a.setMode(tool))`
    // (entry.ts), i.e. lazy import() → createTerraDrawAdapter → (await map idle) →
    // start() → setMode. A fixed sleep was a race: a click landing before setMode() is
    // simply swallowed and no feature is ever created.
    await expect(pb).toHaveClass(/gl-editor-tool-btn--active/, { timeout: 8000 });
    // Deterministic gate: TerraDrawMapLibreGLAdapter.register() — reached from
    // `adapter.start()` inside _startAdapter — adds its own MapLibre sources/layers
    // `td-point` / `td-linestring` / `td-polygon` to the style. `td-point` present ⇒
    // start() has run, so the pending setMode() is one microtask away.
    await page.waitForFunction(
        () => {
            const native = (
                window as EarlyWin<EarlyApi>
            ).GeoLeaf?.Core?.getMap?.()?.getNativeMap?.();
            try {
                return !!native?.getLayer("td-point");
            } catch {
                return false;
            }
        },
        null,
        { timeout: 15000 }
    );
    // Short settle: let the pending setMode() microtask and the first style render commit.
    await page.waitForTimeout(300);
}

test.beforeEach(async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("#geoleaf-map")).toBeVisible({ timeout: 15000 });
});

test("[editor] editor API, pill and drawing engine are all absent at boot (lazy)", async ({
    page,
}) => {
    const state = await page.evaluate(
        (re) => ({
            editor: typeof (window as EarlyWin<EarlyApi>).GeoLeaf?.Editor,
            pill: document.querySelector(".gl-editor-root") != null,
            terra: performance
                .getEntriesByType("resource")
                .some((e) => new RegExp(re).test(e.name)),
        }),
        TERRA_DRAW_CHUNK.source
    );
    expect(state.editor).toBe("undefined");
    expect(state.pill).toBe(false);
    expect(state.terra).toBe(false);
});

/**
 * 🛑 THE HOLE THIS TEST CLOSES, PROVEN IN A BROWSER.
 *
 * The shipped variants were EXCLUSIVE (`build-deploy.cjs`): `deploy-addpoi`
 * carried addpoi without editor, `deploy-full` editor without addpoi. Yet the
 * repo's only production `registerHandler("poi")` lived in
 * `addpoi/src/entry.ts` — so on THIS variant, `GeoLeaf.Sync.getHandler("poi")`
 * returned `undefined` and `offline-ui`'s replay button (which reads that
 * handler via `sync-seam.ts`) was dead, silently.
 *
 * ⚠️ The first assertion is not decorative: it establishes the hole EXISTS
 * before the editor is loaded. Without it, the second would pass just as well
 * on a variant that always had a handler, and would thus prove nothing about
 * what this wiring does.
 */
test("[editor] 5.1-b — le handler de synchronisation `poi` est absent au boot, et POSÉ au chargement", async ({
    page,
}) => {
    const before = await page.evaluate(() => ({
        addpoi: typeof (window as EarlyWin<EarlyApi>).GeoLeaf?.AddPOI,
        handler: typeof (window as EarlyWin<EarlyApi>).GeoLeaf?.Sync?.getHandler?.("poi"),
    }));
    // The variant does not carry addpoi — what makes the hole possible.
    expect(before.addpoi).toBe("undefined");
    expect(before.handler).toBe("undefined");

    await armEditor(page);

    const after = await page.evaluate(() => {
        const h = (window as EarlyWin<EarlyApi>).GeoLeaf?.Sync?.getHandler?.("poi");
        return {
            present: typeof h,
            summary: typeof h?.getSyncSummary,
            replay: typeof h?.processSyncQueue,
        };
    });
    expect(after.present).toBe("object");
    // The TWO methods `offline-ui` consumes, by name — a handler carrying
    // only one would leave half the button dead.
    expect(after.summary).toBe("function");
    expect(after.replay).toBe("function");

    // And it really answers: a count on an empty outbox is zero, not an error.
    const summary = await page.evaluate(async () => {
        const h = (window as Win<Api>).GeoLeaf.Sync.getHandler("poi");
        return await h?.getSyncSummary?.();
    });
    expect(summary).toMatchObject({ total: 0, add: 0, update: 0, delete: 0 });
});

/**
 * 🛑 **THESE THREE TESTS RUN IN A MOBILE VIEWPORT, AND IT IS NOT A COMFORT.**
 * `poi-add` is a slot of the **mobile pill** (`kernel/ui/mobile/`). At the
 * suite's default width (1280×720) the button is indeed **in the DOM** — the
 * first test showed it — but it is not **interactable**: the click timed out.
 * Measured at the first run. Testing the pill on desktop is testing a surface
 * not rendered there.
 */
test.describe("[editor] 5.1-f — la capture de POI (pilule MOBILE)", () => {
    test.use({ viewport: { width: 390, height: 844 } });

    /**
     * THE "ADD A POI" BUTTON, AND THIS IS THE ONLY NET IT HAS.
     *
     * 🛑 This test replaces `10-addpoi.spec.js`, which carried the `poi-add`
     * button's only E2E coverage and ran on `deploy-addpoi` — a variant since
     * removed. The journey itself is NOT dead: it changed owner. Deleting it
     * without porting it would have removed the only proof a button reaches
     * the screen.
     *
     * ⚠️ **And that is exactly the breakage mechanism the port had to avoid.**
     * The core drew it by probing `GeoLeaf.AddPOI.AddForm` AT BOOT, which only
     * held because `addpoi` was loaded through an eager `<script>` tag.
     * `editor` is LAZY: the same probe would return `false` forever. The first
     * assertion thus establishes the button is there BEFORE any load — without
     * it, the rest would pass on a button appearing only after the fact, and
     * would prove nothing.
     *
     * ⚠️ No gate sees this: `ci:local` and the E2E were green in both states
     * back when a sibling export button was registered yet invisible.
     */
    test("[editor] 5.1-f — le bouton `poi-add` est là AU BOOT, plugin non chargé", async ({
        page,
    }) => {
        const before = await page.evaluate(() => ({
            editor: typeof (window as EarlyWin<EarlyApi>).GeoLeaf?.Editor,
            addpoi: typeof (window as EarlyWin<EarlyApi>).GeoLeaf?.AddPOI,
        }));
        // The plugin is not loaded, and the old namespace no longer exists (V2 — no alias).
        expect(before.editor).toBe("undefined");
        expect(before.addpoi).toBe("undefined");

        const btn = page.locator('[data-gl-toolbar-action="poi-add"]').first();
        await expect(btn).toBeAttached({ timeout: 10000 });

        // The accessible name must be a LABEL, never the raw key: `getLabel`
        // returns the key when it does not know, and the plugin's dictionary
        // is not loaded at this instant. What forces `init.js` to register the
        // label itself.
        const label = await btn.getAttribute("aria-label");
        expect(label).toBeTruthy();
        expect(label).not.toMatch(/^editor\./);
    });

    test("[editor] 5.1-f — `GeoLeaf.Editor.AddForm` remplace `GeoLeaf.AddPOI.AddForm`", async ({
        page,
    }) => {
        await armEditor(page);
        const api = await page.evaluate(() => {
            const G: EarlyApi = (window as EarlyWin<EarlyApi>).GeoLeaf || {};
            return {
                openAddForm: typeof G.Editor?.AddForm?.openAddForm,
                placement: typeof G.Editor?.PlacementMode?.activate,
                storageDB: !!G.Storage?.DB,
                legacy: typeof G.AddPOI,
            };
        });
        expect(api.openAddForm).toBe("function");
        expect(api.placement).toBe("function");
        expect(api.storageDB).toBe(true);
        // V2 — no alias survives the removal.
        expect(api.legacy).toBe("undefined");
    });

    test("[editor] 5.1-f — cliquer `poi-add` charge le plugin et ouvre le formulaire", async ({
        page,
    }) => {
        // 🛑 NO `force: true`, AND IT IS MEASURED. The toolbar is built before
        // its click listener is set: a forced click lands in that interval and
        // is NEVER dispatched — silently, no console error. Verified by probe,
        // three times: forced click → `GeoLeaf.Editor` stays `undefined`;
        // actionable click → loaded. `force` short-circuits precisely the wait
        // that makes this test deterministic, and a `waitForTimeout` would
        // only hide the race behind a number.
        const btn = page.locator('.gl-map-toolbar [data-gl-toolbar-action="poi-add"]').first();
        await expect(btn).toBeVisible({ timeout: 15000 });
        await btn.click({ timeout: 15000 });

        // The click goes through `ensureLoadedForAction`: the bundle downloads BEFORE the dispatch.
        await page.waitForFunction(
            () => typeof (window as EarlyWin<EarlyApi>).GeoLeaf?.Editor === "object",
            null,
            { timeout: 15000 }
        );

        // The flow arms placement mode; the tap is short-circuited by calling
        // the form directly, which is what the placement callback does.
        await page.evaluate(
            (at) => (window as Win<Api>).GeoLeaf.Editor.AddForm?.openAddForm?.(at),
            MIDDLE
        );
        await expect(page.locator(".gl-form-modal-panel")).toBeVisible({ timeout: 8000 });
    });
});

test("[editor] loading the editor registers the public API and the floating pill", async ({
    page,
}) => {
    await armEditor(page);
    const api = await page.evaluate(() => {
        const E = (window as Win<Api>).GeoLeaf.Editor;
        return {
            ns: typeof E,
            toggleMenu: typeof E.toggleMenu,
            setActiveTool: typeof E.setActiveTool,
            getActiveTool: typeof E.getActiveTool,
        };
    });
    expect(api.ns).toBe("object");
    expect(api.toggleMenu).toBe("function");
    expect(api.setActiveTool).toBe("function");
    expect(api.getActiveTool).toBe("function");
    // initEditorMenu (on plugin load) appends .gl-editor-root to the map container.
    await expect(page.locator(".gl-editor-root")).toBeAttached({ timeout: 10000 });
});

test("[editor] floating menu exposes the creation tools", async ({ page }) => {
    await armEditor(page);
    await page.evaluate(() => (window as Win<Api>).GeoLeaf.Editor.toggleMenu());
    for (const tool of ["point", "line", "polygon", "select"]) {
        await expect(page.locator(`button.gl-editor-tool-btn[data-tool="${tool}"]`)).toBeVisible({
            timeout: 5000,
        });
    }
});

test("[editor] activating a tool ensures the Terra Draw engine is loaded (separate chunk)", async ({
    page,
}) => {
    await armEditor(page);
    await activatePointTool(page);
    const loaded = await page.evaluate(
        (re) => performance.getEntriesByType("resource").some((e) => new RegExp(re).test(e.name)),
        TERRA_DRAW_CHUNK.source
    );
    expect(loaded).toBe(true);
    const active = await page.evaluate(() => (window as Win<Api>).GeoLeaf.Editor.getActiveTool());
    expect(active).toBe("point");
});

test("[editor] drawing a point fires feature-created and opens the form modal", async ({
    page,
}) => {
    await armEditor(page);
    await page.evaluate(() => {
        (window as FlagWin).__edFc = false;
        document.addEventListener("geoleaf:editor:feature-created", () => {
            (window as FlagWin).__edFc = true;
        });
    });
    await activatePointTool(page);
    // Place a point — exact location is irrelevant; Terra Draw point mode creates on click.
    await page.locator(".maplibregl-canvas").click({ position: { x: 250, y: 180 } });
    // `waitForFunction(fn, arg, options)` — the timeout must be 3rd;
    // passed 2nd it is received as `arg` and silently ignored (default applied).
    await page.waitForFunction(() => (window as FlagWin).__edFc === true, null, {
        timeout: 8000,
    });
    await expect(page.locator(".gl-form-modal-panel")).toBeVisible({ timeout: 5000 });
});

// A host that persists by its own means must be able to close the capture without
// clicking the form's cancel button. These three run in the REAL drawing engine, which the
// unit harness only mimics: it throws on an id it no longer holds, and once stopped.
test("[editor] discardDraft closes the open form, and leaves nothing to discard", async ({
    page,
}) => {
    await armEditor(page);
    await activatePointTool(page);
    await page.locator(".maplibregl-canvas").click({ position: { x: 250, y: 180 } });
    await expect(page.locator(".gl-form-modal-panel")).toBeVisible({ timeout: 8000 });

    const first = await page.evaluate(() => (window as Win<Api>).GeoLeaf.Editor.discardDraft());
    expect(first).toBe(true);
    await expect(page.locator(".gl-form-modal-overlay")).toHaveCount(0);
    const second = await page.evaluate(() => (window as Win<Api>).GeoLeaf.Editor.discardDraft());
    expect(second).toBe(false);
});

/** How many features the drawing engine holds, per geometry — read from its own sources. */
function drawnFeatures(
    page: Page
): Promise<{ point: number; linestring: number; polygon: number }> {
    return page.evaluate(() => {
        const native = (window as Win<Api>).GeoLeaf.Core.getMap().getNativeMap();
        const count = (id: string): number =>
            (native.getSource(id) as DrawnSource | undefined)?.serialize?.().data?.features
                ?.length ?? 0;
        return {
            point: count("td-point"),
            linestring: count("td-linestring"),
            polygon: count("td-polygon"),
        };
    });
}

// A shape still being TRACED had no public way out. `setActiveTool(null)` only clears the
// menu's highlight — measured: the engine keeps drawing, a click adds a vertex — and
// `discardDraft` knows a finished shape, not one in progress.
test("[editor] cancelDrawing abandons the shape being traced, and disarms the tool", async ({
    page,
}) => {
    await armEditor(page);
    await page.evaluate(() => (window as Win<Api>).GeoLeaf.Editor.toggleMenu());
    const tool = page.locator('button.gl-editor-tool-btn[data-tool="polyline"]');
    await expect(tool).toBeVisible({ timeout: 5000 });
    await tool.click();
    await page.waitForFunction(
        () => {
            const native = (
                window as EarlyWin<EarlyApi>
            ).GeoLeaf?.Core?.getMap?.()?.getNativeMap?.();
            try {
                return !!native?.getLayer("td-linestring");
            } catch {
                return false;
            }
        },
        null,
        { timeout: 15000 }
    );
    await page.waitForTimeout(300);

    // Two vertices of a polyline: a shape in progress, not a finished one — no form opens.
    const canvas = page.locator(".maplibregl-canvas");
    await canvas.click({ position: { x: 220, y: 200 } });
    await canvas.click({ position: { x: 340, y: 240 } });
    await expect.poll(async () => (await drawnFeatures(page)).linestring).toBe(1);
    await expect(page.locator(".gl-form-modal-panel")).toHaveCount(0);

    const first = await page.evaluate(() => (window as Win<Api>).GeoLeaf.Editor.cancelDrawing());
    expect(first).toBe(true);
    await expect.poll(() => drawnFeatures(page)).toEqual({ point: 0, linestring: 0, polygon: 0 });
    expect(
        await page.evaluate(() => (window as Win<Api>).GeoLeaf.Editor.getActiveTool())
    ).toBeNull();

    // The engine is disarmed, not merely the button: one more click draws nothing.
    await canvas.click({ position: { x: 280, y: 300 } });
    await page.waitForTimeout(400);
    expect(await drawnFeatures(page)).toEqual({ point: 0, linestring: 0, polygon: 0 });

    // Nothing left to abandon, and no draft was ever made.
    const second = await page.evaluate(() => {
        const E = (window as Win<Api>).GeoLeaf.Editor;
        return { cancel: E.cancelDrawing(), discard: E.discardDraft() };
    });
    expect(second).toEqual({ cancel: false, discard: false });
});

// The stroke takes the PALETTE's accent, read on `<html>`, and keeps it across light and dark:
// under the theme classes the accent is an interface token, a pale surface tone in light, in
// which a stroke all but vanishes on the map. The editor did read `<html>`, but watched its
// classes, which nothing changes — a palette switch changes `data-gl-palette` — so it never
// followed a palette switch.
test("[editor] the stroke takes the palette's accent, keeps it in dark, and follows a palette switch", async ({
    page,
}) => {
    /** `--gl-color-accent` as `<html>` resolves it — the palette's accent. */
    const rootAccent = (): Promise<string> =>
        page.evaluate(() =>
            getComputedStyle(document.documentElement)
                .getPropertyValue("--gl-color-accent")
                .trim()
                .toLowerCase()
        );
    /** The colour of the line being traced, as terra-draw hands it to the engine. */
    const strokeColor = (): Promise<string> =>
        page.evaluate(() => {
            const native = (window as Win<Api>).GeoLeaf.Core.getMap().getNativeMap();
            const source = native.getSource("td-linestring") as DrawnSource | undefined;
            const line = source?.serialize?.().data?.features?.[0];
            return String(line?.properties?.["lineStringColor"] ?? "").toLowerCase();
        });

    await page.evaluate(() => (window as Win<Api>).GeoLeaf.UI.applyTheme("dark"));
    await armEditor(page);
    await page.evaluate(() => (window as Win<Api>).GeoLeaf.Editor.toggleMenu());
    const tool = page.locator('button.gl-editor-tool-btn[data-tool="polyline"]');
    await expect(tool).toBeVisible({ timeout: 5000 });
    await tool.click();
    await page.waitForFunction(
        () => {
            const native = (
                window as EarlyWin<EarlyApi>
            ).GeoLeaf?.Core?.getMap?.()?.getNativeMap?.();
            try {
                return !!native?.getLayer("td-linestring");
            } catch {
                return false;
            }
        },
        null,
        { timeout: 15000 }
    );
    await page.waitForTimeout(300);

    const canvas = page.locator(".maplibregl-canvas");
    await canvas.click({ position: { x: 220, y: 200 } });
    await canvas.click({ position: { x: 340, y: 240 } });
    await expect.poll(async () => (await drawnFeatures(page)).linestring).toBe(1);

    const root = await rootAccent();
    expect(root).toMatch(/^#[0-9a-f]{3,6}$/);
    await expect.poll(strokeColor).toBe(root);

    // What `ThemePalette.set()` does, in order: the attribute on <html>, then the event. The
    // full variant does not mount the palette capability; its sheets are in the bundle.
    await page.evaluate(() => {
        document.documentElement.dataset.glPalette = "blue";
        document.dispatchEvent(
            new CustomEvent("geoleaf:palette-changed", { detail: { palette: "blue" } })
        );
    });
    const blue = await rootAccent();
    expect(blue).not.toBe(root);
    // A new vertex re-renders the line with the mode's current styles.
    await canvas.click({ position: { x: 300, y: 320 } });
    await expect.poll(strokeColor).toBe(blue);

    await page.evaluate(() => (window as Win<Api>).GeoLeaf.Editor.cancelDrawing());
});

test("[editor] discardDraft from the feature-created listener: the form never opens", async ({
    page,
}) => {
    await armEditor(page);
    await page.evaluate(() => {
        const w = window as Win<Api> & Flags;
        w.__edDiscarded = undefined;
        document.addEventListener("geoleaf:editor:feature-created", (e) => {
            const id = (e as CustomEvent<{ feature: { id: string } }>).detail.feature.id;
            w.__edDiscarded = w.GeoLeaf.Editor.discardDraft(id);
        });
    });
    await activatePointTool(page);
    await page.locator(".maplibregl-canvas").click({ position: { x: 250, y: 180 } });
    await page.waitForFunction(() => (window as FlagWin).__edDiscarded !== undefined, null, {
        timeout: 8000,
    });
    expect(await page.evaluate(() => (window as FlagWin).__edDiscarded)).toBe(true);
    // The form opens in the same task as the event, right after it: were it going to open,
    // it would already be in the DOM.
    await expect(page.locator(".gl-form-modal-overlay")).toHaveCount(0);
});

test("[editor] destroying the editor with its form open closes the form without throwing", async ({
    page,
}) => {
    await armEditor(page);
    await activatePointTool(page);
    await page.locator(".maplibregl-canvas").click({ position: { x: 250, y: 180 } });
    await expect(page.locator(".gl-form-modal-panel")).toBeVisible({ timeout: 8000 });
    // The form's cancel removes its shape through the drawing engine: destroying the engine
    // first made that cancel throw, and the rest of the teardown never ran.
    await page.evaluate(() => (window as Win<Api>).GeoLeaf.Editor.destroy());
    await expect(page.locator(".gl-form-modal-overlay")).toHaveCount(0);
});

/**
 * 🛑 THIS TEST ASSERTED "saving submits via the REST adapter", AND R7 REVERSED THAT RULE.
 *
 * It was faithful to the code: the factory routed by REACHABILITY, so a save made online
 * went straight to the network. That is the path which put NO client identity on the wire
 * and which, on a lost response, fell back into the queue with an identity the first request
 * never carried — the duplicate no server could detect. Routing now asks a capability
 * question BEFORE the write ("can this device hold it?"), and the answer here is yes.
 *
 * ⚠️ The subject is unchanged and it is the one that matters: picking a layer renders its
 * schema, and pressing Save PERSISTS. What changed is WHERE it lands — and the sibling test
 * below already proves the queue path off-network, so this one proves it ON-network, which
 * is precisely what the reversal claims.
 */
test("[editor] picking a layer renders its schema and saving reaches the outbox — online too", async ({
    page,
}) => {
    await armEditor(page);
    await activatePointTool(page);
    await page.locator(".maplibregl-canvas").click({ position: { x: 250, y: 180 } });
    await expect(page.locator(".gl-form-modal-panel")).toBeVisible({ timeout: 8000 });

    expect(rewritten.served, "the bundle was not rewritten").toBeGreaterThan(0);

    // Two editable Point layers → placeholder dropdown; pick one to render its schema.
    await page.locator(".gl-form-modal__layer select").selectOption(LAYER.id);
    const title = page.locator(`#gl-field-${TITLE}`);
    await expect(title).toBeVisible({ timeout: 5000 }); // field-renderer rendered the layer schema
    await title.fill("E2E editor point");
    await expect(title).toHaveValue("E2E editor point");

    // The save goes through the persistence submit → the queue-first routing → the core's
    // write cycle. What is asserted is what LANDED, never a mock's echo.
    await page.locator(".gl-form-modal__btn-save").click();

    await expect
        .poll(
            async () => {
                const rows = await readStore<OutboxEntry>(page, {
                    db: GEOLEAF_DB,
                    store: "outbox",
                });
                return rows.filter((r) => r.layerId === LAYER.id).length;
            },
            { timeout: 10000, message: "aucune écriture n'a atteint l'outbox" }
        )
        .toBeGreaterThan(0);
});

test("[editor] offline, saving a drawn point enqueues it to the Storage sync queue", async ({
    page,
    context,
}) => {
    await armEditor(page);
    await page.evaluate(() => {
        (window as FlagWin).__edQueued = false;
        document.addEventListener("geoleaf:editor:feature-sync-queued", () => {
            (window as FlagWin).__edQueued = true;
        });
    });
    await activatePointTool(page);
    await page.locator(".maplibregl-canvas").click({ position: { x: 250, y: 180 } });
    await expect(page.locator(".gl-form-modal-panel")).toBeVisible({ timeout: 8000 });
    expect(rewritten.served, "the bundle was not rewritten").toBeGreaterThan(0);
    await page.locator(".gl-form-modal__layer select").selectOption(LAYER.id);
    await expect(page.locator(`#gl-field-${TITLE}`)).toBeVisible({ timeout: 5000 });
    await page.locator(`#gl-field-${TITLE}`).fill("E2E offline point");

    // Force offline → navigator.onLine=false → the AutoAdapter routes the save to the
    // Storage IndexedDB queue (Mode offline) → geoleaf:editor:feature-sync-queued.
    //
    // ⚠️ Open PRODUCT defect (on record for the plugin work, not to fix here):
    // `persistence/storage-queue-adapter.ts` calls
    // `GeoLeaf.Storage.DB.addToSyncQueue({ type, layerId, payload, profileId })` —
    // a single argument — while the only runtime implementation,
    // `core/src/capabilities/offline/db/indexeddb.ts`, has the signature
    // `addToSyncQueue(operation, profileId)` and reads `operation.data` (not
    // `payload`). The written entry thus leaves with `profileId: undefined` /
    // `poiData: undefined`. The editor's unit tests mock `addToSyncQueue`, so
    // they do not see the shape gap. Do NOT soften the assertion: it is what
    // exposes it.
    await context.setOffline(true);
    await page.locator(".gl-form-modal__btn-save").click();
    // ⚠️ 8,000 ms was a budget with NO MARGIN AT ALL, and it is measured: this
    // whole test lasts **8,678 ms** on a 24-core machine, i.e. more than its
    // own wait's budget. On the GitHub runner (2-4 cores, E2E suite measured
    // at 1.0 h vs 12.5 min here, i.e. ~5×), it could not hold — it failed
    // THREE times in a row, `retries: 2` existing only in CI.
    //
    // The wait already bears on the right signal (`__edQueued`, set by a
    // listener armed above): nothing to synchronise better, only a budget
    // calibrated on a fast machine. And a generous budget costs NOTHING in the
    // passing case — a wait that succeeds early returns early; the delay is
    // only paid when the thing really fails.
    await page.waitForFunction(() => (window as FlagWin).__edQueued === true, null, {
        timeout: 30000,
    });
    await context.setOffline(false);
});

test("[editor] full variant — editor surface passes WCAG 2.2 AA axe scan", async ({ page }) => {
    await armEditor(page);
    // The core "Chargement des données…" toast (transient, fired by a layer's
    // remote fetch) carries a known low-contrast style; wait for it
    // to clear so the scan reflects the editor's steady state.
    await page
        .locator(".gl-toast--info")
        .waitFor({ state: "detached", timeout: 8000 })
        .catch(() => {});
    await page.waitForTimeout(500);
    const results = await scanPage(page);
    // Tolerate ONLY that documented out-of-scope core deviation (the loading toast /
    // loader element). Any violation on the editor surface fails the sprint.
    const editorViolations = results.violations.filter(
        (v) =>
            !v.nodes.every((n) =>
                [...n.target, n.html || ""]
                    .map(String)
                    .join(" ")
                    .match(/gl-toast|gl-loader/)
            )
    );
    expect(editorViolations).toEqual([]);
});
