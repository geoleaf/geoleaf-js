/**
 * 200 — A PERSON WHO ASKS TO SEND IS OBEYED, ONCE
 *
 * After a failed attempt the queue waits — 30 s, then longer — before trying again by itself.
 * The strip's button waited with it: pressed during the delay it sent nothing and said nothing.
 * It now tries at once. The automatic delay does not move, and a press never sends twice.
 *
 * What is counted is what the server RECEIVED, never an event of the page: the four ways an
 * entry could be lost or doubled — a cut, a reload, an answer that never came back, a second
 * tab — are each played to the end, down to an empty queue and one row on the server.
 */
import type { BrowserContext, Page, Route } from "@playwright/test";

import { test, expect } from "./helpers/test.js";
import { baseURL } from "./helpers/base-url.js";
import { armDrainWitness, waitEngineArmed } from "./helpers/boot.js";
import { serveBasemapTilesLocally } from "./helpers/basemap.js";
import { GEOLEAF_DB, readStore } from "./helpers/idb.js";
import type { Win } from "./helpers/page-api.js";
import {
    REFERENCE_PROFILE,
    bundleLayer,
    layerWith,
    positionInExtent,
    rewriteBundle,
    titleProperty,
} from "./helpers/reference-profile.js";

test.use({ baseURL: baseURL("core"), serviceWorkers: "block" });

const LAYER = layerWith(
    { geometry: "point", editable: true, titled: true },
    "une couche de points modifiable et titrée"
);
const TITLE = titleProperty(LAYER);
const HEART = positionInExtent(0.5, 0.5);
const ENDPOINT = "https://e2e-manual.invalid/captures";
const ACTION = ".gl-sync-banner__action";

/** What this spec calls on the page. */
interface Api {
    Storage: {
        applyEdit(edit: unknown): Promise<{ entryId?: string; refused?: string }>;
        pushOutbox(): Promise<unknown>;
    };
}

/** An entry of the outbox, reduced to what this spec reads. */
interface OutboxRow {
    state: string;
    attempts: number;
}

/** A server simulated by a route: what it received, and how it answers now. */
interface Server {
    bodies: string[];
    answer: (route: Route) => Promise<void>;
}

const unavailable = (route: Route) => route.fulfill({ status: 503, body: "maintenance" });
const created = (route: Route) =>
    route.fulfill({ status: 201, contentType: "application/json", body: '[{"id":7}]' });

/** Lays the server and the write target on the CONTEXT: both tabs, and every reload, get them. */
async function layServer(context: BrowserContext): Promise<Server> {
    const server: Server = { bodies: [], answer: unavailable };
    await context.route(`${ENDPOINT}**`, async (route) => {
        if (route.request().method() !== "POST") return route.fulfill({ status: 204 });
        server.bodies.push(route.request().postData() ?? "");
        return server.answer(route);
    });
    await rewriteBundle(context, (bundle) => {
        bundleLayer(bundle, LAYER).write = {
            enabled: true,
            endpoint: ENDPOINT,
            dialect: "collection",
            geometryProperty: "geom",
            properties: [TITLE],
        };
    });
    return server;
}

async function open(page: Page): Promise<void> {
    await armDrainWitness(page);
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await waitEngineArmed(page);
}

/** Makes one capture and lets its first attempt fail: the queue is now inside its delay. */
async function captureAndFail(page: Page, server: Server): Promise<void> {
    await page.evaluate(
        async ({ layer, title, at }) => {
            const { Storage } = (window as Win<Api>).GeoLeaf;
            const done = await Storage.applyEdit({
                layerId: layer,
                kind: "create",
                feature: {
                    type: "Feature",
                    geometry: { type: "Point", coordinates: [at.lng, at.lat] },
                    properties: { [title]: "saisie 200" },
                },
            });
            if (!done.entryId) throw new Error(`applyEdit refusé : ${done.refused}`);
            await Storage.pushOutbox();
        },
        { layer: LAYER.id, title: TITLE, at: HEART }
    );
    await expect.poll(async () => (await rows(page))[0]?.state).toBe("failed");
    expect(server.bodies.length, "le premier essai a atteint le serveur").toBeGreaterThan(0);
}

const rows = (page: Page) => readStore<OutboxRow>(page, { db: GEOLEAF_DB, store: "outbox" });

/** Nothing is owed any more: the store keeps no entry that still waits. */
const expectNothingOwed = (page: Page) =>
    expect.poll(async () => (await rows(page)).filter((r) => r.state !== "synced").length).toBe(0);

test.describe("200 — envoyer pendant le délai", () => {
    let server: Server;
    test.beforeEach(async ({ context, page }) => {
        await serveBasemapTilesLocally(context, REFERENCE_PROFILE);
        server = await layServer(context);
        await open(page);
        await captureAndFail(page, server);
    });

    test("🛑 la file attend d'elle-même, le bouton essaie tout de suite, un double appui n'envoie qu'une fois", async ({
        page,
    }) => {
        server.answer = created;
        const before = server.bodies.length;
        await page.evaluate(() => (window as Win<Api>).GeoLeaf.Storage.pushOutbox());
        expect(server.bodies, "le délai automatique tient").toHaveLength(before);

        await page.locator(ACTION).dblclick();
        await expectNothingOwed(page);
        expect(server.bodies).toHaveLength(before + 1);
    });

    test("🛑 un essai manuel qui échoue ne dépense ni essai ni saisie", async ({ page }) => {
        const [first] = await rows(page);
        const before = server.bodies.length;
        await page.locator(ACTION).click();
        await expect.poll(() => server.bodies.length).toBe(before + 1);
        await expect.poll(async () => (await rows(page))[0]?.state).toBe("failed");
        expect((await rows(page))[0]?.attempts).toBe(first?.attempts);

        // And the network cut under the button: the capture stays, and leaves on the next press.
        server.answer = (route) => route.abort("internetdisconnected");
        await page.locator(ACTION).click();
        await expect.poll(() => server.bodies.length).toBe(before + 2);
        await expect.poll(async () => (await rows(page))[0]?.state).toBe("failed");
        server.answer = created;
        await page.locator(ACTION).click();
        await expectNothingOwed(page);
        expect(server.bodies).toHaveLength(before + 3);
    });

    test("🛑 réponse perdue puis rechargement : la même saisie repart sous la même identité", async ({
        page,
    }) => {
        // The server wrote the row; its answer never arrived.
        server.answer = (route) => route.abort("connectionreset");
        const before = server.bodies.length;
        await page.locator(ACTION).click();
        await expect.poll(() => server.bodies.length).toBe(before + 1);
        await expect.poll(async () => (await rows(page))[0]?.state).toBe("failed");

        await page.reload({ waitUntil: "domcontentloaded" });
        await waitEngineArmed(page);
        server.answer = created;
        if ((await rows(page)).some((r) => r.state !== "synced")) {
            await page.locator(ACTION).click();
        }
        await expectNothingOwed(page);
        // One identity for every attempt: that is what lets a server recognise a replay.
        expect(new Set(server.bodies).size).toBe(1);
    });

    test("🛑 deux onglets pressés ensemble n'envoient qu'une fois, et le second se met à jour", async ({
        page,
        context,
    }) => {
        const second = await context.newPage();
        await open(second);
        await expect(second.locator(".gl-sync-banner__pending")).toContainText("1");

        let release = () => {};
        const held = new Promise<void>((resolve) => (release = resolve));
        server.answer = async (route) => {
            await held;
            await created(route);
        };
        const before = server.bodies.length;
        await Promise.all([page.locator(ACTION).click(), second.locator(ACTION).click()]);
        await expect.poll(() => server.bodies.length).toBe(before + 1);
        release();
        await expectNothingOwed(page);
        await expect(second.locator(".gl-sync-banner")).toBeHidden();
        await expect(page.locator(".gl-sync-banner")).toBeHidden();
        expect(server.bodies).toHaveLength(before + 1);
    });
});
