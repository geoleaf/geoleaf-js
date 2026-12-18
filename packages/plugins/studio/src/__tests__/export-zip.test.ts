// @vitest-environment node
/*!
 * @geoleaf-plugins/studio — the exported archive through the studio's zip
 * © 2026 Mattieu Pottier — MIT License
 *
 * The archive `@geoleaf/profile-kit` lays out, written and read back by the studio's own zip:
 * byte for byte, every file.
 */
import {
    addLayer,
    addModule,
    archiveFiles,
    type AssetStore,
    compileProfile,
    createEmptyDraft,
    loadDescriptor,
    loadValidators,
    type ProfileDraft,
} from "@geoleaf/profile-kit";
import { describe, expect, it } from "vitest";

import { readZip, writeZip } from "../adapters/zip.js";

async function digest(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
    const hash = await crypto.subtle.digest("SHA-256", bytes);
    return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

const store: AssetStore = {
    get: async () => undefined,
    put: async () => undefined,
    prune: async () => undefined,
};

const t = (key: string): string => key;

const demo = (): ProfileDraft =>
    addModule("legend").apply(addLayer("sites").apply(createEmptyDraft("demo")));

describe("archiveFiles — through the studio's zip", () => {
    it("round-trips byte for byte", async () => {
        const result = await compileProfile(demo(), {
            descriptor: await loadDescriptor(),
            validators: await loadValidators(),
            digest,
        });
        if (result.kind !== "compiled") throw new Error("blocked");
        const files = await archiveFiles(result.profile, demo(), store, t);
        const back = readZip(writeZip(files), {
            maxEntries: 100,
            maxEntryBytes: 1 << 20,
            maxTotalBytes: 1 << 22,
            maxRatio: 1000,
        });
        expect(new Map(back.map((e) => [e.name, e.bytes]))).toEqual(files);
    });
});
