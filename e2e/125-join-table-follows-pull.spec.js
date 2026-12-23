// @ts-check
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
 * The pull source and the table are synthetic, same-origin or fake host, fulfilled by routes:
 * `villes_principales` (tourism, shown by the start theme: a re-read skips a layer that is not
 * displayed) is given a pull source and a `join` on the wire, in the bundle the runtime reads AND
 * in the raw layer file the download window enumerates.
 */

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { OGC, row, servePagedCollection, downloadWithProfileZone } from "./helpers/paged-pull.js";
import { readStore, GEOLEAF_DB } from "./helpers/idb.js";

// The download writes into the context's storage: a browser of its own (see `helpers/test.js`).
test.use({ baseURL: baseURL("full"), ownBrowser: "125-join-table-follows-pull" });

const LAYER = "villes_principales";
/** Same origin, and a path no file answers: only the route below does. */
const TABLE_PATH = "/__e2e__/join-table.csv";
const TABLE_A = "id;valeur\n1;10\n2;20\n3;30\n";
const TABLE_B = "id;valeur\n1;91\n2;92\n3;93\n";

/** Gives the layer its pull source and its join. */
function patchLayer(/** @type {any} */ cfg) {
    if (!cfg) throw new Error("le bundle ne porte plus la couche `villes_principales`");
    cfg.offline = {
        ...(cfg.offline ?? {}),
        enabled: true,
        maxFeatures: 5000,
        source: { url: OGC },
    };
    cfg.join = {
        table: { url: TABLE_PATH, format: "csv", delimiter: ";" },
        on: { feature: "id", table: "id" },
        fields: { valeur: { column: "valeur", type: "number", kind: "rate" } },
    };
}

/**
 * The joined value of each feature of the layer, by id.
 * @param {import('@playwright/test').Page} page
 */
async function joinedValues(page) {
    return page.evaluate((id) => {
        const features = /** @type {any} */ (window).GeoLeaf.Layers.getFeatures(id) ?? [];
        return Object.fromEntries(
            features.map((/** @type {any} */ f) => [String(f.properties?.id), f.properties?.valeur])
        );
    }, LAYER);
}

test("[offline] the pull keeps the join table, and the re-read joins the kept one", async ({
    page,
    context,
}) => {
    test.setTimeout(150_000);

    // Only a GET answered 200 carries a body to rewrite: the window also sizes its resources
    // (HEAD), and a revalidation may answer 304.
    const rewrite =
        (/** @type {(json: any) => void} */ patch) =>
        async (/** @type {import("@playwright/test").Route} */ route) => {
            const response = await route.fetch();
            if (route.request().method() !== "GET" || response.status() !== 200) {
                return route.fulfill({ response });
            }
            const json = await response.json();
            patch(json);
            return route.fulfill({ response, json });
        };
    await context.route(
        "**/profiles/tourism/profile-bundle.json**",
        rewrite((bundle) => patchLayer(bundle.layerConfigs?.[LAYER]))
    );
    await context.route(`**/layers/${LAYER}/${LAYER}_config.json**`, rewrite(patchLayer));
    await servePagedCollection(
        context,
        [1, 2, 3].map((id) => row(id))
    );

    let pulling = false;
    let servedAtBoot = 0;
    /** @type {string[]} */
    const servedDuringPull = [];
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

    pulling = true;
    await downloadWithProfileZone(page);
    await expect(page.locator("#gl-cache-download")).toBeEnabled({ timeout: 60_000 });

    // The features the run wrote, before anything is read from them.
    await expect
        .poll(
            async () =>
                (await readStore(page, { db: GEOLEAF_DB, store: "features" }))
                    .filter((r) => r.layerId === LAYER)
                    .map((r) => String(r.serverId))
                    .sort(),
            { timeout: 30_000 }
        )
        .toEqual(["1", "2", "3"]);

    // The table kept on the device is the one the pull read, under the table's absolute URL.
    // The run writes the features first, then keeps the table, then re-reads the layer: poll.
    const readKept = () =>
        page.evaluate(async (path) => {
            const gl = /** @type {any} */ (window).GeoLeaf;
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
        (id) => /** @type {any} */ (window).GeoLeaf.Join.getReport(id),
        LAYER
    );
    expect(report?.status).toBe("complete");
});
