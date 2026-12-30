/**
 * 43 — EDITING AN EXISTING POLYGON REALLY PERSISTS
 *
 * 🛑 THE DEFECT CLASS IS THE ONE `38-editor-line-edit.spec.ts` EXISTS FOR, AND THE LINE ALONE
 * DID NOT PROVE IT. The picker resolved a feature's identity by `hit.id` alone, and the core
 * then set `promoteId` on POINT sources only: on a line or polygon layer MapLibre handed back no
 * top-level id, `featureId` was `""`, and "select → edit → save" persisted NOTHING, without an
 * error. Two fixes close it now, and either alone is enough — read spec 38's header: this spec
 * turns red, like 38, only when BOTH are reverted (measured under Chromium and WebKit on
 * 12/09/2026). Spec 38 proves the line; a polygon goes through a different Terra Draw mode, a
 * different source (`td-polygon`) and a different drag — the whole feature, not a vertex — so
 * nothing about the line case said the polygon case held.
 *
 * ⚠️ SAME HARNESS AS 38, SAME REASONS — read its header for why the intercept is on
 * `profile-bundle.json`, why the network is cut, and why the subject is the OUTBOX rather than
 * an event. What differs is written here.
 *
 * ⚠️ THE SUBJECT IS A POLYGON LAYER OF THE REFERENCE PROFILE: filled (a click inside really hits
 * the layer), read from a local file and not joined to a table — a join is another subject. The
 * served bundle is rewritten to start on a theme that shows it and to leave it the ONLY editable
 * layer of the page, as in spec 38. Whatever its shipped features carry, the SUBSTITUTE carries
 * no top-level id, like every real polygon layer.
 *
 * ⚠️ THE SUBSTITUTE IS A `Polygon`, NEVER A `MultiPolygon`: the picker has no mode for the
 * latter and ignores it (`packages/plugins/editor/src/selection/layer-picker.ts`), so a
 * MultiPolygon would make this spec fail on a limit it does not test.
 *
 * ⚠️ THE CLICK POINT IS COMPUTED, NOT WRITTEN, AND IT IS NOT THE CENTROID. A concave ring can
 * leave its centroid outside the fill, where a click hits nothing and the failure would be
 * declared ten seconds later on `td-polygon`. A grid scan keeps, among the candidates a
 * ray-casting test puts inside, the one farthest from every vertex — from the loaded geometry.
 */

import type { BrowserContext, Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { readStore, GEOLEAF_DB } from "./helpers/idb.js";
import { goOffline } from "./helpers/offline.js";
import { armEditor } from "./helpers/editor.js";
import { awaitSettledCamera } from "./helpers/camera.js";
import { serveBasemapTilesLocally } from "./helpers/basemap.js";
import type { CoreMapApi, EarlyWin, LayersApi, Win } from "./helpers/page-api.js";
import {
    REFERENCE_PROFILE,
    bundleLayer,
    layerDataPath,
    layerWith,
    rewriteBundle,
    themeShowing,
    titleProperty,
    type ProfileFeature,
} from "./helpers/reference-profile.js";

test.use({ baseURL: baseURL("full") });

// The basemap is not this spec's subject: its third-party latency must not decide it.
test.beforeEach(async ({ context }) => {
    await serveBasemapTilesLocally(context, REFERENCE_PROFILE);
});

/** The layer the substitute polygon takes the place of — filled, polygonal, not joined. */
const LAYER = layerWith(
    { geometry: "polygon", localFile: true, titled: true, joined: false },
    "une couche de polygones titrée, à fichier local, sans jointure"
);
/** The one property the layer's writes carry: its title. */
const TITLE = titleProperty(LAYER);

/** Identity the substitute polygon carries — in `properties` ONLY. */
const POLYGON_ID = "aire-7";

/** A ring of a polygon, in `[lng, lat]` pairs. */
type Ring = [number, number][];

/** A point to click, and the bounds to frame for it. */
interface Target {
    point: [number, number];
    bounds: [[number, number], [number, number]];
}

/** What this spec calls on the page. */
type Api = CoreMapApi & LayersApi;

/** The drawing engine's source, read through whichever of its two faces is there. */
interface DrawnSource {
    serialize?: () => { data?: DrawnData };
    _data?: DrawnData;
}

/** What the drawing engine's source holds. */
interface DrawnData {
    features?: {
        geometry: { coordinates: unknown };
        properties?: Record<string, unknown> | null;
    }[];
}

/** An entry of the outbox, reduced to what this spec reads. */
interface OutboxEntry {
    layerId: string;
    localId: string;
    kind: string;
}

/** A record of the per-entity store, reduced to what this spec reads. */
interface FeatureRecord {
    serverId?: string;
    feature: { geometry: { type: string; coordinates: Ring[] } };
}

/**
 * Makes the polygon layer editable, and gives it ONE feature whose identity lives in
 * `properties`: the largest shipped `Polygon`, so the fill offers room to click and to drag.
 *
 * @returns The witness of the bundle's rewrite.
 */
async function armEditablePolygon(context: BrowserContext): Promise<{ served: number }> {
    // On the CONTEXT: the GeoJSON loader fetches from a Web Worker.
    const witness = await rewriteBundle(context, (bundle) => {
        bundle.themes.defaultTheme = themeShowing(LAYER.id).id;
        for (const other of Object.values(bundle.layerConfigs)) delete other.edition;
        const cfg = bundleLayer(bundle, LAYER);
        cfg.edition = { create: true, update: true, delete: false };
        cfg.editableGeometryTypes = ["Polygon"];
        cfg.interactiveShape = true;
        cfg.offline = { ...(cfg.offline ?? {}), enabled: false };
        cfg.write = {
            enabled: true,
            endpoint: "/api/areas",
            dialect: "collection",
            geometryProperty: "geom",
            properties: [TITLE],
        };
    });

    await context.route(`**${layerDataPath(LAYER)}**`, async (route) => {
        const fc = (await (await route.fetch()).json()) as { features?: ProfileFeature[] };
        const bboxArea = (feature: ProfileFeature): number => {
            const ring = (feature.geometry.coordinates as Ring[])[0] ?? [];
            const xs = ring.map((c) => c[0]);
            const ys = ring.map((c) => c[1]);
            return (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys));
        };
        const polygons = (fc.features ?? []).filter((f) => f.geometry.type === "Polygon");
        if (polygons.length === 0)
            throw new Error(`aucun Polygon dans les données de \`${LAYER.id}\``);
        const largest = polygons.reduce((a, b) => (bboxArea(b) > bboxArea(a) ? b : a));
        await route.fulfill({
            json: {
                type: "FeatureCollection",
                features: [
                    {
                        type: "Feature",
                        // 🛑 NO top-level `id` — the whole point, as in spec 38.
                        properties: {
                            id: POLYGON_ID,
                            [TITLE]: largest.properties[TITLE] ?? "Aire 7",
                        },
                        geometry: largest.geometry,
                    },
                ],
            },
        });
    });
    return witness;
}

/**
 * A point inside `ring` (lng/lat) and the ring's bounds.
 */
function interiorPoint(ring: Ring): Target {
    const xs = ring.map((c) => c[0]);
    const ys = ring.map((c) => c[1]);
    const [minX, maxX, minY, maxY] = [
        Math.min(...xs),
        Math.max(...xs),
        Math.min(...ys),
        Math.max(...ys),
    ];
    /** Even-odd ray casting. */
    const inside = (x: number, y: number): boolean => {
        let hit = false;
        for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
            const [xi, yi] = ring[i] ?? [NaN, NaN];
            const [xj, yj] = ring[j] ?? [NaN, NaN];
            if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
        }
        return hit;
    };
    const GRID = 24;
    let best: { x: number; y: number; clearance: number } | null = null;
    for (let gx = 1; gx < GRID; gx++) {
        for (let gy = 1; gy < GRID; gy++) {
            const x = minX + ((maxX - minX) * gx) / GRID;
            const y = minY + ((maxY - minY) * gy) / GRID;
            if (!inside(x, y)) continue;
            const clearance = Math.min(...ring.map(([vx, vy]) => Math.hypot(vx - x, vy - y)));
            if (!best || clearance > best.clearance) best = { x, y, clearance };
        }
    }
    if (!best) throw new Error("aucun point intérieur trouvé dans le polygone substitué");
    return {
        point: [best.x, best.y],
        bounds: [
            [minX, minY],
            [maxX, maxY],
        ],
    };
}

/**
 * Page coordinates of `target.point`, once the polygon is RENDERED under it.
 *
 * 🛑 THE VIEW IS REPLAYED UNTIL THE FILL IS UNDER THE POINT, and the projection is taken in the
 * SAME evaluation that saw it: the application applies its own initial view asynchronously,
 * after the layers have loaded (see `helpers/editor.ts`), so a view set once can be taken back
 * between a check and a click.
 */
async function projectInteriorPoint(page: Page, target: Target): Promise<{ x: number; y: number }> {
    const handle = await page.waitForFunction(
        ({ id, point, bounds }) => {
            const map = (window as Win<Api>).GeoLeaf.Core.getMap().getNativeMap();
            if (map.isMoving()) return null;
            const p = map.project(point);
            const onFill = map
                .queryRenderedFeatures([p.x, p.y])
                .some((f) => f.layer.id.includes(id));
            if (!onFill) {
                // The framing is about WHAT is on screen, never about the camera's angle: given no
                // `pitch`/`bearing`, `fitBounds` would apply ZERO and flatten a tilted camera. ⚠️ The
                // flattening was once blamed for the lost drags (21/09/2026); the cause was a press
                // inside a handle's reach — see `pressPointClearOfHandles`.
                map.fitBounds(bounds, {
                    animate: false,
                    padding: 60,
                    pitch: map.getPitch(),
                    bearing: map.getBearing(),
                });
                return null;
            }
            // `project()` is in CONTAINER coordinates; the mouse wants PAGE ones.
            const rect = map.getContainer().getBoundingClientRect();
            return { x: p.x + rect.left, y: p.y + rect.top };
        },
        { id: LAYER.id, ...target },
        { timeout: 30000, polling: 500 }
    );
    const found = await handle.jsonValue();
    if (!found) throw new Error("le remplissage n'est jamais rendu sous le point visé");
    return found;
}

/**
 * Radius, in px, within which the select mode takes a press for a HANDLE rather than for the whole
 * shape — the editor's `pointerDistance` for that mode (`drawing/modes.ts`, 12 px) — plus a margin.
 */
const HANDLE_CLEARANCE_PX = 12 + 16;

/**
 * Page coordinates of a point on the selected polygon's fill, clear of every handle the selection
 * shows, nearest to `from`.
 *
 * 🛑 WHY THE PRESS POINT IS CHOSEN AFTER THE SELECTION, AND AWAY FROM THE HANDLES. In select mode,
 * Terra Draw decides what a drag means in a fixed order — resize, vertex, EDGE MIDPOINT, then the
 * whole shape — each within its `pointerDistance` of the press. At Terra Draw's default of 40 px,
 * which the editor left unset until 1.4.2, a press 35-38 px from a midpoint handle inserted a
 * vertex there and dragged it, and the shape stayed put. Measured on 23/09/2026: that is every
 * "lost" drag this spec ever recorded. The camera played a part only because the handles are
 * placed in SCREEN space when the shape is selected: a tilted camera moved the long edge's handle
 * out of reach (52.9 px at 60°), a flat one left it at 37.9 px. The editor now sets 12 px; this
 * spec still presses clear of every handle, because its subject is the outbox, not the radius.
 * The handles exist only once the shape is selected, hence the order.
 *
 * 🛑 NEAREST FIRST, AND ONLY ONCE THE SHAPE IS DRAWN. The search asked the engine about the whole
 * screen, 6 px apart, and the handles are in their source before the shape is on screen. Measured
 * on four cores: 25 runs out of 30 spent 4 to 6 s on 24,550 questions about a shape not drawn yet,
 * with the page frozen, then 1.5 to 2.4 s more to find it — out of the 10 s allowed.
 *
 * @param from - Page coordinates of the selection click.
 */
async function pressPointClearOfHandles(
    page: Page,
    from: { x: number; y: number }
): Promise<{ x: number; y: number }> {
    const handle = await page.waitForFunction(
        ({ id, from, clearance }) => {
            const map = (window as Win<Api>).GeoLeaf.Core.getMap().getNativeMap();
            const src = map.getSource("td-point") as DrawnSource | undefined;
            const points = src?.serialize?.().data?.features ?? src?._data?.features ?? [];
            if (points.length === 0) return null;
            // The engine holds the handles before it has DRAWN the shape.
            if (!map.queryRenderedFeatures().some((f) => f.layer.id.includes(id))) return null;
            const handles = points.map((f) =>
                map.project(f.geometry.coordinates as [number, number])
            );
            const rect = map.getContainer().getBoundingClientRect();
            const origin = { x: from.x - rect.left, y: from.y - rect.top };
            const { width, height } = rect;
            const candidates: { x: number; y: number; d: number }[] = [];
            for (let x = 8; x < width - 8; x += 6) {
                for (let y = 8; y < height - 8; y += 6) {
                    if (handles.some((h) => Math.hypot(h.x - x, h.y - y) < clearance)) continue;
                    candidates.push({ x, y, d: Math.hypot(x - origin.x, y - origin.y) });
                }
            }
            candidates.sort((a, b) => a.d - b.d);
            const best = candidates.find((c) =>
                map.queryRenderedFeatures([c.x, c.y]).some((f) => f.layer.id.includes(id))
            );
            return best ? { x: best.x + rect.left, y: best.y + rect.top } : null;
        },
        { id: "td-polygon", from, clearance: HANDLE_CLEARANCE_PX },
        { timeout: 10000, polling: 250 }
    );
    const found = await handle.jsonValue();
    if (!found) throw new Error("aucun point du remplissage n'est à l'écart des poignées");
    return found;
}

/**
 * Deep equality for the small coordinate arrays this spec compares — `[lng, lat]`.
 */
function deepEqual(a: unknown, b: unknown): boolean {
    return JSON.stringify(a) === JSON.stringify(b);
}

test("[editor] éditer un polygone SANS `id` de premier niveau atteint bien l'outbox", async ({
    page,
    context,
}) => {
    const witness = await armEditablePolygon(context);
    await page.goto("/");
    await expect(page.locator("#geoleaf-map")).toBeVisible({ timeout: 20000 });
    await page.waitForFunction(
        (id) => {
            const L = (window as EarlyWin<Partial<Api>>).GeoLeaf?.Layers;
            try {
                return (L?.getFeatureCount(id) ?? 0) > 0;
            } catch {
                return false;
            }
        },
        LAYER.id,
        { timeout: 20000 }
    );
    // The layer is writable only by the rewrite: a bundle served as shipped would prove nothing.
    expect(witness.served, "the served bundle was rewritten").toBeGreaterThan(0);

    const shippedRing: Ring = await page.evaluate((id) => {
        const first = (window as Win<Api>).GeoLeaf.Layers.getFeatures(id)[0];
        const ring = (first?.geometry.coordinates as [number, number][][] | undefined)?.[0];
        if (!ring) throw new Error(`no polygon loaded in ${id}`);
        return ring;
    }, LAYER.id);
    const target = interiorPoint(shippedRing);

    await armEditor(page);
    await goOffline(context, page);

    // 🛑 No gesture before the camera is posed: a basemap applied late tilts it to `pitch: 60`
    // mid-drag, and the drag is lost in silence (see `helpers/camera.js`).
    await awaitSettledCamera(page);
    // At the zoom of the start, the handles of the shape leave no room between them.
    await page.evaluate(
        (center) =>
            (window as Win<Api>).GeoLeaf.Core.getMap().getNativeMap().jumpTo({ center, zoom: 2 }),
        target.point
    );
    await awaitSettledCamera(page);

    const inside = await projectInteriorPoint(page, target);
    await page.mouse.click(inside.x, inside.y);

    // 🛑 THE IDENTITY MUST HAVE BEEN RESOLVED — as in spec 38, a copy reaching Terra Draw is not
    // enough: the selection LOOKS fine on the defect.
    await page.waitForFunction(
        () => {
            const map = (window as Win<Api>).GeoLeaf.Core.getMap().getNativeMap();
            const src = map.getSource("td-polygon") as DrawnSource | undefined;
            const data = src?.serialize?.().data ?? src?._data;
            return (data?.features?.length ?? 0) > 0;
        },
        null,
        { timeout: 10000 }
    );

    /** The outer ring Terra Draw currently holds — `null` when it holds nothing. */
    const tdRing = (): Promise<[number, number][] | null> =>
        page.evaluate(() => {
            const map = (window as Win<Api>).GeoLeaf.Core.getMap().getNativeMap();
            const src = map.getSource("td-polygon") as DrawnSource | undefined;
            const data = src?.serialize?.().data ?? src?._data;
            const rings = data?.features?.[0]?.geometry.coordinates as
                [number, number][][] | undefined;
            return rings?.[0] ?? null;
        });

    // Drag the WHOLE feature from inside the fill — the polygon's own gesture — from a point clear
    // of the handles the selection shows (see `pressPointClearOfHandles`).
    //
    // ⚠️ The amorce below stays: Terra Draw arms the feature drag on the FIRST pointer move after
    // the `down`, so a short move before the real one is what a hand does anyway.
    const press = await pressPointClearOfHandles(page, inside);
    await page.mouse.move(press.x, press.y);
    await page.mouse.down();
    // A short first move, then the real one — what a hand does anyway.
    await page.mouse.move(press.x + 5, press.y + 4, { steps: 2 });
    await page.waitForTimeout(120);
    await page.mouse.move(press.x + 30, press.y + 20, { steps: 16 });
    await page.mouse.up();
    // 🛑 JUDGED ON THE WHOLE RING, not on its first vertex: a vertex inserted and dragged at a
    // midpoint handle leaves `ring[0]` in place too, and reads exactly like a lost gesture. A
    // whole-shape drag keeps the vertex count and moves EVERY vertex.
    const dragged = await tdRing();
    const moved =
        Array.isArray(dragged) &&
        dragged.length === shippedRing.length &&
        dragged.every((c, i) => !deepEqual(c, shippedRing[i]));

    const lost = await page.evaluate((pt) => {
        const map = (window as Win<Api>).GeoLeaf.Core.getMap().getNativeMap();
        const src = map.getSource("td-polygon") as DrawnSource | undefined;
        const data = src?.serialize?.().data ?? src?._data;
        const rect = map.getContainer().getBoundingClientRect();
        const rings = data?.features?.[0]?.geometry.coordinates as unknown[][] | undefined;
        return {
            vertices: rings?.[0]?.length ?? null,
            pitch: Math.round(map.getPitch()),
            zoom: +map.getZoom().toFixed(2),
            moving: map.isMoving(),
            terrain: !!map.getTerrain(),
            selected: data?.features?.[0]?.properties?.["selected"] ?? null,
            hit: map
                .queryRenderedFeatures([pt.x - rect.left, pt.y - rect.top])
                .map((q) => q.layer.id)
                .filter((id) => id.startsWith("td-")),
        };
    }, press);
    expect(
        moved,
        `le drag n'a pas déplacé la forme ENTIÈRE dans Terra Draw (un sommet inséré compte aussi ` +
            `pour un échec : ${shippedRing.length} sommets livrés) — ` +
            `pas la persistance. État de la page : ${JSON.stringify(lost)}`
    ).toBe(true);

    // Enter leaves select mode → deselect → commit.
    await page.keyboard.press("Enter");

    await expect
        .poll(
            async () => {
                const rows = await readStore<OutboxEntry>(page, {
                    db: GEOLEAF_DB,
                    store: "outbox",
                });
                return rows.filter((r) => r.layerId === LAYER.id).length;
            },
            { timeout: 15000, message: "aucune écriture n'a atteint l'outbox" }
        )
        .toBeGreaterThan(0);

    const rows = await readStore<OutboxEntry>(page, { db: GEOLEAF_DB, store: "outbox" });
    const entry = rows.find((r) => r.layerId === LAYER.id);
    expect(entry?.kind).toBe("update");
    // 🛑 THE IDENTITY ON THE WIRE — `""` is the defect in its final form.
    // The store's key since 17/09/2026 — the picker names the server identity (see spec 38).
    expect(entry?.localId).toBe(`srv:${POLYGON_ID}`);

    const features = await readStore<FeatureRecord>(page, { db: GEOLEAF_DB, store: "features" });
    const stored = features.find((f) => f.serverId === POLYGON_ID);
    expect(stored, "l'entité éditée n'est pas dans le magasin local").toBeTruthy();
    expect(stored?.feature.geometry.type).toBe("Polygon");
    const ring = stored?.feature.geometry.coordinates[0] ?? [];
    // A ring stays a ring: closed, and not reduced to a degenerate shape.
    expect(ring.length).toBeGreaterThan(3);
    expect(ring[0]).toEqual(ring[ring.length - 1]);
    // And the edit is IN it: an update carrying the shipped geometry would prove only that
    // something was written, not that the drag was.
    expect(ring[0]).not.toEqual(shippedRing[0]);
});
