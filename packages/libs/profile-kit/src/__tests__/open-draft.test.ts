// @vitest-environment node
/*!
 * @geoleaf/profile-kit — opening a profile from its files
 * © 2026 Mattieu Pottier — MIT License
 *
 * The files of an archive or a server are untrusted: each one is sorted by the profile structure,
 * and what the draft cannot hold is set aside with its reason, never silently dropped.
 */
import { describe, expect, it } from "vitest";

import {
    type DataAsset,
    draftFromFiles,
    mediaTypeOf,
    openedProfileId,
    profileFileKind,
    readCollection,
    sortEntries,
} from "../index.js";

const encode = (value: unknown): Uint8Array =>
    new TextEncoder().encode(typeof value === "string" ? value : JSON.stringify(value));

describe("sortEntries — every file sorted or set aside with its reason", () => {
    it("sorts JSON documents, byte files, and sets the rest aside", () => {
        const sorted = sortEntries([
            { path: "profile.json", bytes: encode({ id: "demo" }) },
            { path: "config/core/ui.json", bytes: encode("﻿" + JSON.stringify({ theme: "x" })) },
            { path: "layers/sites/data/sites.geojson", bytes: encode("{}") },
            { path: "NOTES.md", bytes: encode("notes") },
            { path: "../escape.json", bytes: encode({}) },
            { path: "config/core/ui.json", bytes: encode({}) },
            { path: "index.html", bytes: encode("<p>") },
            { path: "README.md", bytes: encode("# old") },
            { path: "config/core/themes.json", bytes: encode("[1]") },
            { path: "config/core/layers.json", bytes: encode("{broken") },
            { path: "profile-bundle.0123abcd.json", bytes: encode({ v: 1 }) },
            { path: "profile-bundle.json", bytes: encode({ v: 2 }) },
        ]);
        expect([...sorted.json.keys()]).toEqual(["profile.json", "config/core/ui.json"]);
        expect(sorted.json.get("config/core/ui.json")).toEqual({ theme: "x" });
        expect(sorted.bytes.map((b) => [b.path, b.kind])).toEqual([
            ["layers/sites/data/sites.geojson", "data"],
            ["NOTES.md", "companion"],
        ]);
        expect(sorted.setAside).toEqual([
            { path: "../escape.json", reason: "unsafe-path" },
            { path: "config/core/ui.json", reason: "duplicate" },
            { path: "index.html", reason: "not-in-profile" },
            { path: "README.md", reason: "generated" },
            { path: "config/core/themes.json", reason: "invalid-json" },
            { path: "config/core/layers.json", reason: "invalid-json" },
            { path: "profile-bundle.0123abcd.json", reason: "bundle" },
            { path: "profile-bundle.json", reason: "bundle" },
        ]);
        // The first bundle read is kept, for comparison only.
        expect(sorted.bundle).toEqual({ v: 1 });
    });

    it("carries no bundle when the profile has none", () => {
        expect(sortEntries([{ path: "profile.json", bytes: encode({}) }])).not.toHaveProperty(
            "bundle"
        );
    });

    it("sanitises a document as it enters", () => {
        const sorted = sortEntries([
            { path: "profile.json", bytes: encode('{"id":"x","__proto__":{"polluted":true}}') },
        ]);
        expect(Object.keys(sorted.json.get("profile.json") ?? {})).toEqual(["id"]);
        expect(({} as Record<string, unknown>)["polluted"]).toBeUndefined();
    });
});

describe("profileFileKind — the structure as a closed list", () => {
    it.each([
        ["profile.json", "json"],
        ["config/plugins/legend.json", "json"],
        ["config/core/../x.json", null],
        ["config/other/x.json", null],
        ["config/core/x.yaml", null],
        ["layers/sites/sites_config.json", "json"],
        ["layers/sites/notes.txt", "companion"],
        ["layers/relief/legend.png", "companion"],
        ["layers/sites/sites.exe", null],
        ["layers/sites/styles/night.json", "json"],
        ["layers/sites/styles/night.qml", "companion"],
        ["layers/sites/styles/night.png", null],
        ["layers/sites/data/sites.fgb", "data"],
        ["layers/sites/data/sites.png", null],
        ["layers/sites/other/x.json", null],
        ["layers/../x/x.json", null],
        ["icons/sprite.svg", "data"],
        ["icons/sprite.png", null],
        ["icons/a/sprite.svg", null],
        ["LICENSE", null],
        ["other/x.json", null],
    ])("%s → %s", (path, kind) => {
        expect(profileFileKind(path)).toBe(kind);
    });
});

describe("readCollection", () => {
    it("reads a feature collection, nothing else", () => {
        const collection = { type: "FeatureCollection", features: [] };
        expect(readCollection(encode(collection))).toEqual(collection);
        expect(readCollection(encode({ type: "Feature" }))).toBeNull();
        expect(readCollection(encode({ type: "FeatureCollection" }))).toBeNull();
        expect(readCollection(new Uint8Array([0xff, 0xfe]))).toBeNull();
    });
});

describe("openedProfileId", () => {
    it("takes the declared identifier when it is one, the fallback otherwise", () => {
        expect(openedProfileId({ id: "demo" }, "fallback")).toBe("demo");
        expect(openedProfileId({ id: "../x" }, "fallback")).toBe("fallback");
        expect(openedProfileId({ id: 3 }, "fallback")).toBe("fallback");
        expect(openedProfileId(undefined, "fallback")).toBe("fallback");
    });
});

describe("draftFromFiles", () => {
    const asset: DataAsset = {
        path: "layers/sites/data/sites.geojson",
        key: "a".repeat(64),
        size: 2,
        mediaType: "application/geo+json",
    };

    it("puts profile.json first, then the documents, and the assets aside", () => {
        const json = new Map([
            ["config/core/ui.json", { theme: "x" }],
            ["profile.json", { id: "demo", label: "Demo" }],
        ]);
        const draft = draftFromFiles("demo", json, [asset]);
        expect(draft.id).toBe("demo");
        expect([...draft.files.keys()]).toEqual(["profile.json", "config/core/ui.json"]);
        expect(draft.files.get("profile.json")?.overrides.size).toBe(0);
        expect([...draft.assets.values()]).toEqual([asset]);
    });

    it("records the identifier taken as a change when the declared one was refused", () => {
        const draft = draftFromFiles("fallback", new Map([["profile.json", { id: "../x" }]]), []);
        expect(draft.files.get("profile.json")?.overrides.get("/id")).toBe("fallback");
    });

    it("writes a profile.json when the files had none", () => {
        const draft = draftFromFiles("demo", new Map(), []);
        expect(draft.files.get("profile.json")?.base).toEqual({ id: "demo", label: "demo" });
    });

    it("never lets an asset shadow a document", () => {
        const json = new Map([["profile.json", { id: "demo" }]]);
        const draft = draftFromFiles("demo", json, [{ ...asset, path: "profile.json" }]);
        expect(draft.assets.size).toBe(0);
    });

    it("refuses an identifier that is not one", () => {
        expect(() => draftFromFiles("../x", new Map(), [])).toThrow(/Invalid profile id/);
    });
});

describe("mediaTypeOf", () => {
    it.each([
        ["layers/a/data/a.geojson", "application/geo+json"],
        ["layers/a/data/a.fgb", "application/flatgeobuf"],
        ["layers/a/data/a.csv", "text/csv"],
        ["icons/sprite.svg", "image/svg+xml"],
        ["NOTES.md", "text/markdown"],
        ["layers/a/legend.png", "application/octet-stream"],
    ])("%s → %s", (path, type) => {
        expect(mediaTypeOf(path)).toBe(type);
    });
});
