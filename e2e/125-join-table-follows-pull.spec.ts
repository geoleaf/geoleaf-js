/**
 * 125 — THE JOIN TABLE OF A LAYER READ OFFLINE FOLLOWS ITS PULL: KEPT WITH ITS FEATURES
 *
 * A layer read from the offline store (`offline.enabled`) shows what its last pull wrote; its
 * join table follows the same regime. The pull keeps the table on the device, then re-reads the
 * layer from the store — and that re-read joins the features to the KEPT table, not to the
 * network. What only the delivered bundle establishes: the real pull (the download window), the
 * table kept in IndexedDB, and the re-read that reads it.
 *
 * ⚠️ HOW THE KEPT TABLE IS TOLD FROM THE NETWORK ONE. Once the download starts, the table is
 * read from the network TWICE, and no more: by the preparation, which stores every file a layer
 * reads beside its data, and by the pull, which keeps the table with the features. The route
 * serves version A to those two reads and version B to any later one. If the re-read went to the
 * network, the features would carry B. They must carry A, and the network must have been read
 * twice.
 *
 * Until the preparation took join tables in, the pull was the only reader and the route served B
 * from the second request: the spec then failed on a kept table that was simply the pull's.
 *
 * The pull source and the table are synthetic, same-origin or fake host, fulfilled by routes: a
 * point layer of the reference profile, read first on the device, is given a pull source and a
 * `join` on the wire, in the bundle the runtime reads AND in the raw layer file the download
 * window enumerates. The bundle starts on a theme that shows it: a re-read skips a layer that is
 * not displayed.
 *
 * ⚠️ ONE route rewrites the bundle — pull source, join, start theme and the source's origin
 * (the reference profile declares its data origins, and refuses a pull from any other one before
 * its first request). `armPullSource` (`helpers/paged-pull`) would be a second route on the same
 * bundle, and two routes laid on one bundle cannot both rewrite it.
 */

import type { Page, Route } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { OGC, row, servePagedCollection, downloadWithProfileZone } from "./helpers/paged-pull.js";
import { readStore, GEOLEAF_DB } from "./helpers/idb.js";
import type { LayersApi, Win } from "./helpers/page-api.js";
import {
    REFERENCE_PROFILE,
    bundleLayer,
    bundleRoute,
    layerConfigPath,
    layerWith,
    positionInExtent,
    themeShowing,
    type LayerConfig,
    type ProfileBundle,
} from "./helpers/reference-profile.js";

// The download writes into the context's storage: a browser of its own (see `helpers/test.js`).
test.use({ baseURL: baseURL("full"), ownBrowser: "125-join-table-follows-pull" });

/** The layer that receives the pull source and the join. */
const LAYER = layerWith(
    { geometry: "point", localFile: true, offline: true, joined: false },
    "une couche de points lue d'abord sur l'appareil, sans jointure"
);
/** Where the pulled entities start from: inside the profile's extent, on no feature of it. */
const HEART = positionInExtent(0.5, 0.5);
/** Same origin, and a path no file answers: only the route below does. */
const TABLE_PATH = "/__e2e__/join-table.csv";
/** The joined column: a name no layer of the profile carries. */
const JOINED = "jauge_e2e";
const TABLE_A = `id;${JOINED}\n1;10\n2;20\n3;30\n`;
const TABLE_B = `id;${JOINED}\n1;91\n2;92\n3;93\n`;

/** What this spec calls on the page. */
interface Api extends LayersApi {
    Storage: {
        DB: { getPreference(key: string, fallback: null): Promise<{ text?: string } | null> };
    };
    Join: { getReport(layerId: string): { status?: string } | null | undefined };
}

/** A record of the per-entity store, reduced to what this spec reads. */
interface FeatureRecord {
    layerId: string;
    serverId: string | number;
}

/** Gives the layer its pull source and its join. */
function patchLayer(cfg: LayerConfig): void {
    cfg.offline = {
        ...(cfg.offline ?? {}),
        enabled: true,
        maxFeatures: 5000,
        source: { url: OGC },
    };
    cfg.join = {
        table: { url: TABLE_PATH, format: "csv", delimiter: ";" },
        on: { feature: "id", table: "id" },
        fields: { [JOINED]: { column: JOINED, type: "number", kind: "rate" } },
    };
}

/** The joined value of each feature of the layer, by id. */
async function joinedValues(page: Page): Promise<Record<string, unknown>> {
    return page.evaluate(
        ({ id, joined }) => {
            const features = (window as Win<Api>).GeoLeaf.Layers.getFeatures(id) ?? [];
            return Object.fromEntries(
                features.map((f) => [String(f.properties?.["id"]), f.properties?.[joined]])
            );
        },
        { id: LAYER.id, joined: JOINED }
    );
}

test("[offline] the pull keeps the join table, and the re-read joins the kept one", async ({
    page,
    context,
}) => {
    test.setTimeout(150_000);

    // Only a GET answered 200 carries a body to rewrite: the window also sizes its resources
    // (HEAD), and a revalidation may answer 304.
    const rewrite =
        <T>(patch: (json: T) => void) =>
        async (route: Route): Promise<void> => {
            const response = await route.fetch();
            if (route.request().method() !== "GET" || response.status() !== 200) {
                return route.fulfill({ response });
            }
            const json = (await response.json()) as T;
            patch(json);
            return route.fulfill({ response, json });
        };
    /** The witness that the source's origin was declared in a served bundle. */
    let declared = 0;
    await context.route(
        bundleRoute(),
        rewrite<ProfileBundle>((bundle) => {
            patchLayer(bundleLayer(bundle, LAYER));
            // The layer must be on the map right after the boot.
            bundle.themes.defaultTheme = themeShowing(LAYER.id).id;
            const origins = bundle.modules["offline"]?.["dataOrigins"];
            if (Array.isArray(origins)) {
                origins.push({
                    origin: new URL(OGC).origin,
                    roles: ["layerData"],
                    cacheable: false,
                });
                declared += 1;
            }
        })
    );
    await context.route(`**${layerConfigPath(LAYER)}**`, rewrite<LayerConfig>(patchLayer));
    await servePagedCollection(
        context,
        [1, 2, 3].map((id) => row(id, [HEART.lng, HEART.lat]))
    );

    let pulling = false;
    let servedAtBoot = 0;
    const servedDuringPull: string[] = [];
    await context.route(`**${TABLE_PATH}`, (route) => {
        if (!pulling) {
            servedAtBoot += 1;
            return route.fulfill({ status: 200, contentType: "text/csv", body: TABLE_A });
        }
        // A sizing request (HEAD) reads no table: it is answered, not counted.
        if (route.request().method() !== "GET") {
            return route.fulfill({ status: 200, contentType: "text/csv", body: "" });
        }
        const body = servedDuringPull.length < 2 ? TABLE_A : TABLE_B;
        servedDuringPull.push(body === TABLE_A ? "A" : "B");
        return route.fulfill({ status: 200, contentType: "text/csv", body });
    });

    await page.goto("/");
    await expect(page.locator("#geoleaf-map")).toBeVisible({ timeout: 20_000 });
    // The layer is shown by the start theme, so its boot read asks for the table too: wait for
    // it, or it would be counted as the pull's request.
    await expect.poll(() => servedAtBoot, { timeout: 20_000 }).toBeGreaterThan(0);
    expect(declared, "the source's origin was not declared in the bundle").toBeGreaterThan(0);

    pulling = true;
    await downloadWithProfileZone(page, REFERENCE_PROFILE);
    await expect(page.locator("#gl-cache-download")).toBeEnabled({ timeout: 60_000 });

    // The features the run wrote, before anything is read from them.
    await expect
        .poll(
            async () =>
                (await readStore<FeatureRecord>(page, { db: GEOLEAF_DB, store: "features" }))
                    .filter((r) => r.layerId === LAYER.id)
                    .map((r) => String(r.serverId))
                    .sort(),
            { timeout: 30_000 }
        )
        .toEqual(["1", "2", "3"]);

    // The table kept on the device is the one the pull read, under the table's absolute URL.
    // The run writes the features first, then keeps the table, then re-reads the layer: poll.
    const readKept = (): Promise<string | null> =>
        page.evaluate(async (path) => {
            const gl = (window as Win<Api>).GeoLeaf;
            const key = "offline.joinTable:" + new URL(path, document.baseURI).href;
            return (await gl.Storage.DB.getPreference(key, null))?.text ?? null;
        }, TABLE_PATH);
    await expect
        .poll(readKept, { message: "the pull kept no table", timeout: 20_000 })
        .toBe(TABLE_A);

    // The re-read joined the KEPT table: version A, and the network was read by the preparation
    // and by the pull only.
    await expect
        .poll(() => joinedValues(page), { timeout: 20_000 })
        .toEqual({
            1: 10,
            2: 20,
            3: 30,
        });
    expect(servedDuringPull, "the re-read went to the network for its table").toEqual(["A", "A"]);
    const report = await page.evaluate(
        (id) => (window as Win<Api>).GeoLeaf.Join.getReport(id),
        LAYER.id
    );
    expect(report?.status).toBe("complete");
});
