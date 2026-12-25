/**
 * What the preview serves, resolved from the server's own dependencies: the core, the engine and
 * every plugin the page registers — a broken install is named, never served half.
 */

import { existsSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
    SERVED_PLUGINS,
    mediaTypeFor,
    resolveServedPackages,
    servedFile,
} from "../preview/assets.js";
import { PreviewChannel } from "../preview/channel.js";
import { startPreviewServer, type RunningPreview } from "../preview/preview-server.js";
import { tempRoot } from "./helpers.js";
import { fakeServed, raw } from "./preview-helpers.js";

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

describe("the policy of what the preview serves", () => {
    let root: string;
    let cleanup: () => Promise<void>;
    let running: RunningPreview;

    beforeEach(async () => {
        ({ root, cleanup } = await tempRoot());
        const served = await fakeServed(join(root, "served"));
        // The two scripts a browser runs as workers: each takes the policy of its own answer.
        await writeFile(join(served.core, "geojson-worker.js"), "self.onmessage = null;", "utf8");
        await writeFile(join(served.engine, "maplibre-gl-worker.mjs"), "export {};", "utf8");
        running = await startPreviewServer({
            root,
            served,
            channel: new PreviewChannel(),
            shown: () => null,
        });
    });
    afterEach(async () => {
        await running.close();
        await cleanup();
    });

    it("answers every script with the page's policy: a worker takes the policy of its own answer", async () => {
        for (const path of [
            "/core/geojson-worker.js",
            "/engine/maplibre-gl-worker.mjs",
            "/engine/maplibre-gl.mjs",
            "/core/geoleaf.esm.js",
            "/core/chunks/geoleaf-chunk-a.js",
            "/plugins/table/geoleaf-table.plugin.js",
            "/preview/page.js",
        ]) {
            const res = await raw(running.origin, path);
            expect(res.status, path).toBe(200);
            const policy = String(res.headers["content-security-policy"] ?? "");
            expect(policy, path).toMatch(/connect-src 'self'/);
            // No scheme alone: `https:` would let a worker reach any host, `http:` the machine.
            expect(policy, path).not.toMatch(/connect-src[^;]*\shttps?:(\s|;|$)/);
        }
    });

    it("answers everything else under a policy too: a refusal, a missing file", async () => {
        for (const path of ["/nope.js", "/_preview/profile", "/core/../secret"]) {
            const res = await raw(running.origin, path);
            expect(res.headers["content-security-policy"], path).toBeDefined();
        }
    });
});
