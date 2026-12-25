// Shrinking freeze of the axe violations of the surfaces scanned by `112-a11y-surfaces.spec.ts`.
//
// WHY A FREEZE AND NOT `toEqual([])`. The surfaces this spec opens had never been scanned once
// open, and some carry violations on the day the scan was written. Asserting zero would leave
// the spec red, hence disarmed; skipping them would leave them unseen. The freeze holds what is
// there and refuses everything else: a violation that is not frozen fails the test, and so does
// a frozen violation that no longer fires, until it is removed from the freeze. It can only
// shrink.
//
// KEY. One entry per scanned state, `surface|viewport|theme`, holding `rule :: target` items.
// The target is axe's CSS path to the node: stable as long as the markup is, which is the point.
//
// UPDATE. `A11Y_FREEZE_UPDATE=1` rewrites the entries of the states the run scans, and only
// with `--workers=1` (the file is read and written by every test). It removes fixed items and
// REFUSES new ones in a state already frozen; a state seen for the first time is frozen as is.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { expect, type TestInfo } from "@playwright/test";
import type { AxeResults } from "axe-core";

const FREEZE = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    "..",
    "..",
    "scripts",
    ".baselines",
    "a11y-violations.json"
);

interface Freeze {
    _comment?: string;
    _generated?: string;
    entries: Record<string, string[]>;
}

function readFreeze(): Freeze {
    if (!fs.existsSync(FREEZE)) return { entries: {} };
    return JSON.parse(fs.readFileSync(FREEZE, "utf8")) as Freeze;
}

/** The `rule :: target` items of an axe result, sorted and unique. */
function itemsOf(results: AxeResults): string[] {
    const items = new Set<string>();
    for (const v of results.violations) {
        for (const node of v.nodes) items.add(`${v.id} :: ${node.target.join(" ")}`);
    }
    return [...items].sort();
}

/**
 * Asserts that a scan carries exactly the frozen violations of its state — or, in update mode,
 * shrinks the freeze to what the scan found.
 *
 * @param results the scan of the open surface
 * @param key `surface|viewport|theme`
 */
function expectFrozen(results: AxeResults, key: string, testInfo: TestInfo): void {
    const current = itemsOf(results);
    const freeze = readFreeze();
    const frozen = freeze.entries[key];

    if (process.env.A11Y_FREEZE_UPDATE === "1") {
        if (testInfo.config.workers !== 1) {
            throw new Error("A11Y_FREEZE_UPDATE=1 needs --workers=1: every test rewrites the file");
        }
        if (frozen) {
            const grown = current.filter((i) => !frozen.includes(i));
            expect(grown, `${key}: the freeze only shrinks — fix these instead`).toEqual([]);
        }
        freeze.entries[key] = current;
        const sorted: Record<string, string[]> = {};
        for (const k of Object.keys(freeze.entries).sort()) {
            const items = freeze.entries[k];
            if (items) sorted[k] = items;
        }
        freeze.entries = sorted;
        fs.writeFileSync(FREEZE, `${JSON.stringify(freeze, null, 4)}\n`, "utf8");
        return;
    }

    expect(
        frozen,
        `${key}: no entry in ${path.basename(FREEZE)} — run with A11Y_FREEZE_UPDATE=1 --workers=1`
    ).toBeDefined();
    const added = current.filter((i) => !(frozen ?? []).includes(i));
    const fixed = (frozen ?? []).filter((i) => !current.includes(i));
    expect(added, `${key}: new violation(s), not in the freeze`).toEqual([]);
    expect(
        fixed,
        `${key}: fixed but still frozen — shrink the freeze with A11Y_FREEZE_UPDATE=1 --workers=1`
    ).toEqual([]);
}

export { expectFrozen, itemsOf };
