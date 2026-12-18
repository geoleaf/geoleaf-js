/**
 * What the preview serves, resolved from the server's own dependencies: the core, the engine and
 * every plugin the page registers — a broken install is named, never served half.
 */

import { existsSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import {
    SERVED_PLUGINS,
    mediaTypeFor,
    resolveServedPackages,
    servedFile,
} from "../preview/assets.js";

describe("the packages the preview serves", () => {
    it("resolves the core, the engine and each plugin from the installed dependencies", () => {
        const served = resolveServedPackages("/page");
        expect(served.coreVersion).toMatch(/^\d+\.\d+\.\d+/);
        expect(existsSync(join(served.core, "geoleaf.esm.js"))).toBe(true);
        expect(existsSync(join(served.engine, "maplibre-gl.mjs"))).toBe(true);
        expect([...served.plugins.keys()]).toEqual([...SERVED_PLUGINS]);
        expect(servedFile(served, "/engine/maplibre-gl-shared.mjs")).toBe(
            join(served.engine, "maplibre-gl-shared.mjs")
        );
        expect(servedFile(served, "/preview/page.js")).toBe(join("/page", "page.js"));
    });

    it("names each file by its media type", () => {
        expect(mediaTypeFor("a.mjs")).toMatch(/^text\/javascript/);
        expect(mediaTypeFor("a.css")).toMatch(/^text\/css/);
        expect(mediaTypeFor("a.unknown")).toBe("application/octet-stream");
    });
});
