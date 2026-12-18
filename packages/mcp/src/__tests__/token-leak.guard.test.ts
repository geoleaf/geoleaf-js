/**
 * The session secret of the preview never leaves the HTTP exchange that hands it to the page: no
 * tool answer, no line of the server's error output, no exported file carries it. What the model does
 * see — the opening code in a URL — opens nothing once a page has used it.
 */

import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { Preview } from "../preview/preview.js";
import { addLayerTo } from "../tools/add-layer.js";
import { diagnoseBoot } from "../tools/diagnose-boot.js";
import { exportProfile } from "../tools/export-profile.js";
import { setStyle } from "../tools/set-style.js";
import { showProfile } from "../tools/show-profile.js";
import { contextOn, fakeFetcher, tempRoot } from "./helpers.js";
import { codeOf, fakePage, fakeServed, openSession, urlOf } from "./preview-helpers.js";

let root: string;
let cleanup: () => Promise<void>;
let preview: Preview;

beforeEach(async () => {
    ({ root, cleanup } = await tempRoot());
    preview = new Preview(root, {
        served: await fakeServed(join(root, "_served")),
        replyTimeoutMs: 300,
        bootWaitMs: 500,
    });
});
afterEach(async () => {
    vi.restoreAllMocks();
    await preview.close();
    await cleanup();
});

async function files(dir: string): Promise<string[]> {
    const entries = await readdir(dir, { withFileTypes: true, recursive: true });
    return entries.filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name));
}

describe("the preview's session secret", () => {
    it("appears in no tool answer, no error output and no exported file", async () => {
        const written: string[] = [];
        const keep = (chunk: unknown): boolean => {
            written.push(String(chunk));
            return true;
        };
        vi.spyOn(process.stderr, "write").mockImplementation(keep);
        vi.spyOn(process.stdout, "write").mockImplementation(keep);
        for (const level of ["log", "info", "warn", "error", "debug"] as const) {
            vi.spyOn(console, level).mockImplementation(
                (...args: unknown[]) => void keep(args.join(" "))
            );
        }
        const ctx = contextOn(root, fakeFetcher({}), preview);
        const answers: unknown[] = [];

        await mkdir(join(root, "_prepared"), { recursive: true });
        await writeFile(
            join(root, "_prepared", "sites.geojson"),
            JSON.stringify({ type: "FeatureCollection", features: [] }),
            "utf8"
        );
        answers.push(
            await addLayerTo(root, {
                profile: "kourou",
                layer: "sites",
                label: "Sites",
                licence: "ODbL-1.0",
                attribution: "© OpenStreetMap contributors",
                source: { kind: "prepared", file: "sites.geojson" },
            })
        );
        const shown = await showProfile(ctx, "kourou");
        answers.push(shown);
        const url = urlOf(shown);
        const origin = new URL(url).origin;
        const secret = (await openSession(origin, codeOf(url))) ?? "";
        expect(secret).toMatch(/^[\w-]{22}$/);

        const page = await fakePage(origin, secret, (m) =>
            m["type"] === "patch-layer" ? { applied: true } : undefined
        );
        try {
            answers.push(await showProfile(ctx, "kourou"));
            answers.push(await diagnoseBoot(ctx, "kourou", undefined));
            answers.push(
                await setStyle(ctx, {
                    profile: "kourou",
                    layer: "sites",
                    style: { mode: "simple" },
                })
            );
            answers.push(
                await exportProfile(root, { profile: "kourou", embed: "none" }, fakeFetcher({}))
            );
        } finally {
            page.close();
        }

        for (const answer of answers) expect(JSON.stringify(answer)).not.toContain(secret);
        expect(written.join("\n")).not.toContain(secret);
        for (const file of await files(root)) {
            if (file.includes("_served")) continue;
            expect(await readFile(file, "utf8"), file).not.toContain(secret);
        }
    });

    it("is earned by an opening code that a used link cannot replay", async () => {
        const url = await preview.freshUrl();
        const origin = new URL(url).origin;
        expect(await openSession(origin, codeOf(url))).not.toBeNull();
        expect(await openSession(origin, codeOf(url))).toBeNull();
        // Each URL carries its own code: one tab each.
        const a = codeOf(await preview.freshUrl());
        const b = codeOf(await preview.freshUrl());
        expect(a).not.toBe(b);
    });
});
