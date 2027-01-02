/**
 * @file copy-refuses-links.guard.test.ts
 * @description Guard test — the copy that builds what is published never follows a symbolic link.
 *
 * `fs.copyFileSync` follows links: a profile folder holding one would ship the content of its
 * target, a file of the workstation, under an innocent name. The refusal is proven on the shared
 * copy, and the three scripts that publish a folder are held to it.
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
const { copyTree } = createRequire(import.meta.url)(
    path.join(ROOT, "scripts", "lib", "copy-tree.cjs")
) as { copyTree(src: string, dest: string, keepFile?: (name: string) => boolean): void };

let work: string;
let src: string;
let dest: string;
beforeEach(() => {
    work = fs.mkdtempSync(path.join(os.tmpdir(), "geoleaf-copy-"));
    src = path.join(work, "src");
    dest = path.join(work, "dest");
    fs.mkdirSync(path.join(src, "data"), { recursive: true });
    fs.writeFileSync(path.join(src, "profile.json"), "{}");
    fs.writeFileSync(path.join(src, "data", "a.geojson"), "[]");
    fs.writeFileSync(path.join(src, "data", "a.map"), "x");
    fs.writeFileSync(path.join(work, "private.txt"), "private");
});
afterEach(() => fs.rmSync(work, { recursive: true, force: true }));

describe("copyTree", () => {
    it("copies files and folders, and keeps what the filter keeps", () => {
        copyTree(src, dest, (name) => !name.endsWith(".map"));
        expect(fs.readdirSync(dest).sort()).toEqual(["data", "profile.json"]);
        expect(fs.readdirSync(path.join(dest, "data"))).toEqual(["a.geojson"]);
    });

    it.each(["file", "dir"] as const)("🔴 refuses a link to a %s, and names it", (kind) => {
        const link = path.join(src, "data", "notice.txt");
        fs.symlinkSync(kind === "file" ? path.join(work, "private.txt") : work, link);
        expect(() => copyTree(src, dest)).toThrow(link);
        expect(fs.existsSync(path.join(dest, "data", "notice.txt"))).toBe(false);
        // A filter that would skip the name does not make the folder a clean one.
        expect(() => copyTree(src, dest, (name) => name !== "notice.txt")).toThrow(link);
    });

    it("🔴 refuses a source that is itself a link", () => {
        fs.symlinkSync(src, path.join(work, "link"));
        expect(() => copyTree(path.join(work, "link"), dest)).toThrow("lien symbolique");
    });

    it("🔴 refuses a pipe, which a copy would wait on for ever", () => {
        const pipe = path.join(src, "tube");
        expect(spawnSync("mkfifo", [pipe]).status).toBe(0);
        expect(() => copyTree(src, dest)).toThrow(pipe);
    });
});

describe("the scripts that publish a folder", () => {
    it.each(["build-deploy.cjs", "build-deploy-coverage.cjs", "deploy-docs.cjs"])(
        "%s copies through it, and walks no folder to copy it by hand",
        (script) => {
            const text = fs.readFileSync(path.join(ROOT, "scripts", script), "utf8");
            expect(text).toContain('require("./lib/copy-tree.cjs")');
            expect(text).toMatch(/\bcopyTree\(/);
            expect(text).not.toMatch(/\bcpSync\(|copyFileSync\((?:s, d|srcPath, destPath)\)/);
        }
    );
});
