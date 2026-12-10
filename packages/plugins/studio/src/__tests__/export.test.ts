// @vitest-environment node
/*!
 * @geoleaf-plugins/studio — export
 * © 2026 Mattieu Pottier — MIT License
 *
 * The profile as it leaves the studio: the manifest derived from the files present, the bundle
 * the shared assembly computes, named by its content, and an archive that holds nothing the
 * studio does not recognise.
 */
import { assembleBundle } from "@geoleaf/profile-bundle";
import { describe, expect, it } from "vitest";

import { writeZip } from "../adapters/zip.js";
import { addLayer, addModule } from "../domain/commands/structure.js";
import { createEmptyDraft, createFile, type ProfileDraft } from "../domain/draft.js";
import type { JsonObject } from "../domain/json.js";
import { bundleFileName, sourceText, writeOut } from "../domain/profile-out.js";
import { readmeText } from "../domain/readme.js";
import { readZip } from "../adapters/zip.js";
import { compileProfile } from "../services/compile.js";
import { loadDescriptor } from "../services/descriptor.js";
import { archiveFiles, ExportError } from "../services/export.js";
import type { AssetStore } from "../services/persistence.js";
import { loadValidators } from "../services/validate.js";

/** A SHA-256 stand-in: deterministic, hexadecimal, 64 digits. */
async function digest(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
    const hash = await crypto.subtle.digest("SHA-256", bytes);
    return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function memoryStore(entries: Record<string, string> = {}): AssetStore {
    const bag = new Map(Object.entries(entries).map(([k, v]) => [k, new Blob([v])]));
    return {
        get: async (key) => bag.get(key),
        put: async (key, blob) => void bag.set(key, blob),
        prune: async () => undefined,
    };
}

const t = (key: string, params?: Readonly<Record<string, string>>): string =>
    params ? `${key} ${JSON.stringify(params)}` : key;

async function compiled(draft: ProfileDraft) {
    const result = await compileProfile(draft, {
        descriptor: await loadDescriptor(),
        validators: await loadValidators(),
        digest,
    });
    if (result.kind !== "compiled") {
        throw new Error(`blocked: ${JSON.stringify(result.validation.errors)}`);
    }
    return result.profile;
}

const demo = (): ProfileDraft =>
    addModule("legend").apply(addLayer("sites").apply(createEmptyDraft("demo")));

/** The `Files` manifest `profile.json` is written with, `opened` the one it was opened with. */
function manifestOf(draft: ProfileDraft, opened: JsonObject = {}): JsonObject {
    const files = new Map(draft.files).set(
        "profile.json",
        createFile("profile.json", { id: draft.id, label: draft.id, Files: opened })
    );
    const profile = writeOut({ ...draft, files }, () => () => undefined).get("profile.json");
    return (profile?.["Files"] ?? {}) as JsonObject;
}

describe("the Files manifest — derived from the files present", () => {
    it("lists the core files and the modules the draft has, nothing else", () => {
        const manifest = manifestOf(demo(), { _comment: "kept", modules: { gone: "x" } });
        expect(manifest["_comment"]).toBe("kept");
        expect(manifest["layersFile"]).toBe("config/core/layers.json");
        expect(manifest["modules"]).toEqual({ legend: "config/plugins/legend.json" });
    });

    it("leaves out a core file the draft does not have", () => {
        const draft = demo();
        const files = new Map(draft.files);
        files.delete("config/core/ui.json");
        const manifest = manifestOf({ ...draft, files });
        expect(manifest).not.toHaveProperty("uiFile");
        expect(manifest["themesFile"]).toBe("config/core/themes.json");
    });

    it("keeps the declared order of the modules, new ones after", () => {
        const draft = addModule("table").apply(demo());
        const manifest = manifestOf(draft, { modules: { table: "", legend: "" } });
        expect(Object.keys(manifest["modules"] as JsonObject)).toEqual(["table", "legend"]);
    });

    it("drops a stale bundle name: the caller names the new bundle", () => {
        const files = new Map(demo().files).set(
            "profile.json",
            createFile("profile.json", { id: "demo", label: "demo", bundleFile: "old.json" })
        );
        const profile = writeOut({ ...demo(), files }, () => () => undefined).get("profile.json");
        expect(profile).not.toHaveProperty("bundleFile");
    });
});

describe("compiling — the bundle the deploy script would write", () => {
    it("is the shared assembly of the written-out sources, named by its content", async () => {
        const profile = await compiled(demo());
        const source = profile.sources.get("profile.json") as JsonObject;
        expect(source["bundleFile"]).toBe(profile.bundleFile);
        expect(profile.bundleFile).toMatch(/^profile-bundle\.[0-9a-f]{16}\.json$/);
        const { bundleFile: _name, ...unnamed } = source;
        const again = assembleBundle(unnamed, "demo", (path) => profile.sources.get(path));
        expect(JSON.parse(profile.bundleText)).toEqual(again);
        const hash = await digest(new TextEncoder().encode(profile.bundleText));
        expect(profile.bundleFile).toBe(bundleFileName(hash));
    });

    it("gives new content a new name", async () => {
        const a = await compiled(demo());
        const b = await compiled(addModule("table").apply(demo()));
        expect(a.bundleFile).not.toBe(b.bundleFile);
    });
});

describe("archiveFiles — what the zip holds", () => {
    it("lays the profile out under its folder, with its bundle and README", async () => {
        const profile = await compiled(demo());
        const files = await archiveFiles(profile, demo(), memoryStore(), t);
        const paths = [...files.keys()];
        expect(paths.every((p) => p.startsWith("demo/"))).toBe(true);
        expect(paths).toContain(`demo/${profile.bundleFile}`);
        expect(paths).toContain("demo/README.md");
        expect(paths).toContain("demo/layers/sites/sites_config.json");
        const text = new TextDecoder().decode(files.get("demo/profile.json"));
        expect(text).toBe(sourceText(profile.sources.get("profile.json") as JsonObject));
    });

    it("round-trips through a zip byte for byte", async () => {
        const profile = await compiled(demo());
        const files = await archiveFiles(profile, demo(), memoryStore(), t);
        const back = readZip(writeZip(files), {
            maxEntries: 100,
            maxEntryBytes: 1 << 20,
            maxTotalBytes: 1 << 22,
            maxRatio: 1000,
        });
        expect(new Map(back.map((e) => [e.name, e.bytes]))).toEqual(files);
    });

    it("refuses a path that is not one of a profile — nothing is exported", async () => {
        const profile = await compiled(demo());
        const sources = new Map(profile.sources).set("index.html", {});
        await expect(
            archiveFiles({ ...profile, sources }, demo(), memoryStore(), t)
        ).rejects.toThrow(ExportError);
    });

    it("refuses a data file whose bytes are gone", async () => {
        const profile = await compiled(demo());
        const asset = {
            path: "layers/sites/data/sites.geojson",
            key: "f".repeat(64),
            size: 2,
            mediaType: "application/geo+json",
        };
        const withData = { ...profile, assets: [asset] };
        await expect(archiveFiles(withData, demo(), memoryStore(), t)).rejects.toMatchObject({
            reason: "missing-bytes",
        });
        const store = memoryStore({ [asset.key]: "{}" });
        const files = await archiveFiles(withData, demo(), store, t);
        expect(new TextDecoder().decode(files.get(`demo/${asset.path}`))).toBe("{}");
    });
});

describe("readmeText", () => {
    it("names the profile, its bundle, the plugins it needs and where to put it", () => {
        const text = readmeText(
            {
                id: "demo",
                label: "Démo",
                plugins: ["legend"],
                bundleFile: "profile-bundle.ab.json",
            },
            t
        );
        expect(text).toContain("- `legend`");
        expect(text).toContain('"activeProfile": "demo"');
        expect(text).toContain("profile-bundle.ab.json");
        expect(text.endsWith("\n")).toBe(true);
    });
});
