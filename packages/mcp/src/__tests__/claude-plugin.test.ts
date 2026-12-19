import { readFile } from "node:fs/promises";

import { describe, expect, it } from "vitest";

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
