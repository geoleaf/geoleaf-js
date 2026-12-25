/**
 * 90 — A QUEUED WRITE DOES NOT FOLLOW A PROFILE SWITCH
 *
 * The drain resolves a write's target from the profile active at DRAIN time, and a profile
 * switch reloads the page, whose first drain replays what the previous page left. An edit
 * captured under one profile was thus sent, after a switch, to the endpoint of the other
 * profile's layer of the same id — with that profile's credentials, and no signal.
 *
 * What only this spec sees: the whole chain on the SHIPPED bundle — capture, real reload
 * onto another profile through `localStorage['gl-profile']`, boot drain, explicit drain.
 * The unit suite (`outbox-profile-routing.test.ts`) proves each seam; it cannot prove that
 * the reload carries the stamp across.
 *
 * ⚠️ The second profile is MADE homonymous here: it ships no layer of the proof layer's id, so
 * its bundle is rewritten on the wire to switch the offline engine on and declare the layer,
 * writing to an endpoint this spec owns. The rewrite is witnessed twice — the route counts its
 * interceptions, and the page must expose the injected target — or the spec would pass on a
 * profile that never had the layer.
 */

import type { Page } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { wipeOnOrigin } from "./helpers/db-seed.js";
import { GEOLEAF_DB, readStore } from "./helpers/idb.js";
import { armDrainWitness, waitEngineArmed } from "./helpers/boot.js";
import type { EarlyWin, LayersApi, Win } from "./helpers/page-api.js";
import {
    REFERENCE_PROFILE,
    geometryOf,
    layerWith,
    otherDeliverableProfile,
    positionInExtent,
    titleProperty,
    type ProfileBundle,
} from "./helpers/reference-profile.js";

const ORIGIN = baseURL("core");
/** The proof layer of profile A: editable points. Profile B is given a layer of the same id. */
const LAYER = layerWith(
    { geometry: "point", editable: true, titled: true },
    "une couche de points modifiable et titrée"
);
/** The one property a capture carries: the layer's title. */
const TITLE = titleProperty(LAYER);
const PROFILE_A = REFERENCE_PROFILE;
const PROFILE_B = otherDeliverableProfile();
/** Profile A's endpoint: refused on the wire, so the capture stays queued. */
const HOST_A = "https://e2e-profil-a.invalid";
/** Profile B's endpoint: owned by this spec, every request to it is counted. */
const HOST_B = "https://e2e-profil-b.test";
/** The data file of B's homonymous layer, served by this spec. */
const B_DATA_FILE = "e2e-profil-b-sites.geojson";
/** The name of the capture made under profile A. */
const A_NAME = "Saisi sous A";
/** The name of the one entity B's homonymous layer displays. */
const B_NAME = "Entité de B";
/** Where both entities are placed: the middle of profile A's extent. */
const AT = positionInExtent(0.5, 0.5);

test.use({ serviceWorkers: "block" });

/** A write target, as a layer declares it. */
interface WriteTarget {
    enabled: boolean;
    endpoint: string;
    dialect: string;
    geometryProperty: string;
    properties: string[];
}

/** What this spec calls on the page. */
interface Api extends LayersApi {
    Config: {
        getActiveProfile(): { layers?: { id: string; write?: Partial<WriteTarget> }[] } | null;
        getActiveProfileId(): string;
    };
    Storage: {
        applyEdit(edit: {
            layerId: string;
            kind: "create";
            feature: {
                type: "Feature";
                geometry: { type: "Point"; coordinates: [number, number] };
                properties: Record<string, unknown>;
            };
        }): Promise<{ entryId: string }>;
        pushOutbox(): Promise<unknown>;
    };
}

/** The flag this spec lays on `window`. */
type FlagWindow = Window & typeof globalThis & { __e2eAppReady?: boolean };

/** The bundle of profile B, with the member this spec adds a layer to. */
interface BundleB extends ProfileBundle {
    layersFile: { layers: { id: string; configFile: string; layerManagerId?: string }[] };
}

/** An entry of the outbox, reduced to what this spec reads. */
interface OutboxEntry {
    id: string;
    state: string;
    profileId?: string;
}

/**
 * Waits for the offline engine to be WIRED, then ARMED — its arming pass over, so the
 * capture under A is not that pass's to send, and the explicit drain under B is the first
 * to judge the entry. Requires `armDrainWitness`, posed in {@link captureUnderA}.
 */
async function waitForEngine(page: Page): Promise<void> {
    await waitEngineArmed(page);
}

/**
 * Rewrites profile B's bundle on the wire: offline engine on, and a writable layer of the proof
 * layer's id whose writes go to `HOST_B`. With `data`, the layer also displays one entity of its
 * own ({@link B_NAME}), served by this spec — what lets a spec see the layer drawn at all.
 *
 * @param options - `offlineRead` declares `offline.enabled` on B's layer, so its loader reads
 *   the device store first.
 * @returns How many times the bundle was rewritten — the witness that B really had the layer.
 */
async function rewriteProfileB(
    page: Page,
    options: { data?: boolean; offlineRead?: boolean } = {}
): Promise<{ rewrites: () => number }> {
    let rewrites = 0;
    await page.route(`**/profiles/${PROFILE_B}/profile-bundle.json**`, async (route) => {
        const response = await route.fetch();
        const bundle = (await response.json()) as BundleB;
        if (bundle.layerConfigs[LAYER.id]) {
            throw new Error(`le profil B livre déjà une couche \`${LAYER.id}\``);
        }
        bundle.layersFile.layers.push({
            id: LAYER.id,
            configFile: `layers/${LAYER.id}/${LAYER.id}_config.json`,
            layerManagerId: bundle.layersFile.layers[0]?.layerManagerId,
        });
        // A profile may ship its offline engine off: nothing would drain at all. The defect
        // needs a second profile that DOES drain, so it is switched on here.
        bundle.modules["offline"] = { ...bundle.modules["offline"], enabled: true };
        const config: ProfileBundle["layerConfigs"][string] = {
            id: LAYER.id,
            label: "Couche homonyme (E2E)",
            geometryType: "point",
            edition: { create: true, update: true, delete: true },
            write: {
                enabled: true,
                endpoint: `${HOST_B}/${LAYER.id}`,
                dialect: "collection",
                geometryProperty: "geom",
                properties: [TITLE],
            },
            ...(options.data ? { data: { directory: "data", file: B_DATA_FILE } } : {}),
            ...(options.offlineRead ? { offline: { enabled: true } } : {}),
        };
        bundle.layerConfigs[LAYER.id] = config;
        if (options.data) {
            // ⚠️ A layer is DRAWN only if a theme shows it and it has a style. Without these
            // two, measured: the layer never loads (`hasLayer` false, its data never fetched),
            // and a verdict "A's capture is not on B's layer" comes out green on a layer that
            // does not exist. The style is borrowed from a point layer B ships.
            const documents = (bundle.layerStyleDocuments ??= {});
            const donor = Object.values(bundle.layerConfigs).find(
                (candidate) =>
                    candidate.id !== LAYER.id &&
                    geometryOf(candidate) === "point" &&
                    Object.keys(documents[candidate.id] ?? {}).length > 0
            );
            const [styleId, style] = Object.entries(documents[donor?.id ?? ""] ?? {})[0] ?? [];
            const theme =
                bundle.themes.themes.find((t) => t.id === bundle.themes.defaultTheme) ??
                bundle.themes.themes[0];
            if (!styleId || !style || !theme) {
                throw new Error("le profil B n'a ni style de points à prêter, ni thème");
            }
            config.styles = {
                directory: "styles",
                default: `${styleId}.json`,
                available: [{ id: styleId, label: "Défaut", file: `${styleId}.json` }],
            };
            documents[LAYER.id] = { [styleId]: style };
            theme.layers.push({ id: LAYER.id, visible: true, style: styleId });
        }
        rewrites += 1;
        return route.fulfill({ response, json: bundle });
    });
    if (options.data) {
        await page.route(`**/${B_DATA_FILE}*`, (route) =>
            route.fulfill({
                contentType: "application/json",
                body: JSON.stringify({
                    type: "FeatureCollection",
                    features: [
                        {
                            type: "Feature",
                            id: "b-1",
                            geometry: { type: "Point", coordinates: [AT.lng, AT.lat] },
                            properties: { id: "b-1", [TITLE]: B_NAME },
                        },
                    ],
                }),
            })
        );
    }
    return { rewrites: () => rewrites };
}

/** Profile A: one capture on the proof layer, held in the queue by a refused endpoint. */
async function captureUnderA(page: Page): Promise<{ entryId: string; profileId: string }> {
    await armDrainWitness(page);
    await wipeOnOrigin(page, ORIGIN);
    await page.goto(`${ORIGIN}/`, { waitUntil: "domcontentloaded" });
    await page.evaluate((profile) => localStorage.setItem("gl-profile", profile), PROFILE_A);
    await page.reload({ waitUntil: "domcontentloaded" });
    await waitForEngine(page);
    const captured = await page.evaluate(
        async ({ layer, host, title, name, at }) => {
            const gl = (window as Win<Api>).GeoLeaf;
            const cfg = gl.Config.getActiveProfile()?.layers?.find((l) => l.id === layer);
            if (!cfg) throw new Error(`no layer ${layer} in the active profile`);
            cfg.write = {
                enabled: true,
                endpoint: `${host}/${layer}`,
                dialect: "collection",
                geometryProperty: "geom",
                properties: [title],
            };
            const res = await gl.Storage.applyEdit({
                layerId: layer,
                kind: "create",
                feature: {
                    type: "Feature",
                    geometry: { type: "Point", coordinates: [at.lng, at.lat] },
                    properties: { [title]: name },
                },
            });
            return { entryId: res.entryId, profileId: gl.Config.getActiveProfileId() };
        },
        { layer: LAYER.id, host: HOST_A, title: TITLE, name: A_NAME, at: AT }
    );
    expect(captured.entryId, "la saisie doit entrer en file").toBeTruthy();
    expect(captured.profileId).toBe(PROFILE_A);
    return captured;
}

test.describe("90 — une écriture en file reste à son profil", () => {
    test("🛑 après une bascule vers un profil à couche homonyme, rien ne part vers sa cible", async ({
        page,
    }) => {
        const sentToB: string[] = [];

        await page.route(`${HOST_A}/**`, (route) => route.abort());
        await page.route(`${HOST_B}/**`, (route) => {
            sentToB.push(`${route.request().method()} ${route.request().url()}`);
            return route.fulfill({ status: 201, contentType: "application/json", body: "[]" });
        });
        const bundle = await rewriteProfileB(page);

        const captured = await captureUnderA(page);

        // ── Switch to profile B, made homonymous, then drain explicitly.
        await page.evaluate((profile) => localStorage.setItem("gl-profile", profile), PROFILE_B);
        await page.reload({ waitUntil: "domcontentloaded" });
        await waitForEngine(page);
        const endpointB = await page.evaluate((layer) => {
            const gl = (window as Win<Api>).GeoLeaf;
            const cfg = gl.Config.getActiveProfile()?.layers?.find((l) => l.id === layer);
            return {
                active: gl.Config.getActiveProfileId(),
                endpoint: cfg?.write?.endpoint ?? null,
            };
        }, LAYER.id);
        expect(bundle.rewrites(), "le bundle du profil B doit avoir été réécrit").toBeGreaterThan(
            0
        );
        expect(endpointB).toEqual({ active: PROFILE_B, endpoint: `${HOST_B}/${LAYER.id}` });

        await page.evaluate(() => (window as Win<Api>).GeoLeaf.Storage.pushOutbox());

        expect(sentToB, "aucune écriture du profil A ne part vers la cible du profil B").toEqual(
            []
        );
        const rows = await readStore<OutboxEntry>(page, { db: GEOLEAF_DB, store: "outbox" });
        const entry = rows.find((r) => r.id === captured.entryId);
        expect(entry, "l'entrée attend, elle n'est ni envoyée ni supprimée").toBeTruthy();
        expect(entry?.state).not.toBe("quarantined");
        expect(entry?.profileId).toBe(PROFILE_A);
    });

    // 🛑 THE ENTITY, NOT ONLY THE ENTRY. The entry waits under its own profile, but the entity
    // it edits lives in the `features` store, shared by every profile of the origin. Two
    // readers drew it on B's homonymous layer: the boot restore, which merges every queued
    // creation, and — when B's layer reads the device first — the local read.
    for (const offlineRead of [false, true]) {
        const path = offlineRead ? "lecture locale de la couche" : "restauration du boot";
        test(`🛑 la saisie du profil A ne se dessine pas sur la couche homonyme de B (${path})`, async ({
            page,
        }) => {
            await page.route(`${HOST_A}/**`, (route) => route.abort());
            await page.route(`${HOST_B}/**`, (route) =>
                route.fulfill({ status: 201, contentType: "application/json", body: "[]" })
            );
            const bundle = await rewriteProfileB(page, { data: true, offlineRead });
            await page.addInitScript(() =>
                document.addEventListener("geoleaf:app:ready", () => {
                    (window as FlagWindow).__e2eAppReady = true;
                })
            );

            await captureUnderA(page);

            await page.evaluate(
                (profile) => localStorage.setItem("gl-profile", profile),
                PROFILE_B
            );
            await page.reload({ waitUntil: "domcontentloaded" });
            await waitForEngine(page);
            expect(
                bundle.rewrites(),
                "le bundle du profil B doit avoir été réécrit"
            ).toBeGreaterThan(0);

            /** Whether B's layer holds an entity of that name. */
            const drawn = (name: string): Promise<boolean> =>
                page.evaluate(
                    ({ layer, title, name }) => {
                        const gl = (window as EarlyWin<Partial<Api>>).GeoLeaf;
                        const features = gl?.Layers?.getFeatures(layer) ?? [];
                        return features.some((f) => f.properties?.[title] === name);
                    },
                    { layer: LAYER.id, title: TITLE, name }
                );
            // The restore pass runs on `geoleaf:app:ready`: the verdict waits for its trigger.
            await page.waitForFunction(() => (window as FlagWindow).__e2eAppReady === true, null, {
                timeout: 25000,
            });

            // The verdict: A's capture never appears on B's layer. Bounded, and long enough for
            // both restore passes to land — before the fix it appeared within it.
            const leaked = await expect
                .poll(() => drawn(A_NAME), { timeout: 4000 })
                .toBe(true)
                .then(
                    () => true,
                    () => false
                );
            expect(leaked, "la saisie du profil A ne se dessine pas sous B").toBe(false);

            // Witness, AFTER the verdict so that a red names the defect: B's layer is drawn, from
            // its own data — a verdict on a layer never drawn would prove nothing.
            await expect.poll(() => drawn(B_NAME), { timeout: 15000 }).toBe(true);
        });
    }
});
