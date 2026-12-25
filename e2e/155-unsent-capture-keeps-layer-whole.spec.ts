/**
 * A capture made on a layer no pull ever reached does not empty that layer.
 *
 * ## The defect
 *
 * A layer may declare the local read (`offline.enabled`) without being bound to any server: its
 * entities come from a file the profile ships. The first capture made on such a layer filled its
 * local store, and at the next load the store was served in place of the file: one entity on
 * the map, everything else the layer showed was gone.
 *
 * ## What the spec demands
 *
 * On the shipped bundle: the layer is loaded and counted, an unsent creation is put in its store
 * the way the offline write leaves it, the page is reloaded — and the layer holds every entity
 * it held, plus the capture.
 *
 * Then the same layer with a MODIFICATION the server already accepted. The entity is one the file
 * shows, so its record names a server row, which the local read took for the cache of a pull: the
 * store was served again, one entity for the whole layer. The file never learns what was sent:
 * the layer must show it whole, with that entity in its sent state.
 *
 * The layer is read from the profile the page loaded, never named here.
 *
 * Run after the deploy is rebuilt (`npm run build:deploy`).
 */
import type { BrowserContext, Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { seedStore, GEOLEAF_DB } from "./helpers/idb.js";

const MARK = "E2E-UNSENT-CAPTURE";
const LOCAL_ID = "loc:e2e-unsent-capture";
const WAIT_MS = 20_000;

test.use({ baseURL: baseURL("full") });

/** The part of the profile bundle this spec reads and rewrites. */
interface Bundle {
    themes?: { defaultTheme?: string; themes?: ThemeEntry[] };
    layerConfigs?: Record<string, LayerConfig>;
}

/** One theme of a profile, as far as this spec reads it. */
interface ThemeEntry {
    id?: string;
    layers?: Array<{ id?: string; visible?: boolean }>;
}

/** A layer of the bundle, as far as this spec reads it. */
interface LayerConfig {
    data?: { file?: string; realtime?: unknown };
    offline?: { enabled?: boolean; source?: unknown };
    write?: unknown;
}

/** The members of `GeoLeaf` this spec reads. */
interface ProbedApi {
    Layers?: {
        getFeatureCount?(layerId: string): number;
        getFeatures?(layerId: string): Array<{ properties?: Record<string, unknown> }>;
    };
}

/**
 * Finds a layer the default theme shows at boot, fed by a file alone and bound to no server. A
 * layer a live feed also updates is left out: its count moves on its own.
 *
 * @returns Its id, or `null` when the profile holds none.
 */
function pickFileLayer(bundle: Bundle): string | null {
    const themes = bundle.themes?.themes ?? [];
    const theme = themes.find((t) => t.id === bundle.themes?.defaultTheme) ?? themes[0];
    for (const entry of theme?.layers ?? []) {
        const config = entry.id ? bundle.layerConfigs?.[entry.id] : undefined;
        const bound =
            config?.write !== undefined ||
            config?.offline?.source !== undefined ||
            config?.data?.realtime !== undefined;
        if (entry.id && entry.visible !== false && config?.data?.file && !bound) return entry.id;
    }
    return null;
}

/**
 * Serves every profile bundle with the local read enabled on the layer {@link pickFileLayer}
 * finds — no source: nothing will ever pull it.
 *
 * On the CONTEXT: the service worker fetches the bundle too, and a page route never sees it.
 */
async function armLocalRead(context: BrowserContext): Promise<{ layerId: string | null }> {
    const witness: { layerId: string | null } = { layerId: null };
    await context.route("**/profiles/*/profile-bundle.json**", async (route) => {
        const bundle = (await (await route.fetch()).json()) as Bundle;
        const layerId = pickFileLayer(bundle);
        const config = layerId ? bundle.layerConfigs?.[layerId] : undefined;
        if (layerId && config) {
            config.offline = { enabled: true };
            witness.layerId = layerId;
        }
        await route.fulfill({ json: bundle });
    });
    return witness;
}

/**
 * Serves every GeoJSON file with an identity on each entity that has none. A file is free to name
 * none of its entities, and a modification can only be sent for a named one.
 */
async function nameEntities(context: BrowserContext): Promise<void> {
    await context.route("**/*.geojson**", async (route) => {
        const collection = (await (await route.fetch()).json()) as {
            features: Array<{ id?: string | number }>;
        };
        collection.features.forEach((feature, i) => (feature.id ??= `e2e-${i}`));
        await route.fulfill({ json: collection });
    });
}

/** Waits for the layer to hold entities, then for its count to hold still, and returns it. */
async function settledCount(page: Page, layerId: string): Promise<number> {
    const read = (): Promise<number> =>
        page.evaluate((id) => {
            const api = (window as unknown as { GeoLeaf?: ProbedApi }).GeoLeaf;
            try {
                return api?.Layers?.getFeatureCount?.(id) ?? 0;
            } catch {
                return 0;
            }
        }, layerId);
    await expect.poll(read, { timeout: WAIT_MS }).toBeGreaterThan(0);
    let previous = -1;
    await expect
        .poll(
            async () => {
                const now = await read();
                const still = now === previous;
                previous = now;
                return still;
            },
            { timeout: WAIT_MS, intervals: [500] }
        )
        .toBe(true);
    return previous;
}

/** Whether the layer draws the capture. */
function drawsCapture(page: Page, layerId: string): Promise<boolean> {
    return page.evaluate(
        ([id, mark]) => {
            const api = (window as unknown as { GeoLeaf?: ProbedApi }).GeoLeaf;
            const features = api?.Layers?.getFeatures?.(id ?? "") ?? [];
            return features.some((f) => f.properties?.["e2e_mark"] === mark);
        },
        [layerId, MARK]
    );
}

test("une saisie non envoyée ne vide pas une couche jamais rapatriée", async ({
    page,
    context,
}) => {
    const witness = await armLocalRead(context);
    await page.goto("/");
    await expect(page.locator("#geoleaf-map")).toBeVisible({ timeout: WAIT_MS });
    await expect
        .poll(() => witness.layerId, { message: "la retouche du profil n'a pas mordu" })
        .not.toBeNull();
    const layerId = witness.layerId ?? "";

    const before = await settledCount(page, layerId);
    expect(before, "prémisse : la couche porte plus d'une entité").toBeGreaterThan(1);

    // What an offline creation leaves: the entity's record, still pending, and its queue entry.
    const now = Date.now();
    expect(
        await seedStore(page, {
            db: GEOLEAF_DB,
            store: "features",
            records: [
                {
                    layerId,
                    localId: LOCAL_ID,
                    serverId: null,
                    syncState: "pending",
                    updatedAt: now,
                    version: null,
                    feature: {
                        type: "Feature",
                        properties: { e2e_mark: MARK },
                        geometry: { type: "Point", coordinates: [0, 0] },
                    },
                },
            ],
        })
    ).toBe(1);
    expect(
        await seedStore(page, {
            db: GEOLEAF_DB,
            store: "outbox",
            records: [
                {
                    seq: 9101,
                    id: `create:${layerId}:${LOCAL_ID}`,
                    layerId,
                    localId: LOCAL_ID,
                    kind: "create",
                    state: "pending",
                    attempts: 0,
                    createdAt: now,
                    baseVersion: null,
                },
            ],
        })
    ).toBe(1);

    await page.reload();
    await expect(page.locator("#geoleaf-map")).toBeVisible({ timeout: WAIT_MS });

    // The capture is back on the layer — the store was read — and the layer is whole.
    await expect
        .poll(() => drawsCapture(page, layerId), {
            message: "la saisie non envoyée n'est pas revenue sur la couche",
            timeout: WAIT_MS,
        })
        .toBe(true);
    expect(
        await settledCount(page, layerId),
        "la couche a perdu ses entités d'origine : le magasin local a été servi à la place du fichier"
    ).toBe(before + 1);
});

test("une modification envoyée ne vide pas une couche jamais rapatriée", async ({
    page,
    context,
}) => {
    const witness = await armLocalRead(context);
    await nameEntities(context);
    await page.goto("/");
    await expect(page.locator("#geoleaf-map")).toBeVisible({ timeout: WAIT_MS });
    await expect
        .poll(() => witness.layerId, { message: "la retouche du profil n'a pas mordu" })
        .not.toBeNull();
    const layerId = witness.layerId ?? "";
    const before = await settledCount(page, layerId);
    expect(before, "prémisse : la couche porte plus d'une entité").toBeGreaterThan(1);

    const entity = await page.evaluate((id) => {
        const api = (window as unknown as { GeoLeaf?: ProbedApi }).GeoLeaf;
        const first = api?.Layers?.getFeatures?.(id)[0] as
            { id?: unknown; properties?: Record<string, unknown> } | undefined;
        const identity = first?.id ?? first?.properties?.["id"];
        return identity == null ? null : String(identity);
    }, layerId);
    expect(entity, "prémisse : le fichier nomme ses entités").not.toBeNull();

    // What a sent modification leaves: the record, synchronised, and no queue entry. It carries
    // one attribute only, as a photo reconciliation does: the rest is the file's to give.
    expect(
        await seedStore(page, {
            db: GEOLEAF_DB,
            store: "features",
            records: [
                {
                    layerId,
                    localId: `srv:${entity}`,
                    serverId: entity,
                    syncState: "synced",
                    updatedAt: Date.now(),
                    version: null,
                    device: { accepted: true },
                    feature: { type: "Feature", id: entity, properties: { e2e_mark: MARK } },
                },
            ],
        })
    ).toBe(1);

    await page.reload();
    await expect(page.locator("#geoleaf-map")).toBeVisible({ timeout: WAIT_MS });
    await expect
        .poll(() => drawsCapture(page, layerId), {
            message: "la modification envoyée n'est pas revenue sur la couche",
            timeout: WAIT_MS,
        })
        .toBe(true);
    expect(
        await settledCount(page, layerId),
        "la couche a perdu ses autres entités : le magasin local a été servi à la place du fichier"
    ).toBe(before);
    const geometry = await page.evaluate(
        ([id, mark]) => {
            const api = (window as unknown as { GeoLeaf?: ProbedApi }).GeoLeaf;
            const drawn = (api?.Layers?.getFeatures?.(id ?? "") ?? []).find(
                (f) => f.properties?.["e2e_mark"] === mark
            ) as { geometry?: { type?: unknown } | null } | undefined;
            return typeof drawn?.geometry?.type;
        },
        [layerId, MARK]
    );
    expect(geometry, "l'entité modifiée a gardé la géométrie du fichier").toBe("string");
});
