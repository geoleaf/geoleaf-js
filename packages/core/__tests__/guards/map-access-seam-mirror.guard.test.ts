/**
 * Guard MAS — host-runtime's map-access seam names only members the core's capability has.
 *
 * ## Why
 *
 * `@geoleaf/host-runtime` imports nothing from `@geoleaf/core`, not even a type: its
 * `map-access-seam.ts` MIRRORS `MapAccessPublicApi`. A member renamed in the core and not in the
 * mirror would leave every plugin calling `undefined` behind a type that still compiles — and the
 * seam would answer `null` (its member check), so the plugin would quietly fall back to its
 * pointer gesture: keyboard access lost with nothing turning red.
 *
 *   MAS-01  both declarations are read, and each names members. The rule guarding the guard: a
 *           parser that finds nothing would compare nothing and stay green.
 *   MAS-02  every member of the seam's `MapAccessSeam` is a member of the core's
 *           `MapAccessPublicApi`, and is built by `buildPublicApi()`.
 *
 * ## Proof by mutation — to replay before believing this guard
 *
 * Renaming `pickExtent` to `pickArea` in the seam's `MapAccessSeam` must turn MAS-02 red; so must
 * removing `pickExtent` from the object `buildPublicApi()` returns.
 */
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { buildPublicApi } from "../../src/capabilities/map-access/public-api.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(__dirname, "../../../..");

// `packages.cjs` THROWS when a package is not found — no `packages/<name>` path written by hand.
const packages = createRequire(import.meta.url)(path.join(REPO, "scripts/lib/packages.cjs"));

const SEAM = path.join(packages.requireByDirName("host-runtime").absDir, "src/map-access-seam.ts");
const CORE = path.resolve(__dirname, "../../src/capabilities/map-access/public-api.ts");

/** The member names of one `export interface <name> { … }` block, at its first nesting level. */
function membersOf(file: string, iface: string): string[] {
    const src = fs.readFileSync(file, "utf8");
    const start = src.indexOf(`export interface ${iface} {`);
    if (start < 0) return [];
    let depth = 0;
    let parens = 0;
    let body = "";
    for (let i = src.indexOf("{", start); i < src.length; i++) {
        const c = src[i];
        if (c === "{") depth++;
        if (c === "}") depth--;
        if (depth === 0) break;
        // A parameter list spread over several lines would read as members: keep only what
        // sits outside any parentheses, at the interface's own level.
        if (c === ")") parens--;
        body += depth === 1 && parens === 0 && c !== "{" ? c : c === "\n" ? "\n" : " ";
        if (c === "(") parens++;
    }
    // Strip comments, then keep `name(` or `name:` at the start of a member.
    const clean = body.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
    return [...clean.matchAll(/^\s*([A-Za-z_]\w*)\??\s*[(:]/gm)].map((m) => m[1] as string);
}

describe("map-access seam mirrors the core's public API", () => {
    const seam = membersOf(SEAM, "MapAccessSeam");
    const core = membersOf(CORE, "MapAccessPublicApi");

    it("MAS-01 — both declarations are read and name members", () => {
        expect(seam.length).toBeGreaterThan(0);
        expect(core.length).toBeGreaterThan(0);
    });

    it("MAS-02 — every seam member exists in the core's API and is built", () => {
        const built = Object.keys(buildPublicApi());
        const missing = seam.filter((m) => !core.includes(m) || !built.includes(m));
        expect(missing, `seam members the core does not have: ${missing.join(", ")}`).toEqual([]);
    });
});
