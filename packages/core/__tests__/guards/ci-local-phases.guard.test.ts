/**
 * @file ci-local-phases.guard.test.ts
 * @description Guard test — the two phases of `ci:local` lose no gate, and no early gate reads
 * what a late one produces.
 *
 * Why this guard exists (22/12/2026)
 * --------------------------------------
 * `scripts/ci-local.cjs` plays the cheap gates first and stops there when one is red. Two drifts
 * would make its green lie: a gate that falls out of both phases, and a gate that reads `deploy/`
 * or the test reports while it runs before the step that writes them — it would then judge the
 * files of an earlier run.
 */
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

interface Step {
    name: string;
    run: string[];
    late?: boolean;
}
interface CiLocal {
    PRODUCT_STEPS: Step[];
    EARLY_STEPS: Step[];
    LATE_STEPS: Step[];
}

const here = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(here, "../../../..");
const requireCjs = createRequire(import.meta.url);
const ci = requireCjs(path.join(REPO_ROOT, "scripts/ci-local.cjs")) as CiLocal;

const rank = (command: string): number =>
    [...ci.EARLY_STEPS, ...ci.LATE_STEPS].findIndex((s) => s.run.join(" ").includes(command));

describe("ci:local — phases", () => {
    it("plays every product gate exactly once", () => {
        const played = [...ci.EARLY_STEPS, ...ci.LATE_STEPS].map((s) => s.name).sort();
        expect(played).toEqual(ci.PRODUCT_STEPS.map((s) => s.name).sort());
        expect(ci.EARLY_STEPS.length).toBeGreaterThan(50);
        expect(ci.LATE_STEPS.length).toBeGreaterThan(0);
    });

    it("builds before anything else", () => {
        expect(rank("turbo run build")).toBe(0);
    });

    it.each([
        ["check-test-failures.cjs", "test:coverage:all"],
        ["size:app", "build:deploy:all"],
        ["verify-deploy-no-secrets.cjs", "build:deploy:all"],
        ["verify-deploy-server-contract.cjs", "build:deploy:all"],
        ["verify-deploy-local-fresh.cjs", "build:deploy:all"],
        ["check:determinism:deploy:ci", "build:deploy:all"],
        ["validate:profiles", "build:deploy:all"],
        ["verify-published-parity.cjs", "build:deploy:all"],
    ])("%s runs after %s", (reader, producer) => {
        expect(rank(producer)).toBeGreaterThanOrEqual(0);
        expect(rank(reader)).toBeGreaterThan(rank(producer));
    });
});
