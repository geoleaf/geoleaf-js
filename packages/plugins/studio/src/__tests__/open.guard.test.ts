// @vitest-environment node
/*!
 * @geoleaf-plugins/studio — opening a profile, tried hostile
 * © 2026 Mattieu Pottier — MIT License
 *
 * An archive or a server hands the studio paths, sizes and bytes it did not write. One guard per
 * threat: a decompression bomb, a size that lies, a path that leaves the profile, a file that
 * would be active on the application's origin, a JSON key that reaches a prototype. Each was seen
 * red by a mutation of the code it guards before it was kept.
 */
import { zipSync } from "fflate";
import { describe, expect, it } from "vitest";

import { readZip, ZipRefusedError } from "../adapters/zip.js";
import {
    MAX_DATA_WEIGHT,
    MAX_FILE_BYTES,
    MAX_PROFILE_BYTES,
    profileFileKind,
    sortEntries,
} from "@geoleaf/profile-kit";
import { openProfile, PROFILE_ZIP_LIMITS, unwrapFolder } from "../services/open.js";
import { createMemoryAssetStore } from "../services/persistence.js";

const enc = (text: string): Uint8Array => new TextEncoder().encode(text);
const json = (value: unknown): Uint8Array => enc(JSON.stringify(value));

const LIMITS: Parameters<typeof readZip>[1] = {
    maxEntries: 10,
    maxEntryBytes: 4096,
    maxTotalBytes: 8192,
    maxRatio: 200,
};

/** Rewrites the uncompressed size of the first local header and every central record. */
function lieAboutSize(zip: Uint8Array, size: number): Uint8Array {
    const out = zip.slice();
    const view = new DataView(out.buffer);
    for (let i = 0; i < out.length - 4; i++) {
        const sig = view.getUint32(i, true);
        if (sig === 0x04034b50) view.setUint32(i + 22, size, true);
        if (sig === 0x02014b50) view.setUint32(i + 24, size, true);
    }
    return out;
}

const deps = () => ({
    digest: async (bytes: Uint8Array<ArrayBuffer>) => {
        const hash = await crypto.subtle.digest("SHA-256", bytes);
        return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("");
    },
    store: createMemoryAssetStore(),
    sanitizeSvg: (text: string) => (text.includes("<script") ? null : text),
});

describe("readZip — the archive is read in a stream, against the bytes it produces", () => {
    it("reads a plain archive, folders left out", () => {
        const zip = zipSync({ "a/profile.json": json({ id: "a" }), "a/": new Uint8Array(0) });
        expect(readZip(zip, LIMITS).map((e) => e.name)).toEqual(["a/profile.json"]);
    });

    it("refuses a bomb: an entry that inflates past its limit stops the reading", () => {
        const zip = zipSync({ "x.json": new Uint8Array(1_000_000) });
        expect(() => readZip(zip, LIMITS)).toThrow(ZipRefusedError);
    });

    it("refuses an archive whose entries together produce more than allowed", () => {
        const files = Object.fromEntries(
            Array.from({ length: 3 }, (_, i) => [`f${i}.txt`, new Uint8Array(4000).fill(65 + i)])
        );
        expect(() => readZip(zipSync(files), LIMITS)).toThrow(/archive-too-large/);
    });

    it("refuses too many entries", () => {
        const files = Object.fromEntries(
            Array.from({ length: 11 }, (_, i) => [`f${i}.txt`, enc("x")])
        );
        expect(() => readZip(zipSync(files), LIMITS)).toThrow(/too-many-entries/);
    });

    it("reads the profile's own ceiling of files, and refuses one more by its true reason", () => {
        // Small files by the thousand: read whole, the streaming reader overflowed the stack near
        // 2 500 entries and the archive was refused as unreadable.
        const many = (n: number) =>
            zipSync(
                Object.fromEntries(Array.from({ length: n }, (_, i) => [`d/f${i}.txt`, enc("x")]))
            );
        const max = PROFILE_ZIP_LIMITS.maxEntries;
        expect(readZip(many(max), PROFILE_ZIP_LIMITS)).toHaveLength(max);
        expect(() => readZip(many(max + 1), PROFILE_ZIP_LIMITS)).toThrow(/too-many-entries/);
    });

    it("refuses an entry that produces more than it declares", () => {
        const zip = lieAboutSize(zipSync({ "x.txt": new Uint8Array(3000).fill(66) }), 10);
        expect(() => readZip(zip, LIMITS)).toThrow(/size-mismatch/);
    });

    it("refuses an entry that produces less than it declares", () => {
        const zip = lieAboutSize(zipSync({ "x.txt": new Uint8Array(300).fill(66) }), 3000);
        expect(() => readZip(zip, LIMITS)).toThrow(/size-mismatch/);
    });

    it("refuses what is not a zip", () => {
        expect(() => readZip(enc("not a zip"), LIMITS)).toThrow(/not-a-zip/);
    });

    it("refuses a high compression ratio past the floor", () => {
        const zip = zipSync({ "x.txt": new Uint8Array(2 * 1024 * 1024) });
        const limits = {
            ...LIMITS,
            maxEntryBytes: 4 * 1024 * 1024,
            maxTotalBytes: 4 * 1024 * 1024,
        };
        expect(() => readZip(zip, limits)).toThrow(/ratio/);
    });

    it("keeps the profile limits above the draft's own", () => {
        expect(PROFILE_ZIP_LIMITS.maxTotalBytes).toBeGreaterThan(MAX_PROFILE_BYTES);
    });
});

describe("openProfile — what parsing would cost is judged before it is paid", () => {
    const MB = 1024 * 1024;
    const root = { path: "profile.json", bytes: json({ id: "a" }) };
    const text = (path: string, size: number, unit = " ") => ({
        path,
        bytes: enc(unit.repeat(Math.floor(size / unit.length))),
    });

    it("refuses documents that together pass the ceiling, each one under it", async () => {
        const files = [1, 2, 3].map((n) => text(`layers/l${n}/l${n}_config.json`, 1.5 * MB));
        const result = await openProfile([root, ...files], "x", deps());
        expect(result).toEqual({ kind: "refused", reason: "too-large" });
    });

    it("counts the icons with the documents", async () => {
        const files = [1, 2, 3].map((n) => text(`icons/i${n}.svg`, 1.5 * MB));
        const result = await openProfile([root, ...files], "x", deps());
        expect(result).toEqual({ kind: "refused", reason: "too-large" });
    });

    it("refuses a compiled bundle past the ceiling", async () => {
        const result = await openProfile([root, text("profile-bundle.json", 5 * MB)], "x", deps());
        expect(result).toEqual({ kind: "refused", reason: "too-large" });
    });

    it("refuses a data file of empty objects, whatever its extension", async () => {
        for (const name of ["a.geojson", "a.fgb"]) {
            const dense = text(`layers/a/data/${name}`, 11.5 * MB, "{},");
            const result = await openProfile([root, dense], "x", deps());
            expect(result, name).toEqual({ kind: "refused", reason: "too-large" });
        }
    });

    it("opens a large data file of nothing but positions", async () => {
        const held = "[2.1234,48.1234],".repeat(200_000);
        const data = `{"type":"FeatureCollection","features":[],"x":[${held}0]}`;
        const file = { path: "layers/a/data/a.geojson", bytes: enc(data) };
        const result = await openProfile([root, file], "x", deps());
        expect(result.kind).toBe("opened");
    });

    it("keeps the densest honest files under the weight a data file may have", () => {
        expect(MAX_FILE_BYTES / "[2.1234,48.1234],".length).toBeLessThan(MAX_DATA_WEIGHT);
        const point =
            '{"type":"Feature","properties":{},"geometry":{"type":"Point","coordinates":[2.1234,48.1234]}},';
        expect((MAX_FILE_BYTES / point.length) * 7).toBeLessThan(MAX_DATA_WEIGHT);
    });
});

describe("profileFileKind — the closed list of what a profile carries", () => {
    it.each([
        ["profile.json", "json"],
        ["config/core/layers.json", "json"],
        ["config/plugins/theme-selector.json", "json"],
        ["layers/sites_rosario/sites_rosario_config.json", "json"],
        ["layers/sites/styles/defaut.json", "json"],
        ["layers/sites/styles/defaut.qml", "companion"],
        ["layers/relief/legend.svg", "companion"],
        ["layers/relief/legend.png", "companion"],
        ["layers/sites/data/sites.geojson", "data"],
        ["layers/sites/data/sites.fgb", "data"],
        ["layers/stats/data/table.csv", "data"],
        ["icons/sprite.svg", "data"],
        ["LICENSE-DATA.md", "companion"],
        ["notes.txt", "companion"],
        ["profile-bundle.json", "bundle"],
        ["profile-bundle.0123456789abcdef.json", "bundle"],
    ])("%s is %s", (path, kind) => {
        expect(profileFileKind(path)).toBe(kind);
    });

    it.each([
        ".htaccess",
        "index.html",
        "layers/sites/data/x.php.json",
        "layers/sites/data/run.js",
        "layers/sites/data/.hidden.geojson",
        "icons/sprite.png",
        "icons/nested/sprite.svg",
        "config/core/../x.json",
        "config/other/x.json",
        "layers/Bad_Id/data/x.geojson",
        "layers/sites/styles/page.html",
        "layers/relief/styles/legend.svg",
        "layers/relief/data/legend.png",
        "layers/relief/legend.gif",
        "geoleaf.config.json",
        "deep/a/b/c.md",
    ])("%s is not part of a profile", (path) => {
        expect(profileFileKind(path)).toBeNull();
    });
});

describe("sortEntries — what enters the draft", () => {
    it("sets aside unsafe paths, unknown files, broken JSON, duplicates and the bundle", () => {
        const sorted = sortEntries([
            { path: "profile.json", bytes: json({ id: "p" }) },
            { path: "../evil.json", bytes: json({}) },
            { path: "/etc/passwd", bytes: enc("x") },
            { path: "C:/x.json", bytes: json({}) },
            { path: "layers\\a\\x.json", bytes: json({}) },
            { path: "script.js", bytes: enc("alert(1)") },
            { path: "config/core/ui.json", bytes: enc("{ not json") },
            { path: "config/core/themes.json", bytes: json([1, 2]) },
            { path: "profile.json", bytes: json({ id: "q" }) },
            { path: "profile-bundle.json", bytes: json({ _bundleVersion: "1.0" }) },
        ]);
        expect([...sorted.json.keys()]).toEqual(["profile.json"]);
        expect(sorted.setAside.map((s) => s.reason)).toEqual([
            "unsafe-path",
            "unsafe-path",
            "unsafe-path",
            "unsafe-path",
            "not-in-profile",
            "invalid-json",
            "invalid-json",
            "duplicate",
            "bundle",
        ]);
        expect(sorted.bundle).toEqual({ _bundleVersion: "1.0" });
    });

    it("drops a key that reaches a prototype, at every level", () => {
        const text =
            '{"id":"p","__proto__":{"polluted":true},"map":{"constructor":{"x":1},"zoom":3}}';
        const sorted = sortEntries([{ path: "profile.json", bytes: enc(text) }]);
        expect(sorted.json.get("profile.json")).toEqual({ id: "p", map: { zoom: 3 } });
        expect(({} as Record<string, unknown>)["polluted"]).toBeUndefined();
    });

    it("reads a JSON written with a byte-order mark", () => {
        const sorted = sortEntries([{ path: "profile.json", bytes: enc('\uFEFF{"id":"p"}') }]);
        expect(sorted.json.get("profile.json")).toEqual({ id: "p" });
    });
});

describe("openProfile — files to a draft", () => {
    it("unwraps the one folder an archive wraps the profile in", () => {
        const { entries, folder } = unwrapFolder([
            { name: "tourism/profile.json", bytes: json({}) },
            { name: "tourism/config/core/ui.json", bytes: json({}) },
        ]);
        expect(folder).toBe("tourism");
        expect(entries.map((e) => e.path)).toEqual(["profile.json", "config/core/ui.json"]);
    });

    it("refuses files without a profile.json", async () => {
        const result = await openProfile(
            [{ path: "config/core/ui.json", bytes: json({}) }],
            "p",
            deps()
        );
        expect(result).toEqual({ kind: "refused", reason: "no-profile" });
    });

    it("keeps companions byte for byte, never as JSON, and sanitizes the sprite", async () => {
        const d = deps();
        const licence = enc("# Licence\n\nODbL — © contributeurs\n");
        const result = await openProfile(
            [
                { path: "profile.json", bytes: json({ id: "demo", label: "Démo" }) },
                { path: "LICENSE-DATA.md", bytes: licence },
                { path: "icons/sprite.svg", bytes: enc("<svg><script>x</script></svg>") },
            ],
            "fallback",
            d
        );
        if (result.kind !== "opened") throw new Error("not opened");
        expect(result.draft.id).toBe("demo");
        const asset = result.draft.assets.get("LICENSE-DATA.md");
        expect(asset?.mediaType).toBe("text/markdown");
        const stored = await d.store.get(asset?.key ?? "");
        expect(new Uint8Array(await (stored as Blob).arrayBuffer())).toEqual(licence);
        expect(result.setAside).toEqual([{ path: "icons/sprite.svg", reason: "not-sanitized" }]);
    });

    it("sets aside a sprite that is not UTF-8, whose text would be another once stored", async () => {
        const sprite = Uint8Array.from([...enc("<svg><title>"), 0xe9, ...enc("</title></svg>")]);
        const result = await openProfile(
            [
                { path: "profile.json", bytes: json({ id: "demo" }) },
                { path: "icons/sprite.svg", bytes: sprite },
            ],
            "fallback",
            deps()
        );
        expect(result).toMatchObject({
            kind: "opened",
            setAside: [{ path: "icons/sprite.svg", reason: "not-sanitized" }],
        });
    });

    it("summarizes the GeoJSON data it opens, as an import does, and nothing else", async () => {
        const collection = {
            type: "FeatureCollection",
            features: [
                {
                    type: "Feature",
                    geometry: { type: "Point", coordinates: [2, 48] },
                    properties: { nom: "a" },
                },
            ],
        };
        const result = await openProfile(
            [
                { path: "profile.json", bytes: json({ id: "demo" }) },
                { path: "layers/sites/sites_config.json", bytes: json({ id: "sites" }) },
                { path: "layers/sites/data/sites.geojson", bytes: json(collection) },
                { path: "layers/sites/data/broken.geojson", bytes: enc("{") },
                { path: "LICENSE-DATA.md", bytes: enc("# Licence") },
            ],
            "fallback",
            deps()
        );
        if (result.kind !== "opened") throw new Error("not opened");
        const summary = result.draft.assets.get("layers/sites/data/sites.geojson")?.summary;
        expect(summary?.["count"]).toBe(1);
        expect(
            result.draft.assets.get("layers/sites/data/broken.geojson")?.summary
        ).toBeUndefined();
        expect(result.draft.assets.get("LICENSE-DATA.md")?.summary).toBeUndefined();
    });

    it("takes the fallback identifier when profile.json declares none usable, as a change", async () => {
        const result = await openProfile(
            [{ path: "profile.json", bytes: json({ id: "_reference" }) }],
            "reference",
            deps()
        );
        if (result.kind !== "opened") throw new Error("not opened");
        expect(result.draft.id).toBe("reference");
        expect(result.draft.files.get("profile.json")?.overrides.get("/id")).toBe("reference");
    });

    it("recognises layers named with underscores, as the demo profiles name them", async () => {
        const result = await openProfile(
            [
                { path: "profile.json", bytes: json({ id: "t" }) },
                {
                    path: "layers/sites_rosario/sites_rosario_config.json",
                    bytes: json({ id: "sites_rosario" }),
                },
                {
                    path: "layers/sites_rosario/data/sites.geojson",
                    bytes: json({ type: "FeatureCollection", features: [] }),
                },
            ],
            "t",
            deps()
        );
        if (result.kind !== "opened") throw new Error("not opened");
        expect(result.setAside).toEqual([]);
        expect(result.draft.assets.has("layers/sites_rosario/data/sites.geojson")).toBe(true);
    });
});
