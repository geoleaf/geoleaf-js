import {
    chmodSync,
    mkdirSync,
    mkdtempSync,
    rmSync,
    statSync,
    symlinkSync,
    writeFileSync,
} from "node:fs";
import { readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, describe, expect, it } from "vitest";

type Json = Record<string, unknown>;

const readText = (file: string): Promise<string> =>
    readFile(new URL(`../../../../integrations/claude-plugin/${file}`, import.meta.url), "utf8");
const read = async (file: string): Promise<Json> => JSON.parse(await readText(file)) as Json;

// The plugin for Claude installs this package from its own lockfile. Four files name the version,
// and Claude installs nothing when the manifest and the lockfile disagree: the plugin would be
// installed, and its server missing. Whether the version is the latest published one is asked of
// the registry, by the parity gate.
describe("the plugin for Claude, and the server it installs", () => {
    it("pins one exact version, the same in the manifest, the lockfile and the README", async () => {
        const pinned = ((await read("package.json"))["dependencies"] as Json)["@geoleaf/mcp"];
        const packages = (await read("package-lock.json"))["packages"] as Record<string, Json>;
        expect(pinned).toMatch(/^\d+\.\d+\.\d+$/);
        expect(packages[""]?.["dependencies"]).toEqual({ "@geoleaf/mcp": pinned });
        expect(packages["node_modules/@geoleaf/mcp"]?.["version"]).toBe(pinned);
        expect(await readText("README.md")).toContain(`version ${String(pinned)},`);
    });

    it("locks registry packages only, each with its digest", async () => {
        const packages = (await read("package-lock.json"))["packages"] as Record<string, Json>;
        const entries = Object.entries(packages).filter(([path]) => path !== "");
        expect(entries.length).toBeGreaterThan(20);
        const refused = entries.filter(
            ([, entry]) =>
                !String(entry["resolved"]).startsWith("https://registry.npmjs.org/") ||
                !String(entry["integrity"]).startsWith("sha512-") ||
                entry["hasInstallScript"] === true
        );
        expect(refused.map(([path]) => path)).toEqual([]);
    });

    it("announces the version of its package.json, under the name of the catalogue", async () => {
        const manifest = await read(".claude-plugin/plugin.json");
        const catalogue = await read("../../.claude-plugin/marketplace.json");
        expect(manifest["version"]).toBe((await read("package.json"))["version"]);
        expect(catalogue["plugins"]).toEqual([
            expect.objectContaining({
                name: manifest["name"],
                source: "./integrations/claude-plugin",
            }),
        ]);
    });
});

/** The part of `maps-folder.mjs` these tests call; the file ships as it is, without types. */
interface MapsFolder {
    MAPS_FOLDER_NAME: string;
    prepareMapsFolder(home: string): string;
}

// The plugin hands the server ONE folder of the user's home. A link in its place would send every
// write wherever it points, and a folder created with the default mode is readable by the other
// users of the machine: both are decided before the server starts.
describe("the folder the plugin gives the server", () => {
    const homes: string[] = [];
    const home = (): string => {
        const dir = mkdtempSync(join(tmpdir(), "geoleaf-plugin-home-"));
        homes.push(dir);
        return dir;
    };
    const load = async (): Promise<MapsFolder> =>
        (await import(
            new URL("../../../../integrations/claude-plugin/maps-folder.mjs", import.meta.url).href
        )) as MapsFolder;
    const mode = (path: string): number => statSync(path).mode & 0o777;
    // Windows has no permission bits to read back: the mode is ignored there, by Node itself.
    const posix = process.platform !== "win32";

    afterEach(() => {
        for (const dir of homes.splice(0)) rmSync(dir, { recursive: true, force: true });
    });

    it("creates it for its owner alone", async () => {
        const { MAPS_FOLDER_NAME, prepareMapsFolder } = await load();
        const dir = home();
        const root = prepareMapsFolder(dir);
        expect(root).toBe(join(dir, MAPS_FOLDER_NAME));
        expect(statSync(root).isDirectory()).toBe(true);
        if (posix) expect(mode(root)).toBe(0o700);
    });

    it("leaves a folder that exists as its owner set it", async () => {
        const { MAPS_FOLDER_NAME, prepareMapsFolder } = await load();
        const dir = home();
        const existing = join(dir, MAPS_FOLDER_NAME);
        mkdirSync(existing);
        chmodSync(existing, 0o755);
        expect(prepareMapsFolder(dir)).toBe(existing);
        if (posix) expect(mode(existing)).toBe(0o755);
    });

    it.skipIf(!posix)("refuses a link in its place, to a folder as to nothing", async () => {
        const { MAPS_FOLDER_NAME, prepareMapsFolder } = await load();
        const dir = home();
        const elsewhere = join(dir, "elsewhere");
        mkdirSync(elsewhere);
        symlinkSync(elsewhere, join(dir, MAPS_FOLDER_NAME));
        expect(() => prepareMapsFolder(dir)).toThrow(/does not write through a link/);

        const other = home();
        symlinkSync(join(other, "missing"), join(other, MAPS_FOLDER_NAME));
        expect(() => prepareMapsFolder(other)).toThrow(/does not write through a link/);
        expect(() => statSync(join(other, "missing"))).toThrow();
    });

    it("refuses a file in its place", async () => {
        const { MAPS_FOLDER_NAME, prepareMapsFolder } = await load();
        const dir = home();
        writeFileSync(join(dir, MAPS_FOLDER_NAME), "");
        expect(() => prepareMapsFolder(dir)).toThrow(/needs a folder/);
    });
});
