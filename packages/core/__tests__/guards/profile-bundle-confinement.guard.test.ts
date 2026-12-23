/**
 * The bundle compiler reads the files a profile names, and writes what it read into a file that
 * is served. A profile is a document: a path that climbs out of its directory — or a link that
 * leads out of it — would publish a file of the build machine. The compiler refuses, by name,
 * and writes nothing.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const require_ = createRequire(import.meta.url);
const { bundleProfile } = require_("../../../../scripts/lib/bundle-profiles.cjs") as {
    bundleProfile: (dir: string, id: string, lib: unknown) => { bundleSize: number };
};
const bundleLib: unknown = await import("../../../libs/profile-bundle/src/index.ts");

let root: string;
let profileDir: string;

function write(file: string, value: unknown): void {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(value), "utf-8");
}

beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), "gl-bundle-confine-"));
    profileDir = path.join(root, "profiles", "demo");
    write(path.join(root, "secret.json"), { SECRET: "of the build machine" });
    write(path.join(profileDir, "config", "ui.json"), { ui: { theme: "own" } });
});

afterEach(() => {
    fs.rmSync(root, { recursive: true, force: true });
});

function bundleText(): string {
    const file = path.join(profileDir, "profile-bundle.json");
    return fs.existsSync(file) ? fs.readFileSync(file, "utf-8") : "";
}

describe("bundle compiler — a profile reads its own directory only", () => {
    it("bundles a profile whose files are its own", () => {
        write(path.join(profileDir, "profile.json"), {
            id: "demo",
            Files: { uiFile: "config/ui.json" },
        });
        bundleProfile(profileDir, "demo", bundleLib);
        expect(bundleText()).toContain('"own"');
    });

    it("refuses a section path that climbs out, and writes no bundle", () => {
        write(path.join(profileDir, "profile.json"), {
            id: "demo",
            Files: { uiFile: "../../secret.json" },
        });
        expect(() => bundleProfile(profileDir, "demo", bundleLib)).toThrow(
            /outside the profile's directory/
        );
        expect(bundleText()).toBe("");
    });

    it("refuses an absolute path", () => {
        write(path.join(profileDir, "profile.json"), {
            id: "demo",
            Files: { uiFile: path.join(root, "secret.json") },
        });
        expect(() => bundleProfile(profileDir, "demo", bundleLib)).toThrow(
            /outside the profile's directory/
        );
        expect(bundleText()).not.toContain("SECRET");
    });

    it("refuses a link that leads out of the profile", () => {
        fs.symlinkSync(
            path.join(root, "secret.json"),
            path.join(profileDir, "config", "link.json")
        );
        write(path.join(profileDir, "profile.json"), {
            id: "demo",
            Files: { uiFile: "config/link.json" },
        });
        expect(() => bundleProfile(profileDir, "demo", bundleLib)).toThrow(
            /outside the profile's directory/
        );
        expect(bundleText()).not.toContain("SECRET");
    });
});
