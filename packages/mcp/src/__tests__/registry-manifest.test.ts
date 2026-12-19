import { readFile } from "node:fs/promises";

import { describe, expect, it } from "vitest";

const read = async (file: string): Promise<Record<string, unknown>> =>
    JSON.parse(await readFile(new URL(`../../${file}`, import.meta.url), "utf8")) as Record<
        string,
        unknown
    >;

// The MCP registry refuses a manifest whose name or version is not the published package's, and it
// says so only at publication: a version bump that forgets server.json is caught here instead.
describe("server.json, the manifest of the MCP registry", () => {
    it("names the package and the version of package.json", async () => {
        const manifest = await read("server.json");
        const pkg = await read("package.json");
        expect(manifest["name"]).toBe(pkg["mcpName"]);
        expect(manifest["version"]).toBe(pkg["version"]);
        expect(manifest["packages"]).toEqual([
            expect.objectContaining({ identifier: pkg["name"], version: pkg["version"] }),
        ]);
    });

    it("keeps its description within the registry's 100 characters", async () => {
        const { description } = await read("server.json");
        expect(String(description).length).toBeLessThanOrEqual(100);
    });
});
