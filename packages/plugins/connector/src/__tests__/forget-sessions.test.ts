/**
 * forget-sessions.test.ts — no token stays on a device that was asked to forget its user.
 *
 * The real entry, the real core registry and `forgetDevice`, over `fake-indexeddb`: what is judged
 * is what the DATABASE holds once the report is in, and whether the report tells the truth.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { IDBFactory, IDBObjectStore as FakeObjectStore } from "fake-indexeddb";
import type { ConnectorConfig } from "../config.js";

const BASE = "https://api.example.com";
const OTHER = "https://other.example.com";
const config = (baseUrl: string): ConnectorConfig => ({
    baseUrl,
    auth: { endpoint: `${baseUrl}/auth`, requireSession: false },
});

type Core = typeof import("../../../../core/src/kernel/storage/facade.js");

/** A page: its own module graph over the one database, with the plugin loaded by its entry. */
async function page(): Promise<{
    Storage: Core["Storage"];
    api: typeof import("../connector-api.js");
}> {
    vi.resetModules();
    const { Storage } = await import("../../../../core/src/kernel/storage/facade.js");
    const { PluginRegistry } = await import("../../../../core/src/kernel/api/plugin-registry.js");
    vi.stubGlobal("GeoLeaf", { Storage, plugins: PluginRegistry });
    await import("../entry.js");
    return { Storage, api: await import("../connector-api.js") };
}

/** The addresses whose session the database holds. */
async function stored(): Promise<IDBValidKey[]> {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const open = indexedDB.open("geoleaf-connector", 1);
        open.onsuccess = () => resolve(open.result);
        open.onerror = () => reject(open.error);
    });
    const keys = await new Promise<IDBValidKey[]>((resolve) => {
        const all = db.transaction("auth-tokens").objectStore("auth-tokens").getAllKeys();
        all.onsuccess = () => resolve(all.result);
    });
    db.close();
    return keys;
}

beforeEach(() => {
    vi.stubGlobal("indexedDB", new IDBFactory());
    localStorage.clear();
    vi.stubGlobal(
        "fetch",
        vi.fn(
            async () =>
                new Response(JSON.stringify({ token: "t", expiresIn: 3600 }), {
                    status: 200,
                    headers: { "Content-Type": "application/json" },
                })
        )
    );
});

afterEach(async () => {
    (await import("../fetch-interceptor.js")).uninstall();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});

describe("« oublier cet appareil » — les sessions gardées", () => {
    it("🛑 une page qui n'a rien configuré efface la session de la précédente", async () => {
        const before = await page();
        await before.api.configure(config(BASE));
        await before.api.signIn("alice", "x");
        expect(await stored()).toEqual([BASE]);

        const { Storage } = await page();
        const report = await Storage.forgetDevice();

        expect(report.erased).toContain("plugin:connector");
        expect(report.failed).toEqual([]);
        expect(await stored()).toEqual([]);
    });

    it("🛑 la session de chaque API part, pas celle de la configuration en cours seulement", async () => {
        const { Storage, api } = await page();
        await api.configure(config(OTHER));
        await api.signIn("alice", "x");
        await api.configure(config(BASE));
        await api.signIn("alice", "x");
        expect([...(await stored())].sort()).toEqual([BASE, OTHER].sort());

        await Storage.forgetDevice();

        expect(await stored()).toEqual([]);
        expect(await api.getSession()).toMatchObject({ state: "absent" });
    });

    it("🛑 un effacement refusé par le navigateur est dit dans `failed`, jamais dans `erased`", async () => {
        const { Storage, api } = await page();
        await api.configure(config(BASE));
        await api.signIn("alice", "x");
        vi.spyOn(console, "warn").mockImplementation(() => undefined);
        const refuse = (): never => {
            throw new Error("disk refuses");
        };
        const spies = [
            vi.spyOn(FakeObjectStore.prototype, "delete").mockImplementation(refuse),
            vi.spyOn(FakeObjectStore.prototype, "clear").mockImplementation(refuse),
        ];

        const report = await Storage.forgetDevice();
        for (const spy of spies) spy.mockRestore();

        expect(report.erased).not.toContain("plugin:connector");
        expect(report.failed).toEqual([{ part: "plugin:connector", reason: "disk refuses" }]);
        expect(await stored()).toEqual([BASE]);
    });

    it("un navigateur sans base n'a rien à effacer, et ce n'est pas un échec", async () => {
        vi.stubGlobal("indexedDB", undefined);
        const { Storage } = await page();
        expect((await Storage.forgetDevice()).erased).toContain("plugin:connector");
    });
});
