/**
 * @tests scripts/lib/lazy-plugin-assets — the plugins loaded on demand, derived from the deploy
 *
 * Driven against a fixture deploy directory: the entries come from `init.js` (query string
 * kept), their chunks from the files themselves, static and dynamic imports alike — the drawing
 * engine of a plugin is an `import()`, and it is what a user needs offline.
 */
import { describe, it, expect, afterEach } from "vitest";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { deriveLazyPluginAssets, extractLazyPluginEntries, onlineOnlyMatcher } =
    require("../../../../scripts/lib/lazy-plugin-assets.cjs") as {
        deriveLazyPluginAssets(args: {
            outDir: string;
            bootAssets: string[];
            isOnlineOnly?: (url: string) => boolean;
        }): string[];
        onlineOnlyMatcher(
            plugins: { id: string; onlineOnlyChunks: string[] }[]
        ): (url: string) => boolean;
        extractLazyPluginEntries(code: string): string[];
    };
const { extractPluginChunks } = require("../../../../scripts/lib/boot-assets.cjs") as {
    extractPluginChunks(outDir: string, htmlRefs: string[]): string[];
};

let dir = "";

/** A deploy directory with the given files. */
function deploy(files: Record<string, string>): string {
    dir = mkdtempSync(join(tmpdir(), "lazy-assets-"));
    mkdirSync(join(dir, "dist", "chunks"), { recursive: true });
    for (const [name, body] of Object.entries(files)) writeFileSync(join(dir, name), body);
    return dir;
}

afterEach(() => {
    if (dir) rmSync(dir, { recursive: true, force: true });
    dir = "";
});

/** A plugin the page loads at boot, whose panel is fetched at the first click. */
const BOOT_PLUGIN = {
    "init.js": "",
    "dist/geoleaf-p.plugin.js": `import"./geoleaf-p.entry-X.js";`,
    "dist/geoleaf-p.entry-X.js": `import{a}from"./geoleaf-p.shared-Z.js";const m=()=>import("./geoleaf-p.panel-Y.js");`,
    "dist/geoleaf-p.shared-Z.js": `export const a=1;`,
    "dist/geoleaf-p.panel-Y.js": `import{a}from"./geoleaf-p.shared-Z.js";import("./geoleaf-p.extra-W.js");`,
    "dist/geoleaf-p.extra-W.js": "",
};

describe("a plugin loaded at boot that fetches its panel later", () => {
    it("has what it imports statically at boot, and only that", () => {
        const out = deploy(BOOT_PLUGIN);
        expect(extractPluginChunks(out, ["dist/geoleaf-p.plugin.js?v=1", "init.js"])).toEqual([
            "dist/geoleaf-p.entry-X.js",
            "dist/geoleaf-p.shared-Z.js",
        ]);
    });

    it("has the rest in the list kept for offline use", () => {
        const out = deploy(BOOT_PLUGIN);
        const bootAssets = [
            "index.html",
            "dist/geoleaf-p.plugin.js?v=1",
            "dist/geoleaf-p.entry-X.js",
            "dist/geoleaf-p.shared-Z.js",
        ];
        expect(deriveLazyPluginAssets({ outDir: out, bootAssets })).toEqual([
            "dist/geoleaf-p.panel-Y.js",
            "dist/geoleaf-p.extra-W.js",
        ]);
    });
});

describe("a part that is of no use without a network", () => {
    const files = {
        "init.js": `gl.plugins.registerLazy("live", () => import("./dist/geoleaf-live.plugin.js"));`,
        "dist/geoleaf-live.plugin.js": `import("./geoleaf-live.wire-A.js");import("./geoleaf-live.wired.part-B.js");`,
        "dist/geoleaf-live.wire-A.js": `import"./geoleaf-live.lib-C.js";`,
        "dist/geoleaf-live.wired.part-B.js": "",
        "dist/geoleaf-live.lib-C.js": "",
    };

    it("is left out with what it alone imports, and no other of a close name", () => {
        const isOnlineOnly = onlineOnlyMatcher([{ id: "live", onlineOnlyChunks: ["wire"] }]);
        const out = deploy(files);
        expect(deriveLazyPluginAssets({ outDir: out, bootAssets: [], isOnlineOnly })).toEqual([
            "dist/geoleaf-live.plugin.js",
            "dist/geoleaf-live.wired.part-B.js",
        ]);
        expect(deriveLazyPluginAssets({ outDir: out, bootAssets: [] })).toHaveLength(4);
    });

    it("is declared by the plugin of the real-time protocols", () => {
        const { discoverPlugins } = require("../../../../scripts/lib/discover-plugins.cjs") as {
            discoverPlugins(): { id: string; onlineOnlyChunks: string[] }[];
        };
        const isOnlineOnly = onlineOnlyMatcher(discoverPlugins());
        expect(isOnlineOnly("dist/geoleaf-websocket.mqtt.transport-x.js")).toBe(true);
        expect(isOnlineOnly("dist/geoleaf-websocket.socket-io.transport-x.js")).toBe(true);
        expect(isOnlineOnly("dist/geoleaf-websocket.plugin.js?v=1")).toBe(false);
    });
});

describe("deriveLazyPluginAssets", () => {
    it("follows each entry's static AND dynamic imports, query string kept on the entry", () => {
        const out = deploy({
            "init.js": `gl.plugins.registerLazy("editor", () => import("./dist/geoleaf-editor.plugin.js?v=abc"));`,
            "dist/geoleaf-editor.plugin.js": `import{a}from"./geoleaf-editor.entry-X.js";`,
            "dist/geoleaf-editor.entry-X.js": `const m=()=>import("./geoleaf-editor.draw-Y.js");`,
            "dist/geoleaf-editor.draw-Y.js": `export const d=1;`,
        });
        expect(deriveLazyPluginAssets({ outDir: out, bootAssets: [] })).toEqual([
            "dist/geoleaf-editor.plugin.js?v=abc",
            "dist/geoleaf-editor.entry-X.js",
            "dist/geoleaf-editor.draw-Y.js",
        ]);
    });

    // The core defers modules too (class breaks, proportional symbols, the join engine): started
    // offline, a theme never opened online drew flat, « Failed to fetch dynamically imported
    // module », with the profile downloaded and « ready to leave » on screen.
    it("follows the dynamic imports of the core's own boot modules", () => {
        const out = deploy({
            "init.js": "",
            "dist/geoleaf.esm.js": `export*from"./chunks/geoleaf-entry-A.js";`,
            "dist/chunks/geoleaf-entry-A.js": `const c=()=>import("./geoleaf-classes-B.js");`,
            "dist/chunks/geoleaf-classes-B.js": `import"./geoleaf-common-C.js";`,
            "dist/chunks/geoleaf-common-C.js": "",
        });
        expect(
            deriveLazyPluginAssets({
                outDir: out,
                bootAssets: ["dist/geoleaf.esm.js?v=1", "dist/chunks/geoleaf-entry-A.js"],
            })
        ).toEqual(["dist/chunks/geoleaf-classes-B.js", "dist/chunks/geoleaf-common-C.js"]);
    });

    it("follows the application's own language files, which init.js declares", () => {
        const lang = "dist/chunks/geoleaf-app-lang-de-1a2b3c4d.js";
        const out = deploy({
            "init.js": `gl.I18n.registerLang("app", { de: () => import("./${lang}") });`,
            [lang]: "export default {};",
        });
        expect(deriveLazyPluginAssets({ outDir: out, bootAssets: [] })).toEqual([lang]);
    });

    it("leaves out what the boot pre-cache already holds", () => {
        const out = deploy({
            "init.js": `import("./dist/geoleaf-a.plugin.js?v=1"); import("./dist/geoleaf-b.plugin.js?v=2");`,
            "dist/geoleaf-a.plugin.js": "",
            "dist/geoleaf-b.plugin.js": "",
        });
        expect(
            deriveLazyPluginAssets({ outDir: out, bootAssets: ["dist/geoleaf-a.plugin.js?v=1"] })
        ).toEqual(["dist/geoleaf-b.plugin.js?v=2"]);
    });

    it("refuses a derived URL with no file — one 404 would make the worker misreport", () => {
        const out = deploy({
            "init.js": `import("./dist/geoleaf-a.plugin.js?v=1");`,
            "dist/geoleaf-a.plugin.js": `import"./geoleaf-a.gone.js";`,
        });
        expect(() => deriveLazyPluginAssets({ outDir: out, bootAssets: [] })).toThrow(
            /geoleaf-a\.gone\.js/
        );
    });

    it("does not read an import that only a comment of init.js names", () => {
        expect(
            extractLazyPluginEntries(
                `// import("./dist/geoleaf-x.plugin.js")\n/* import("./dist/geoleaf-y.plugin.js") */`
            )
        ).toEqual([]);
    });
});
