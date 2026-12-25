/**
 * 31 — The DELTA, against a real server.
 *
 * `offline.source.delta` shipped in `@geoleaf/core` 3.5.0, and with it four guarantees
 * that `packages/core/docs/SERVER_CONTRACT.md` §1.3 asks of whoever runs the server.
 * Those four were REASONED, never measured: until this file, the mechanism was proven
 * against a source with state — `pull-converges.test.ts` in the unit suite, `e2e/54` on
 * the shipped bundle — and both fakes were written from the same reasoning as the page
 * they confirm. A fake can show a contract is self-consistent. It cannot falsify it.
 *
 * The repository already paid that lesson ON THIS BENCH: pg_featureserv served `bbox`
 * and `limit` correctly but emitted no `next` link, so the pull stopped after page one
 * AND REPORTED SUCCESS. Each test below therefore names the clause it can falsify, and
 * the shape of the green that would have hidden it.
 *
 * Read side: the proof layer's pygeoapi collection suffixed `_delta` (a view carrying
 * tombstones, `time_field: updated_at`). Write side: PostgREST on the same view, whose
 * `INSTEAD OF DELETE` turns a delete into a tombstone — see `docker/backend/01-schema.sql`.
 *
 * ⚠️ Like `30-sync-cycle`, this file **skips itself entirely** when the bench does not
 * answer, and does so LOUDLY: a witness outside the `describe` asserts the motive was
 * named. A file coming out green having played nothing is the very defect this work fights.
 */

import type { Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { readDevConnector } from "./helpers/dev-connector.js";
import type { EarlyWin, Win } from "./helpers/page-api.js";
import {
    anchorOf,
    bundleLayer,
    bundleRoute,
    editedFields,
    layerConfigPath,
    proofBinding,
    propertyName,
    titleProperty,
    type LayerConfig,
    type LngLat,
    type ProfileBundle,
} from "./helpers/reference-profile.js";

/**
 * The proof layer: the reference profile's editable points, bound to the proof backend for its
 * pull source and for its write endpoint. Every surface of the bench named below is read from
 * those two bindings.
 */
const PROOF = proofBinding();
/** The proof layer's id — the collection of complete pulls and the base table follow it. */
const LAYER = PROOF.layer.id;
/** The bench's second face of that layer: the collection, and the view, that carry tombstones. */
const DELTA = `${LAYER}_delta`;
/** The property an entity's title lives in, in the bench's table. */
const TITLE = titleProperty(PROOF.layer);
/** The property a write carries its geometry under. */
const GEOM = PROOF.geometryProperty;
/**
 * A plain text attribute the layer's write sends, other than the title and other than a key of
 * the taxonomy: what a test edits to move a row's freshness marker.
 */
const TEXT_ATTRIBUTE = ((): string => {
    const sent = PROOF.layer.write?.properties ?? [];
    const field = editedFields(PROOF.layer).find(
        (f) =>
            f.primitive === "string" &&
            f.display?.presentation?.["emphasis"] === undefined &&
            propertyName(f) !== TITLE &&
            sent.includes(propertyName(f))
    );
    if (!field) throw new Error(`\`${LAYER}\` n'écrit plus d'attribut de texte hors son titre`);
    return propertyName(field);
})();

/**
 * The proof backend's origin — the same as `connector.local.js`'s.
 *
 * ⚠️ DERIVED, and the default is the dev bench so the local recipe does not move: the origin
 * the profile itself names for its bindings. The bench has two topologies and they do not share
 * a hostname: that origin behind Traefik on the workstation, `http://localhost:<port>` on a
 * runner that has neither TLS nor a `hosts` entry. Writing either one in is what would make the
 * other unreachable.
 */
const API = (process.env.GEOLEAF_BACKEND_BASE_URL ?? PROOF.origin).replace(/\/+$/, "");
/** The collection that carries tombstones and honours `datetime`. */
const OGC_DELTA = `${API}${PROOF.sourcePath}/collections/${DELTA}/items`;
/** The collection that serves COMPLETE pulls — live rows only. */
const OGC_LIVE = `${API}${PROOF.sourcePath}/collections/${LAYER}/items`;
/** The base table — the only face from which a row LEAVES for good. Cleanup only. */
const REST_TABLE = `${API}${PROOF.writePath}`;
/** Write surface of the delta layer: the same view, whose DELETE writes a tombstone. */
const REST_DELTA = `${REST_TABLE}_delta`;

/** Where the bench's rows are: the first entity of the layer's data file, which the seed copies. */
const [SEED_LNG, SEED_LAT] = anchorOf(PROOF.first);

/**
 * A position next to that first entity — what a row written by this file carries as geometry.
 *
 * @param dLng - Offset in degrees of longitude.
 * @param dLat - Offset in degrees of latitude.
 */
const near = (dLng: number, dLat: number): { type: "Point"; coordinates: LngLat } => ({
    type: "Point",
    coordinates: [SEED_LNG + dLng, SEED_LAT + dLat],
});

/** Prefix of every client identity this file creates, and the whole of its cleanup. */
const LOCAL_ID_PREFIX = "e2e31-";

const DEV = readDevConnector();

/**
 * The bench's write token. Only ever asked for past the skip, where the bootstrap was read.
 *
 * @throws When the dev bootstrap is absent.
 */
function devToken(): string {
    if (!DEV) throw new Error("le bootstrap dev est absent : ce test aurait dû se sauter");
    return DEV.token;
}

/** A row of the bench's table, as PostgREST returns it. */
interface BenchRow {
    id: number;
    local_id?: string | null;
    updated_at: string;
    deleted_at?: string | null;
}

/** A feature of an OGC API Features page, reduced to what this spec reads. */
interface OgcFeature {
    id?: number | string;
    properties: {
        id?: number | string;
        local_id?: string | null;
        updated_at: string;
        deleted_at?: string | null;
    };
}

/** A page of OGC API Features, reduced to what this spec reads. */
interface OgcPage {
    numberMatched: number;
    features: OgcFeature[];
    links?: { rel?: string; href?: string }[];
}

/** What a pull reports. */
interface PullReport {
    refused: unknown;
    mode?: string;
}

/** What this spec calls on the page. */
interface Api {
    Storage: { pullLayer(layerId: string): Promise<PullReport> };
}

/** The namespace before the lazy chunks landed: every member may be missing. */
interface EarlyApi {
    Storage?: { DB?: unknown };
}

/** The pull source this spec declares on the proof layer. */
interface DeltaSource {
    url: string;
    collectionId: string;
    versionProperty: string;
    delta: { freshness: string; deletedProperty: string };
}

/** The skip's motive, or `null` if everything is in place. */
let skipReason: string | null = null;

test.use({ baseURL: baseURL("full"), serviceWorkers: "block" });

// 🛑 FILE SCOPE, NOT THE `describe`'s — the witness demands it. Inside the `describe`,
// the companion `beforeEach` skips the witness too, and the file comes out "N skipped"
// with not one line saying why: the very silence this mechanism exists to prevent.
test.beforeAll(async ({ request }) => {
    if (!DEV) {
        skipReason =
            "apps/geoleaf-app/connector.local.js absent — pas de bootstrap dev sur cette machine";
        return;
    }
    try {
        const r = await request.get(`${OGC_DELTA}?f=json&limit=1`, { timeout: 8000 });
        if (!r.ok()) {
            skipReason =
                `backend joignable mais répond ${r.status()} sur ${OGC_DELTA} — la collection ` +
                `\`${DELTA}\` manque, ou son \`time_field\` n'est pas posé ` +
                "(docker/backend/pygeoapi.config.yml, puis rejouer 01-schema.sql)";
        }
    } catch (e) {
        skipReason =
            `backend injoignable sur ${API} — conteneurs de docker-compose.dev.yml non ` +
            `démarrés (${String(e).slice(0, 80)})`;
    }
    if (skipReason) return;

    // 3rd condition — the ARTIFACT, not the machine. `build-deploy.cjs` (step 9a) strips
    // the proof-backend bindings from shippable variants, so a CORRECT `deploy-full`
    // declares no `offline.source` at all. Without this, the pull tests would redden on a
    // deploy that is right.
    try {
        const cfg = await request.get(`${baseURL("full")}${layerConfigPath(PROOF.layer)}`, {
            timeout: 8000,
        });
        const served = cfg.ok() ? ((await cfg.json()) as LayerConfig | null) : null;
        const declaresSource = Boolean(served?.offline?.source?.url);
        if (!declaresSource) {
            skipReason =
                "la variante servie est un LIVRABLE : ses liaisons vers le backend de preuve " +
                "ont été retirées au build (build-deploy.cjs étape 9a). Pour éprouver le delta, " +
                "reconstruire avec l'origine explicite : " +
                `GEOLEAF_BACKEND_BASE_URL=${PROOF.origin} npm run build:deploy`;
        }
    } catch (e) {
        skipReason = `profil de la variante servie illisible (${String(e).slice(0, 80)})`;
    }
});

test("TÉMOIN — si ce fichier se saute, le motif est NOMMÉ et non silencieux", async () => {
    // ⚠️ OUTSIDE the `describe`, hence out of its `beforeEach`'s reach. Its value is not
    // asserting the bench runs — it is preventing this file from reading as "green" while
    // it played nothing. A fully skipped file and a fully green one look alike in a
    // report read quickly.
    if (skipReason) {
        test.info().annotations.push({ type: "skip-reason", description: skipReason });
        expect(skipReason.length, "un saut doit porter un motif lisible").toBeGreaterThan(20);
        return;
    }
    expect(DEV, "le bootstrap dev doit être lisible quand le backend répond").not.toBeNull();
});

/**
 * Makes the proof layer declare the delta IN THE SERVED BUNDLE, and point both its faces
 * at the collection that carries tombstones.
 *
 * ⚠️ The declaration is injected rather than committed to `profiles/`: that directory is
 * the product showcase, and adding a layer to it is a product decision, not a test
 * fixture. What is real here is everything that matters — the server, the `datetime`
 * filter, the tombstones and the client path.
 *
 * ⚠️ Only a `200` to a `GET` is rewritten: the download window asks for the bundle again
 * with `HEAD`, and a conditional request may answer `304` — neither carries a body.
 */
async function armDelta(page: Page): Promise<void> {
    await page.route(bundleRoute(), async (route) => {
        const response = await route.fetch();
        if (route.request().method() !== "GET" || response.status() !== 200) {
            await route.fulfill({ response });
            return;
        }
        const bundle = (await response.json()) as ProfileBundle;
        // Throws when the bundle no longer carries the proof layer.
        const cfg = bundleLayer(bundle, PROOF.layer);
        const source: DeltaSource = {
            url: `${API}${PROOF.sourcePath}`,
            collectionId: DELTA,
            versionProperty: "updated_at",
            delta: { freshness: "datetime", deletedProperty: "deleted_at" },
        };
        cfg.offline = {
            ...(cfg.offline ?? {}),
            enabled: true,
            maxFeatures: 5000,
            source,
        };
        cfg.write = { ...(cfg.write ?? {}), endpoint: REST_DELTA };
        await route.fulfill({ response, json: bundle });
    });
}

test.describe("31 — Le contrat du delta, contre un VRAI serveur", () => {
    test.beforeEach(() => {
        test.skip(skipReason !== null, skipReason ?? "");
    });

    test.afterAll(async ({ request }) => {
        // Everything this file may have written, including after a mid-route failure.
        // The delete goes to the TABLE and not to the view: the view's DELETE writes a
        // tombstone, which would leave the row — and the next run's counts — behind.
        if (skipReason || !DEV) return;
        await request
            .delete(`${REST_TABLE}?local_id=like.${LOCAL_ID_PREFIX}*`, {
                headers: { Authorization: `Bearer ${DEV.token}` },
            })
            .catch(() => {});
    });

    // ─────────────────────────────────────────────────────────────────────────
    // Transport — the two clauses no fake can falsify.
    // ─────────────────────────────────────────────────────────────────────────

    test("§1.3 garantie 1 — `datetime` filtre SUR le marqueur de fraîcheur", async ({
        request,
    }) => {
        // 🛑 The counts are measured in the same run, never copied: this file and its
        // neighbour both write into a shared database, and a literal would pass alone
        // and redden in the full suite.
        const all = await request.get(`${OGC_DELTA}?f=json&limit=1`);
        const total = ((await all.json()) as OgcPage).numberMatched;
        expect(total, "le banc doit porter des lignes").toBeGreaterThan(2);

        // Advance the marker on ONE row, through the write path, and ask for what
        // changed since. A server that ignores `datetime` answers `total`; one that
        // honours it answers 1.
        const created = await request.post(REST_DELTA, {
            headers: {
                Authorization: `Bearer ${devToken()}`,
                "Content-Type": "application/json",
                Prefer: "return=representation",
            },
            data: {
                local_id: `${LOCAL_ID_PREFIX}g1`,
                [TITLE]: "Sonde garantie 1",
                [GEOM]: near(0.01, 0),
            },
        });
        expect(created.status(), "la création doit rendre la ligne").toBe(201);
        const mark = ((await created.json()) as BenchRow[])[0]?.updated_at;

        const since = await request.get(
            `${OGC_DELTA}?f=json&limit=100&datetime=${encodeURIComponent(`${mark}/..`)}`
        );
        const body = (await since.json()) as OgcPage;
        expect(since.status(), "un `datetime` refusé rendrait 500 — `time_field` non posé").toBe(
            200
        );
        // ⚠️ The interval is CLOSED at its start, so the row that carries the mark is in.
        expect(
            body.numberMatched,
            "un serveur qui IGNORE `datetime` rendrait la collection entière"
        ).toBeLessThan(total + 1);
        expect(body.features.map((f) => f.properties.local_id)).toContain(`${LOCAL_ID_PREFIX}g1`);
    });

    test("§1.1 — le lien `next` REPORTE `datetime`, que GeoLeaf ne reconstruit pas", async ({
        request,
    }) => {
        // 🛑 THE CLAUSE THAT KILLED pg_featureserv, on the delta this time. The contract
        // says the `next` link must carry the query of the first request — GeoLeaf
        // follows it verbatim. A server dropping `datetime` from it answers page 2 with
        // the WHOLE collection: the delta silently degrades into a complete pull that
        // does not sweep, and the run reports success.
        const mark = "2000-01-01T00:00:00+00:00";
        const first = await request.get(
            `${OGC_DELTA}?f=json&limit=2&datetime=${encodeURIComponent(`${mark}/..`)}`
        );
        const body = (await first.json()) as OgcPage;
        const next = (body.links ?? []).find((l) => l.rel === "next")?.href;

        expect(next, "sans lien `next`, la pagination du delta est improuvable").toBeTruthy();
        expect(
            new URL(next ?? "").searchParams.get("datetime"),
            "le `next` perd `datetime` ⇒ la page 2 rend TOUT, en sortant vert"
        ).toBe(`${mark}/..`);
    });

    test("§2.3 — le marqueur LU côté OGC SÉLECTIONNE la ligne côté écriture", async ({
        request,
    }) => {
        // 🛑 THIS TEST FIRST ASSERTED A STRING EQUALITY, and that was a PROXY rather
        // than the property. Measured on 20/09/2026 against the CI bench: for an instant
        // whose microseconds end in a zero, pygeoapi pads to six digits
        // (`…711140+00:00`) where PostgREST serves PostgreSQL's canonical form
        // (`…71114+00:00`). The two strings DIFFER — roughly one row in ten — and the
        // first draft reddened, blaming the servers.
        //
        // What matters is not that the two texts are equal: it is that the marker SERVED
        // by the read side, sent back verbatim to the write side's `eq.` filter, SELECTS
        // the row. It does, because PostgREST casts the value instead of comparing text.
        // A server that compared text would lose the filter silently: §2.2 would read the
        // empty answer as a conflict, and the device would win every time.
        //
        // ⚠️ The workstation bench could not show this: the gap only appears on an instant
        // whose last digit is a zero, and the sampled row was not one. It took a SECOND
        // pair of servers to surface it.
        const fromOgc = await request.get(`${OGC_DELTA}?f=json&limit=1`);
        const feature = ((await fromOgc.json()) as OgcPage).features[0];
        if (!feature) throw new Error("la collection du delta ne sert aucune entité");
        const id = feature.id ?? feature.properties.id;
        const servedByOgc = feature.properties.updated_at;

        const filtered = await request.patch(
            `${REST_DELTA}?id=eq.${id}&updated_at=eq.${encodeURIComponent(servedByOgc)}`,
            {
                headers: {
                    Authorization: `Bearer ${devToken()}`,
                    "Content-Type": "application/json",
                    Prefer: "return=representation",
                },
                data: { [TEXT_ATTRIBUTE]: `e2e31-${Date.now()}` },
            }
        );
        expect(filtered.status()).toBe(200);
        const rows = (await filtered.json()) as BenchRow[];
        expect(
            rows.length,
            "une réponse vide ⇒ le marqueur de la LECTURE ne sélectionne pas la ligne à " +
                "l'ÉCRITURE : toute édition filtrée partirait dans la branche conflit"
        ).toBe(1);
        expect(rows[0]?.id).toBe(id);
    });

    test("§2.2 — un DELETE filtré rend LA LIGNE, et non une réponse vide", async ({ request }) => {
        // 🛑 THE FINDING OF THIS FILE, and it is on the WRITE side rather than on the
        // delta's. A server that deletes softly has to answer the delete with the row:
        // measured on 20/09/2026, a `BEFORE DELETE` trigger suppressing the delete makes
        // PostgREST's `RETURNING` empty, the filtered delete answers `200 []`, and §2.2
        // reads that as a CONFLICT. The queue then re-reads the row, keeps the tombstone
        // locally AS A LIVE ENTITY, and resends unfiltered. The delete lands, after a
        // detour that looks like a data race and is a contract miss.
        const created = await request.post(REST_DELTA, {
            headers: {
                Authorization: `Bearer ${devToken()}`,
                "Content-Type": "application/json",
                Prefer: "return=representation",
            },
            data: {
                local_id: `${LOCAL_ID_PREFIX}del`,
                [TITLE]: "Sonde suppression",
                [GEOM]: near(0, 0),
            },
        });
        const row = ((await created.json()) as BenchRow[])[0];
        if (!row) throw new Error("la création n'a rendu aucune ligne");

        const deleted = await request.delete(
            `${REST_DELTA}?id=eq.${row.id}&updated_at=eq.${encodeURIComponent(row.updated_at)}`,
            {
                headers: {
                    Authorization: `Bearer ${devToken()}`,
                    Prefer: "return=representation",
                },
            }
        );
        expect(deleted.status()).toBe(200);
        const returned = (await deleted.json()) as BenchRow[];
        expect(
            returned.length,
            "une réponse vide serait lue comme un conflit — §2.2, et la suppression a bien eu lieu"
        ).toBe(1);
        expect(returned[0]?.id).toBe(row.id);
    });

    // ─────────────────────────────────────────────────────────────────────────
    // The client path — what the device does with what the server serves.
    // ─────────────────────────────────────────────────────────────────────────

    test("§1.2 — la collection des rapatriements COMPLETS ne sert aucune pierre tombale", async ({
        request,
    }) => {
        // The two faces exist for this: a client declaring no `deletedProperty` never
        // consults one, so a tombstone reaching it would be stored as a live entity.
        const created = await request.post(REST_DELTA, {
            headers: {
                Authorization: `Bearer ${devToken()}`,
                "Content-Type": "application/json",
                Prefer: "return=representation",
            },
            data: {
                local_id: `${LOCAL_ID_PREFIX}live`,
                [TITLE]: "Sonde deux faces",
                [GEOM]: near(0.02, 0.01),
            },
        });
        const row = ((await created.json()) as BenchRow[])[0];
        if (!row) throw new Error("la création n'a rendu aucune ligne");
        await request.delete(`${REST_DELTA}?id=eq.${row.id}`, {
            headers: { Authorization: `Bearer ${devToken()}` },
        });

        // 🛑 ASK FOR THE ITEM, DO NOT ENUMERATE THE COLLECTION. The first draft listed
        // `?limit=200` and compared the two arrays — and read ten ids against ten,
        // because pygeoapi CLIPS a page to its `server.limit` (10 here, kept small on
        // purpose so pagination stays testable). It reddened blaming the views, and the
        // fault was the instrument: counting a PAGE to decide a SET. The neighbouring
        // spec carries the same warning at its extent test; this file earned it twice.
        const onDelta = await request.get(`${OGC_DELTA}/${row.id}?f=json`);
        const onLive = await request.get(`${OGC_LIVE}/${row.id}?f=json`);

        expect(onDelta.status(), "la face du delta PORTE la pierre tombale").toBe(200);
        expect(
            ((await onDelta.json()) as OgcFeature).properties.deleted_at,
            "et elle la sert AVEC son instant de suppression"
        ).toBeTruthy();
        expect(onLive.status(), "la face du complet NE LA PORTE PAS").toBe(404);
    });

    test("§1.3 — une pierre tombale RETIRE la copie de l'appareil", async ({ page, request }) => {
        await armDelta(page);
        await page.goto("/", { waitUntil: "domcontentloaded" });
        await expect(page.locator("#geoleaf-map")).toBeVisible({ timeout: 20000 });
        // The storage engine is a DEFERRED chunk: without this wait we would measure the
        // facade's bounded wait instead of the pull.
        await page.waitForFunction(
            () => !!(window as EarlyWin<EarlyApi>).GeoLeaf?.Storage?.DB,
            null,
            { timeout: 20000 }
        );

        const created = await request.post(REST_DELTA, {
            headers: {
                Authorization: `Bearer ${devToken()}`,
                "Content-Type": "application/json",
                Prefer: "return=representation",
            },
            data: {
                local_id: `${LOCAL_ID_PREFIX}tomb`,
                [TITLE]: "Sonde pierre tombale",
                [GEOM]: near(0.005, -0.005),
            },
        });
        const row = ((await created.json()) as BenchRow[])[0];
        if (!row) throw new Error("la création n'a rendu aucune ligne");

        /** Server ids currently in the device's `features` store. */
        const storedIds = (): Promise<{ err?: string; ids?: string[] }> =>
            page.evaluate(
                () =>
                    new Promise<{ err?: string; ids?: string[] }>((resolve) => {
                        const q = indexedDB.open("geoleaf-db");
                        q.onerror = () => resolve({ err: String(q.error?.name) });
                        q.onsuccess = () => {
                            const db = q.result;
                            if (!db.objectStoreNames.contains("features")) {
                                db.close();
                                resolve({ err: "store `features` absent" });
                                return;
                            }
                            const all = db.transaction("features").objectStore("features").getAll();
                            all.onerror = () => {
                                db.close();
                                resolve({ err: String(all.error?.name) });
                            };
                            all.onsuccess = () => {
                                const rows = (all.result ?? []) as { serverId?: unknown }[];
                                db.close();
                                resolve({ ids: rows.map((r) => String(r.serverId)) });
                            };
                        };
                    })
            );

        const first = await page.evaluate(
            (layer) => (window as Win<Api>).GeoLeaf.Storage.pullLayer(layer),
            LAYER
        );
        expect(first.refused, "le premier rapatriement ne doit pas refuser").toBeNull();
        expect(first.mode, "le premier rapatriement d'une couche à delta est COMPLET").toBe("full");
        expect((await storedIds()).ids, "l'entité créée est sur l'appareil").toContain(
            String(row.id)
        );

        // Tombstone it, then pull again: this one is a delta, and it must remove the copy.
        await request.delete(`${REST_DELTA}?id=eq.${row.id}`, {
            headers: { Authorization: `Bearer ${devToken()}` },
        });

        const second = await page.evaluate(
            (layer) => (window as Win<Api>).GeoLeaf.Storage.pullLayer(layer),
            LAYER
        );
        expect(second.refused, "le second rapatriement ne doit pas refuser").toBeNull();
        expect(second.mode, "le second rapatriement doit être un DELTA").toBe("delta");
        expect(
            (await storedIds()).ids,
            "la pierre tombale doit retirer la copie — sinon la suppression n'est jamais apprise"
        ).not.toContain(String(row.id));
    });
});
