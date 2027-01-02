/*!
 * @geoleaf-plugins/studio — « forget this device »
 * © 2026 Mattieu Pottier — MIT License
 */
/**
 * The real entry of this plugin, its real store and the core's real `Storage.forgetDevice()`. The
 * draft is a whole profile, data files included: it belongs to whoever drew it, and the next
 * person at the device was offered it back.
 */
import "fake-indexeddb/auto";

import { Blob as NodeBlob } from "node:buffer";
import { BroadcastChannel as NodeBroadcastChannel } from "node:worker_threads";

import { createFakeInterface } from "@geoleaf/build-config/vitest/fake-interface.mjs";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { PluginRegistry } from "../../../../core/src/kernel/api/plugin-registry.js";
import { Storage } from "../../../../core/src/kernel/storage/facade.js";
import { STUDIO_CHANNEL } from "../adapters/forget-draft.js";
import {
    canKeepBytes,
    createIndexedDbAssetStore,
    createIndexedDbStore,
} from "../adapters/indexeddb-store.js";
import type { DraftSnapshot } from "@geoleaf/profile-kit";

const databases = async () => (await indexedDB.databases()).map(({ name }) => name);

const host = globalThis as { GeoLeaf?: unknown };
const draft = createIndexedDbStore(indexedDB);
const assets = createIndexedDbAssetStore(indexedDB);

beforeAll(async () => {
    // jsdom's own Blob does not survive a structured clone: the studio would work in memory.
    globalThis.Blob = NodeBlob as unknown as typeof Blob;
    host.GeoLeaf = {
        UI: createFakeInterface().UI,
        Storage,
        plugins: PluginRegistry,
        Config: { get: (_key: string, fallback: unknown) => fallback },
    };
    await import("../entry.js");
});

afterEach(() => {
    vi.restoreAllMocks();
});

describe("studio — forget step", () => {
    it("🛑 erases the draft and the data files", async () => {
        await draft.write({ marker: "someone's work" } as unknown as DraftSnapshot);
        await assets.put("k1", new Blob(["a,b"]));
        const report = await Storage.forgetDevice();
        expect(report.erased).toContain("plugin:studio");
        expect(report.failed).toEqual([]);
        expect(await databases()).not.toContain("geoleaf-studio");
        await expect(draft.read()).resolves.toBeUndefined();
    });

    it("🛑 an open studio is closed first, and does not write its draft again", async () => {
        const { closeStudio, openStudio } = await import("../studio-api.js");
        await expect(openStudio()).resolves.toBe(true);
        expect(document.querySelector(".gl-studio")).not.toBeNull();
        expect((await Storage.forgetDevice()).failed).toEqual([]);
        expect(document.querySelector(".gl-studio")).toBeNull();
        window.dispatchEvent(new Event("pagehide"));
        await closeStudio();
        await expect(draft.read()).resolves.toBeUndefined();
    });

    it("🛑 a store that outlives the database does not make it again", async () => {
        await expect(canKeepBytes(indexedDB)).resolves.toBe(true);
        await draft.write({ marker: "someone's work" } as unknown as DraftSnapshot);
        await Storage.forgetDevice();
        // What a studio left open does next, in this page or in another tab.
        await expect(draft.write({ marker: "again" } as unknown as DraftSnapshot)).rejects.toThrow(
            /erased/
        );
        await expect(assets.put("k2", new Blob(["a,b"]))).rejects.toThrow(/erased/);
        await expect(assets.prune(new Set())).resolves.toBeUndefined();
        await expect(assets.get("k2")).resolves.toBeUndefined();
        await expect(draft.clear()).resolves.toBeUndefined();
        expect(await databases()).not.toContain("geoleaf-studio");
    });

    it("🛑 says it when the browser refuses", async () => {
        vi.spyOn(indexedDB, "deleteDatabase").mockImplementation(() => {
            throw new Error("database refused");
        });
        const report = await Storage.forgetDevice();
        expect(report.failed).toEqual([
            expect.objectContaining({ part: "plugin:studio", reason: "database refused" }),
        ]);
    });
});

describe("studio — forgotten from another tab", () => {
    /** The other tab: a channel of its own, as another page has. */
    let other: NodeBroadcastChannel;
    beforeEach(() => {
        vi.stubGlobal("BroadcastChannel", NodeBroadcastChannel);
        other = new NodeBroadcastChannel(STUDIO_CHANNEL);
    });
    afterEach(() => {
        other.close();
        vi.unstubAllGlobals();
    });

    it("🛑 tells the other tabs", async () => {
        const heard = new Promise<unknown>((resolve) => {
            other.onmessage = (event) => resolve((event as unknown as MessageEvent).data);
        });
        await Storage.forgetDevice();
        await expect(heard).resolves.toEqual({ type: "forgotten" });
    });

    it("🛑 closes the open studio, its pending work dropped, and leaves no database", async () => {
        const { openStudio } = await import("../studio-api.js");
        await expect(openStudio()).resolves.toBe(true);
        // A new profile is work to save, within the delay of the next write.
        const create = document.querySelector<HTMLElement>(".gl-studio nav button");
        expect(create).not.toBeNull();
        create?.click();
        other.postMessage({ type: "something else" });
        await new Promise((resolve) => setTimeout(resolve, 50));
        expect(document.querySelector(".gl-studio")).not.toBeNull();
        expect(await databases()).toContain("geoleaf-studio");

        // The other tab erases, then says so; what this one had in flight may have come between.
        other.postMessage({ type: "forgotten" });
        await vi.waitFor(() => expect(document.querySelector(".gl-studio")).toBeNull());
        await vi.waitFor(async () => expect(await databases()).not.toContain("geoleaf-studio"));
        window.dispatchEvent(new Event("pagehide"));
        await new Promise((resolve) => setTimeout(resolve, 700));
        expect(await databases()).not.toContain("geoleaf-studio");
    });

    it("opens again afterwards, on a new profile", async () => {
        const { endStudio, openStudio } = await import("../studio-api.js");
        await expect(openStudio()).resolves.toBe(true);
        expect(document.querySelector(".gl-studio")).not.toBeNull();
        await endStudio();
    });

    it("erases as before in a browser without BroadcastChannel", async () => {
        vi.stubGlobal("BroadcastChannel", undefined);
        const { openStudio } = await import("../studio-api.js");
        await expect(openStudio()).resolves.toBe(true);
        expect((await Storage.forgetDevice()).failed).toEqual([]);
        expect(await databases()).not.toContain("geoleaf-studio");
    });
});
