/**
 * Guard FHT — the FlatGeobuf header check is the same in the plugin that reads remote files and in
 * the editor that accepts dropped ones.
 *
 * ## Why
 *
 * A FlatGeobuf header can freeze a reader that trusts it. Two packages judge that header before
 * anything else reads it: the FlatGeobuf plugin, on a remote file, and the studio, on a file it is
 * about to write into a profile. They cannot import each other, so each carries the check between
 * two markers. A correction made in one copy only would leave the other door open with nothing
 * turning red.
 *
 *   FHT-01  both files are read and each carries a marked block of real size. The rule guarding
 *           the guard: two missing blocks would compare equal.
 *   FHT-02  the two blocks are equal, byte for byte.
 *
 * ## Proof by mutation — to replay before believing this guard
 *
 * Deleting the `empty-index` refusal from the studio's copy alone must turn FHT-02 red; renaming
 * a marker in either file must turn FHT-01 red.
 */
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(__dirname, "../../../..");

// `packages.cjs` THROWS when a package is not found — no `packages/<name>` path written by hand.
const packages = createRequire(import.meta.url)(path.join(REPO, "scripts/lib/packages.cjs"));

const COPIES = [
    path.join(packages.requireByDirName("flatgeobuf").absDir, "src/fgb-header-check.ts"),
    path.join(packages.requireByDirName("studio").absDir, "src/services/flatgeobuf-header.ts"),
];

const OPEN = "// <fgb-header-check>";
const CLOSE = "// </fgb-header-check>";

/** The marked block of one file, or `null` when a marker is missing. */
function blockOf(file: string): string | null {
    const src = fs.readFileSync(file, "utf8");
    const start = src.indexOf(OPEN);
    const end = src.indexOf(CLOSE);
    return start < 0 || end < start ? null : src.slice(start, end + CLOSE.length);
}

describe("FHT — one FlatGeobuf header check, carried twice", () => {
    const blocks = COPIES.map(blockOf);

    it("FHT-01: both copies carry a marked block that holds the check", () => {
        for (const block of blocks) {
            expect(block).not.toBeNull();
            expect(block?.length ?? 0).toBeGreaterThan(1500);
            expect(block).toContain("export function checkFgbHeader");
            expect(block).toContain('refused("empty-index")');
        }
    });

    it("FHT-02: the two blocks are equal, byte for byte", () => {
        expect(blocks[1]).toBe(blocks[0]);
    });
});
