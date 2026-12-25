/**
 * Profiles kept by an offline preparation: what is kept, what is found again, what never is.
 */
import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createTileReader } from "../dem-tiles.js";
import { getPluginConfig } from "../config.js";
import { forgetKept, keyOf, MAX_KEPT, readKept, writeKept } from "../kept-elevations.js";
import { computeProfile, keepProfile } from "../line-profile.js";
import { followOfflineCache, stopFollowing } from "../on-demand.js";
import {
    forgetPreparedProfiles,
    keepPreparedProfiles,
    stopPreparation,
    type PreparationDetail,
} from "../offline-preparation.js";
import { flat, installPage, pngAnnouncing, removePage, stubFetch } from "./_helpers/tiles.js";

type Json = Record<string, unknown>;

const LINE = [
    [6.887, 45.96],
    [6.892, 45.981],
];
const DEM = { url: "https://dem.test/{z}/{x}/{y}.png", attribution: "© dem.test" };
const dem = { dem: DEM, fallbackDem: false };
/** Every tile read here, built once: four hundred of them are, under the cap. */
const GROUND = flat(500, 64);
const signal = new AbortController().signal;
const reader = () => createTileReader({ readPixels: async () => GROUND });
const online = (): string[] => stubFetch(() => new Response(pngAnnouncing(64)));
const offline = (): string[] =>
    stubFetch(() => {
        throw new TypeError("Failed to fetch");
    });
const compute = (line: unknown = LINE) => computeProfile(line, undefined, reader());
const keep = (line: unknown = LINE, profileId = "p") =>
    keepProfile(line, profileId, signal, reader());

/** Writes a record as another version, or someone else, might have. */
async function plant(change: Json): Promise<void> {
    const key = await keyOf(LINE, getPluginConfig());
    const db = await new Promise<IDBDatabase>((resolve) => {
        const open = indexedDB.open("geoleaf-elevation-profile");
        open.onsuccess = () => resolve(open.result);
    });
    await new Promise<void>((resolve) => {
        const transaction = db.transaction("elevations", "readwrite");
        const store = transaction.objectStore("elevations");
        const read = store.get(key!);
        read.onsuccess = () => store.put({ ...(read.result as Json), ...change });
        transaction.oncomplete = () => resolve();
    });
    db.close();
}

beforeEach(() => {
    vi.stubGlobal("indexedDB", new IDBFactory());
    installPage(dem);
});
afterEach(() => {
    stopPreparation();
    removePage();
});

describe("garder et retrouver", () => {
    it("un profil gardé revient entier, crédit compris, sans une requête", async () => {
        online();
        const shown = await compute();
        expect(await keep()).toBe("kept");
        const asked = offline();

        expect(await compute()).toEqual(shown);
        expect(shown.ok && shown.profile.credits).toEqual(["© dem.test"]);
        expect(asked).toEqual([]);
    });

    it("regarder un profil ne le garde pas : la préparation seule le fait", async () => {
        online();
        await compute();
        offline();
        expect(await compute()).toEqual({ ok: false, reason: "network" });
    });

    it("de nouvelles classes de pente s'appliquent à un profil déjà gardé", async () => {
        online();
        await keep(LINE);
        installPage({ ...dem, slopeClasses: [1, 2, 3, 4] });
        offline();
        expect((await compute()).ok).toBe(true);
    });

    it("une ligne qui porte ses altitudes n'a rien à garder", async () => {
        expect(await keep(LINE.map((v) => [...v, 100]))).toBe("needless");
    });

    it.each([
        // Moved as a whole: as many points as before, so only the key can tell.
        ["le circuit déplacé", {}, LINE.map(([x, y]) => [x! + 0.1, y])],
        ["une altitude ajoutée", {}, [LINE[0], [6.892, 45.981, 900]]],
        ["le sens inverse", {}, [...LINE].reverse()],
        ["un autre pas", { sampling: { stepMetres: 20 } }, LINE],
        ["une autre source", { dem: { ...DEM, url: "https://b.test/{z}/{x}/{y}.png" } }, LINE],
        ["un autre repli", { fallbackDem: DEM }, LINE],
    ])("%s ne retrouve jamais l'ancien profil", async (_name, branch, line) => {
        online();
        await keep();
        installPage({ ...dem, ...branch });
        offline();
        expect(await compute(line)).toEqual({ ok: false, reason: "network" });
    });

    it.each([
        ["tronquée", { elevations: new Float64Array(3).fill(500) }],
        ["sans altitudes", { elevations: undefined }],
        ["un objet qui imite un tableau", { elevations: { length: 240, every: 1 } }],
        ["un trou", { elevations: new Float64Array(240).fill(NaN) }],
        ["une altitude impossible", { elevations: new Float64Array(240).fill(1e6) }],
        ["un crédit qui n'est pas du texte", { credits: [{ html: "x" }] }],
        ["sans crédits", { credits: undefined }],
    ])("une entrée %s est jetée, et le profil recalculé", async (_name, change) => {
        online();
        const shown = await compute();
        const points = shown.ok ? shown.profile.elevations.length : 0;
        await keep();
        // The same length as the real one, but for the truncated entry: only the value is wrong.
        const { elevations } = change as { elevations?: Float64Array };
        if (ArrayBuffer.isView(elevations) && elevations.length > 3) {
            change = { elevations: new Float64Array(points).fill(elevations[0]!) };
        }
        await plant(change);
        const key = (await keyOf(LINE, getPluginConfig()))!;

        expect(await compute()).toEqual(shown);
        expect(await readKept(key, points)).toBeNull();
        offline();
        expect(await compute()).toEqual({ ok: false, reason: "network" });
    });

    it("au-delà du plafond, les plus anciens partent", async () => {
        const entry = { elevations: new Float64Array([1, 2]), credits: ["©"] };
        const now = vi.spyOn(Date, "now");
        for (let i = 0; i <= MAX_KEPT; i++) {
            now.mockReturnValue(1000 + i);
            expect(await writeKept(`k${i}`, "p", entry)).toBe(true);
        }
        expect(await readKept("k0", 2)).toBeNull();
        expect(await readKept("k1", 2)).toMatchObject({ credits: ["©"] });
        expect(await readKept(`k${MAX_KEPT}`, 2)).not.toBeNull();
    });

    it("vider un profil laisse ceux d'un autre", async () => {
        const entry = { elevations: new Float64Array([1, 2]), credits: [] };
        await writeKept("a", "one", entry);
        await writeKept("b", "two", entry);
        await forgetKept("one");
        expect(await readKept("a", 2)).toBeNull();
        expect(await readKept("b", 2)).not.toBeNull();
    });

    it.each([
        [
            "la base refusée",
            () =>
                vi.stubGlobal("indexedDB", {
                    open: () => {
                        throw new DOMException("denied", "SecurityError");
                    },
                }),
        ],
        ["aucun contexte sécurisé", () => vi.stubGlobal("crypto", {})],
    ])("%s : le profil se calcule comme avant, rien n'est gardé", async (_name, refuse) => {
        refuse();
        online();
        expect((await compute()).ok).toBe(true);
        expect(await keep()).toBe("unkept");
    });
});

describe("après une préparation hors ligne", () => {
    const button = [{ widget: "action", options: { actionId: "elevation-profile.open" } }];
    const layer = (id: string, fields: unknown = button): Json => ({
        id,
        dataFile: `data/${id}.geojson`,
        _layerDirectory: `layers/${id}`,
        attributes: { fields },
    });
    const stored = (...ids: string[]): string[] =>
        ids.map((id) => `./profiles/p/layers/${id}/data/${id}.geojson`);
    const line = (shift: number, z?: number): Json => ({
        properties: {},
        geometry: {
            type: "LineString",
            coordinates: LINE.map(([x, y]) => [x! + shift, y, ...(z ? [z] : [])]),
        },
    });
    const success = vi.fn();
    const warning = vi.fn();
    let onMap: Record<string, Json[]>;

    /** A page with these layers declared, and the files it serves. */
    function page(layers: Json[], files: Record<string, unknown> = {}, branch: Json = {}) {
        installPage({ ...dem, ...branch });
        const host = (globalThis as unknown as { GeoLeaf: Json }).GeoLeaf;
        const config = host["Config"] as Json;
        host["Config"] = { ...config, getActiveProfile: () => ({ id: "p", layers }) };
        host["Layers"] = { getFeatures: (id: string) => onMap[id] ?? [] };
        host["_UINotifications"] = { success, warning };
        host["I18n"] = { getLabel: (key: string) => `${key} {0}/{1}` };
        // The page's own reader decodes here: every tile is flat.
        vi.stubGlobal("createImageBitmap", async () => ({ width: 64, height: 64, close() {} }));
        vi.stubGlobal(
            "OffscreenCanvas",
            class {
                getContext = () => ({ drawImage: () => undefined, getImageData: () => GROUND });
            }
        );
        return stubFetch((url) => {
            const id = /data\/(.+)\.geojson$/.exec(url)?.[1];
            if (!id) return new Response(pngAnnouncing(64));
            return id in files
                ? new Response(JSON.stringify(files[id]))
                : new Response("", { status: 404 });
        });
    }
    const prepare = (detail: PreparationDetail) =>
        keepPreparedProfiles({ profileId: "p", ...detail });
    const collection = (...features: Json[]) => ({ type: "FeatureCollection", features });

    beforeEach(() => {
        onMap = {};
        success.mockClear();
        warning.mockClear();
        const base = document.createElement("base");
        base.href = "https://app.test/carte/";
        document.head.append(base);
        return () => base.remove();
    });

    it("garde les circuits des couches au bouton, montrées ou non, et dit combien", async () => {
        onMap = { shown: [line(0)] };
        page([layer("shown"), layer("hidden"), layer("plain", [])], {
            hidden: collection(line(0.01), line(0.02, 800)),
            plain: collection(line(0.03)),
        });
        await prepare({ cached: stored("shown", "hidden", "plain") });

        expect(success).toHaveBeenCalledExactlyOnceWith("elevation-profile.kept.all 2/{1}");
        offline();
        const read = async (f: Json) => (await compute((f["geometry"] as Json)["coordinates"])).ok;
        expect([await read(line(0)), await read(line(0.01))]).toEqual([true, true]);
        expect(await read(line(0.03))).toBe(false);
    });

    it("un fichier troué (`features: [null]`) garde ses circuits lisibles, sans lever", async () => {
        page([layer("holed")], { holed: collection(null as unknown as Json, line(0.01)) });
        await prepare({ cached: stored("holed") });

        expect(success).toHaveBeenCalledExactlyOnceWith("elevation-profile.kept.all 1/{1}");
    });

    it("une couche non préparée n'est ni lue ni gardée, et rien n'est annoncé", async () => {
        const asked = page([layer("a")], { a: collection(line(0)) });
        await prepare({ cached: stored("b") });
        expect(asked).toEqual([]);
        expect(success).not.toHaveBeenCalled();
        expect(warning).not.toHaveBeenCalled();
    });

    it("ce qui manque se dit : fichier illisible, couche rapatriée absente de la carte", async () => {
        page([layer("a"), layer("broken"), layer("pulled")], { a: collection(line(0)) });
        await prepare({
            cached: stored("a", "broken"),
            pulledLayers: [{ layerId: "pulled", written: 3 }],
        });
        expect(warning).toHaveBeenCalledExactlyOnceWith("elevation-profile.kept.some 1/5");
    });

    it("un hôte muet n'est pas sollicité pour chaque circuit", async () => {
        onMap = { a: Array.from({ length: 12 }, (_, i) => line(i / 100)) };
        page([layer("a")]);
        const asked = offline();
        await prepare({ cached: stored("a") });
        expect(warning).toHaveBeenCalledExactlyOnceWith("elevation-profile.kept.some 0/12");
        expect(asked.length).toBeLessThan(30);
    });

    it("le plafond de tuiles arrête les lectures, pas le décompte", async () => {
        // One degree apart, a quarter of a degree long: no tile is shared, and each takes several.
        const long = (x: number): Json => ({
            geometry: {
                type: "LineString",
                coordinates: [
                    [x, 45.96],
                    [x + 0.25, 45.96],
                ],
            },
        });
        onMap = { a: Array.from({ length: 120 }, (_, i) => long(i - 60)) };
        // A coarse step: the tiles are what is counted, not the points.
        const asked = page([layer("a")], {}, { sampling: { stepMetres: 200 } });
        await prepare({ cached: stored("a") });
        expect(asked.length).toBeLessThanOrEqual(400);
        expect(asked.length).toBeGreaterThan(370);
        const [, kept, wanted] = /(\d+)\/(\d+)/.exec(warning.mock.calls[0]![0] as string)!;
        expect(wanted).toBe("120");
        expect(Number(kept)).toBeGreaterThan(40);
    });

    it("un vidage en cours de préparation l'arrête et ne laisse rien", async () => {
        onMap = { a: [line(0), line(0.01)] };
        page([layer("a")]);
        const running = prepare({ cached: stored("a") });
        await forgetPreparedProfiles("p");
        await running;
        expect(success).not.toHaveBeenCalled();
        offline();
        expect((await compute()).ok).toBe(false);
    });

    it("les annonces du core suffisent : préparé, puis vidé", async () => {
        onMap = { a: [line(0)] };
        page([layer("a")]);
        followOfflineCache();
        const announce = (name: string, detail: Json) =>
            document.dispatchEvent(new CustomEvent(name, { detail }));
        announce("geoleaf:cache:completed", { profileId: "p", cached: stored("a") });
        await vi.waitFor(() => expect(success).toHaveBeenCalledOnce(), { timeout: 4000 });
        offline();
        expect((await compute()).ok).toBe(true);

        announce("geoleaf:cache:cleared", { profileId: "p", deleted: 1 });
        await vi.waitFor(async () => expect((await compute()).ok).toBe(false));
        stopFollowing();
    });

    it("greffon coupé : rien", async () => {
        onMap = { a: [line(0)] };
        const asked = page([layer("a")], {}, { enabled: false });
        await prepare({ cached: stored("a") });
        expect(asked).toEqual([]);
        expect(warning).not.toHaveBeenCalled();
    });
});
