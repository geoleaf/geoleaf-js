/**
 * @file workshop-refs-by-family.guard.test.ts
 * @description Guard — the ratchet on workshop references counts each family apart.
 *
 * It froze one count per file, all families merged. A file could then trade one kind of
 * reference for another — a ticket number for the name of a backend — and keep its count, so
 * neither the rule against growth nor the rule against slack said a word.
 *
 * The gate is run for real, against a baseline where one count has changed family and nothing
 * else moved: the total of the file is the same, and the gate has to refuse it on both sides.
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, describe, expect, test } from "vitest";

const ROOT = resolve(__dirname, "../../../..");
const GATE = resolve(ROOT, "scripts/check-workshop-refs.cjs");
const FROZEN = resolve(ROOT, "scripts/.baselines/workshop-refs.json");

type Baseline = { entries: Record<string, Record<string, number>> };

const dir = mkdtempSync(join(tmpdir(), "geoleaf-wref-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

/** Runs the gate against a baseline, and gives its exit code and what it printed. */
function judge(baseline: Baseline): { status: number | null; output: string } {
    const file = join(dir, "baseline.json");
    writeFileSync(file, JSON.stringify(baseline));
    const run = spawnSync("node", [GATE], {
        cwd: ROOT,
        encoding: "utf8",
        env: { ...process.env, GEOLEAF_WREF_BASELINE: file },
    });
    return { status: run.status, output: run.stdout + run.stderr };
}

describe("workshop references — one count per family", () => {
    const frozen = JSON.parse(readFileSync(FROZEN, "utf8")) as Baseline;

    test("the committed baseline holds, so that a refusal below comes from the swap", () => {
        expect(judge(frozen)).toMatchObject({ status: 0 });
    });

    test("a file that trades one family for another at the same count is refused", () => {
        const swapped = structuredClone(frozen);
        const [file, counts] = Object.entries(swapped.entries).find(
            ([, families]) => "sprint" in families && !("backend" in families)
        ) as [string, Record<string, number>];
        const { sprint, ...rest } = counts;
        swapped.entries[file] = { ...rest, backend: sprint as number };

        const { status, output } = judge(swapped);
        expect(status).toBe(1);
        expect(output).toContain(`${file} sprint`);
        expect(output).toContain(`${file} backend`);
    });
});
