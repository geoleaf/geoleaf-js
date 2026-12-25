/**
 * Whoever runs `npx @geoleaf/mcp` installs this package outside any lockfile of the repository:
 * a range in the manifest lets each installation resolve a version nobody here ever ran. For the
 * four packages that carry the protocol or read third-party bytes — the SDK, the schema
 * validator, the CSV reader, the archive reader — the manifest names ONE version, and it is the
 * one the repository's lock installs, so the version tested is the version shipped.
 *
 * The plugins and the core the preview serves keep their ranges on purpose: they are this
 * repository's own packages, published together.
 */

import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";

import { describe, expect, it } from "vitest";

type Json = Record<string, unknown>;

const PKG = resolve(__dirname, "../..");
const REPO = resolve(PKG, "../..");
const readJson = (path: string): Json => JSON.parse(readFileSync(path, "utf8")) as Json;

/** The dependencies that speak the protocol or parse what a third party wrote. */
const EXACT = ["@modelcontextprotocol/server", "fflate", "papaparse", "zod"] as const;

describe("the server's runtime dependencies", () => {
    const declared = readJson(join(PKG, "package.json"))["dependencies"] as Record<string, string>;
    const locked = readJson(join(REPO, "package-lock.json"))["packages"] as Record<string, Json>;

    it.each(EXACT)("pins %s to one exact version", (name) => {
        expect(declared[name], name).toMatch(/^\d+\.\d+\.\d+$/);
    });

    it.each(EXACT)("pins %s to the version the repository's lock installs", (name) => {
        const entry = locked[`packages/mcp/node_modules/${name}`] ?? locked[`node_modules/${name}`];
        expect(entry?.["version"], name).toBe(declared[name]);
    });
});
