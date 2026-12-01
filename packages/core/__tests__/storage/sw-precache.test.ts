/**
 * `@geoleaf/core/sw-precache` — what an application built outside this repository fills its
 * service worker with.
 *
 * 🛑 The worker it is tried on is the REAL one, read from the sources: a tool tested against a
 * fixture of its own would go on passing after a marker of the worker moved.
 */

import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import {
    SwPrecacheError,
    fingerprint,
    patchServiceWorker,
    precache,
} from "../../tools/sw-precache.mjs";

const WORKER = readFileSync(
    join(__dirname, "../../src/kernel/storage/sw-core.js"),
    "utf8"
).replaceAll("__GEOLEAF_VERSION__", "9.9.9");
const CLI = join(__dirname, "../../tools/sw-precache-cli.mjs");

let dir: string;

const put = (path: string, content = path): void => {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), content);
};
const worker = (): string => readFileSync(join(dir, "sw-core.js"), "utf8");

/** The list a filled worker carries, read as the worker reads it. */
const listOf = (source: string, name: "STATIC_ASSETS" | "LAZY_PLUGIN_ASSETS"): string[] => {
    const line = source.split("\n").find((l) => l.startsWith(`const ${name} = `));
    return JSON.parse((line ?? "").slice(`const ${name} = `.length, -1)) as string[];
};
const codeOf = (run: () => unknown): string | undefined => {
    try {
        run();
    } catch (error) {
        return error instanceof SwPrecacheError ? error.code : String(error);
    }
    return undefined;
};

beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "geoleaf-sw-precache-"));
    put("index.html");
    put("assets/app.js");
    put("assets/app.css");
    put("sw-core.js", WORKER);
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe("la liste dérivée", () => {
    it("🛑 tout ce que la page peut demander, trié, sans le worker", () => {
        const result = precache({ dir });
        expect(result.assets).toEqual(["assets/app.css", "assets/app.js", "index.html"]);
        expect(listOf(worker(), "STATIC_ASSETS")).toEqual(result.assets);
        expect(listOf(worker(), "LAZY_PLUGIN_ASSETS")).toEqual([]);
        expect(result.worker).toBe(join(dir, "sw-core.js"));
    });

    it("🛑 ni les cartes de source, ni les copies compressées, ni les fichiers cachés", () => {
        for (const path of ["assets/app.js.map", "assets/app.js.gz", "assets/app.js.br"]) put(path);
        put(".htaccess");
        put(".well-known/x.json");
        expect(precache({ dir }).assets).toEqual(["assets/app.css", "assets/app.js", "index.html"]);
    });

    it("🛑 `exclude` : un fichier, un dossier entier, un motif — et rien de plus", () => {
        put("profiles/a/profile.json");
        put("profiles-index.json");
        put("big.pmtiles");
        put("note.txt");
        const { assets } = precache({ dir, exclude: ["profiles", "note.txt", /\.pmtiles$/] });
        expect(assets).toEqual([
            "assets/app.css",
            "assets/app.js",
            "index.html",
            "profiles-index.json",
        ]);
    });

    it("🛑 ce qui se charge à la demande sort de la liste, et va dans l'autre", () => {
        put("plugins/editor.js");
        const result = precache({ dir, lazyAssets: ["plugins/editor.js"] });
        expect(result.assets).not.toContain("plugins/editor.js");
        expect(listOf(worker(), "LAZY_PLUGIN_ASSETS")).toEqual(["plugins/editor.js"]);
    });

    it("🛑 un nom que l'URL lirait autrement y est échappé, et retrouvé sur le disque", () => {
        put("a#b 100%.js");
        const { assets } = precache({ dir });
        expect(assets).toContain("a%23b 100%25.js");
    });

    it("un chemin relatif, depuis le dossier lui-même", () => {
        const cwd = process.cwd();
        process.chdir(dir);
        try {
            expect(precache({ dir: "." }).assets).toEqual([
                "assets/app.css",
                "assets/app.js",
                "index.html",
            ]);
        } finally {
            process.chdir(cwd);
        }
    });
});

describe("la liste donnée", () => {
    it("🛑 est écrite telle quelle, jeton de contenu compris", () => {
        const assets = ["index.html", "assets/app.js?v=12"];
        precache({ dir, assets });
        expect(listOf(worker(), "STATIC_ASSETS")).toEqual(assets);
    });

    it("🛑 un nom qui porte `$&` n'est pas interprété", () => {
        put("$&.js");
        precache({ dir, assets: ["index.html", "$&.js"], lazyAssets: ["$&.js"] });
        expect(listOf(worker(), "STATIC_ASSETS")).toEqual(["index.html", "$&.js"]);
        expect(listOf(worker(), "LAZY_PLUGIN_ASSETS")).toEqual(["$&.js"]);
    });

    it.each([
        ["absent", "assets/none.js"],
        ["un dossier", "assets"],
        ["hors du dossier, même revenu dedans", "../DIR/index.html"],
        ["une racine de site", "/index.html"],
        ["un autre hôte", "https://example.com/a.js"],
        ["vide", ""],
    ])("🛑 FILE_MISSING : %s", (_label, pattern) => {
        // A file that EXISTS at that path: what refuses it is the rule, not the disk.
        put("https:/example.com/a.js");
        const url = pattern.replace("DIR", basename(dir));
        expect(codeOf(() => precache({ dir, assets: ["index.html", url] }))).toBe("FILE_MISSING");
        expect(codeOf(() => precache({ dir, lazyAssets: [url] }))).toBe("FILE_MISSING");
        expect(worker()).toBe(WORKER);
    });

    it.each([["index.html"], ["./index.html"], ["index.html?v=1"]])(
        "la coquille est reconnue sous « %s »",
        (url) => {
            expect(codeOf(() => precache({ dir, assets: [url] }))).toBeUndefined();
        }
    );

    it("🛑 SHELL_NOT_LISTED : sans index.html, aucune navigation hors ligne", () => {
        put("sub/index.html");
        const assets = ["assets/app.js", "sub/index.html"];
        expect(codeOf(() => precache({ dir, assets }))).toBe("SHELL_NOT_LISTED");
        expect(worker()).toBe(WORKER);
    });
});

describe("le worker", () => {
    it("🛑 ALREADY_FILLED : une seconde passe sur le même fichier", () => {
        precache({ dir });
        const filled = worker();
        expect(codeOf(() => precache({ dir }))).toBe("ALREADY_FILLED");
        expect(worker()).toBe(filled);
    });

    it.each([
        ["la liste à l'installation", "__GEOLEAF_STATIC_ASSETS__"],
        ["la liste à la demande", "__GEOLEAF_LAZY_PLUGIN_ASSETS__"],
        ["la version", 'const CACHE_VERSION = "geoleaf-v'],
    ])("🛑 MARKER_MISSING : %s", (_label, marker) => {
        put("sw-core.js", WORKER.replaceAll(marker, "moved"));
        expect(codeOf(() => precache({ dir }))).toBe("MARKER_MISSING");
        expect(worker()).toBe(WORKER.replaceAll(marker, "moved"));
    });

    it.each([["absent.js"], ["assets/app.js"], ["assets"]])(
        "🛑 WORKER_MISSING : « %s » n'est pas à la racine du dossier",
        (name) => {
            expect(codeOf(() => precache({ dir, worker: name }))).toBe("WORKER_MISSING");
        }
    );

    it("un autre nom de worker, qui sort de la liste à la place de sw-core.js", () => {
        put("sw.js", WORKER);
        expect(precache({ dir, worker: "sw.js" }).assets).toContain("sw-core.js");
    });

    it("🛑 rien d'autre ne change que les deux listes et la version", () => {
        const { assets, fingerprint: tag } = precache({ dir });
        const before = WORKER.split("\n");
        const changed = worker()
            .split("\n")
            .filter((line, i) => line !== before[i]);
        expect(changed).toEqual([
            `const CACHE_VERSION = "geoleaf-v9.9.9-${tag}";`,
            `const STATIC_ASSETS = [${assets.map((a) => JSON.stringify(a)).join(", ")}];`,
            "const LAZY_PLUGIN_ASSETS = [];",
        ]);
    });
});

describe("l'empreinte", () => {
    it("🛑 le même arbre donne la même, un contenu changé une autre", () => {
        const list = ["index.html", "assets/app.js"];
        const first = fingerprint(dir, list);
        expect(first).toMatch(/^[0-9a-f]{12}$/);
        expect(fingerprint(dir, list)).toBe(first);
        put("assets/app.js", "changed");
        expect(fingerprint(dir, list)).not.toBe(first);
    });

    it("🛑 un fichier de plus dans la liste en donne une autre", () => {
        expect(fingerprint(dir, ["index.html"])).not.toBe(
            fingerprint(dir, ["index.html", "assets/app.js"])
        );
    });

    it("🛑 un fichier renommé, au même contenu, en donne une autre", () => {
        put("a.js", "same");
        put("b.js", "same");
        expect(fingerprint(dir, ["a.js"])).not.toBe(fingerprint(dir, ["b.js"]));
    });

    it("🛑 refuse un fichier absent", () => {
        expect(codeOf(() => fingerprint(dir, ["none"]))).toBe("FILE_MISSING");
    });
});

describe("patchServiceWorker est pur", () => {
    it("rend la source remplie, sans rien lire", () => {
        const out = patchServiceWorker(WORKER, { assets: ["index.html"], fingerprint: "abc" });
        expect(listOf(out, "STATIC_ASSETS")).toEqual(["index.html"]);
        expect(out).toContain('"geoleaf-v9.9.9-abc"');
    });
});

describe("la commande", () => {
    const run = (...args: string[]) =>
        spawnSync(process.execPath, [CLI, ...args], { encoding: "utf8" });

    it("🛑 remplit le worker et dit ce qu'elle a écrit", () => {
        put("big.pmtiles");
        put("plugins/editor.js");
        const out = run(dir, "--exclude", "big.pmtiles", "--lazy", "plugins/editor.js");
        expect(out.stderr).toBe("");
        expect(out.status).toBe(0);
        expect(out.stdout).toMatch(
            /3 file\(s\) kept at install, 1 on demand, cache version \+[0-9a-f]{12}/
        );
        expect(listOf(worker(), "STATIC_ASSETS")).toHaveLength(3);
    });

    it("🛑 un refus sort en 1 et se nomme", () => {
        const out = run(dir, "--asset", "assets/app.js");
        expect(out.status).toBe(1);
        expect(out.stderr).toContain("SHELL_NOT_LISTED");
        expect(worker()).toBe(WORKER);
    });

    it("le nom du worker se donne", () => {
        put("sw.js", WORKER);
        expect(run(dir, "--worker", "sw.js").status).toBe(0);
        expect(worker()).toBe(WORKER);
    });

    it.each([[[]], [["a", "b"]], [["--nope"]]])("une commande fausse sort en 2 : %j", (args) => {
        expect(run(...args).status).toBe(2);
    });

    it("--help l'explique et sort en 0", () => {
        const out = run("--help");
        expect(out.status).toBe(0);
        expect(out.stdout).toContain("Usage: geoleaf-sw-precache");
    });
});
