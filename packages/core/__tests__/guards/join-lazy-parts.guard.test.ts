/**
 * GUARD — what a join does not always need stays out of the join engine's static closure.
 *
 * Two parts of the join are loaded on demand, each in a chunk of its own:
 *   · `recode-entry.ts` — reading and checking a correspondence table, for a layer that
 *     declares `join.recode`;
 *   · `table-keep.ts` — the kept-table store, for a layer read from, or taken to, the
 *     offline store.
 *
 * One static import of either, anywhere in the engine's closure, puts it back in the engine's
 * chunk: the build stays green, the join works, and the first load of every joined layer grows
 * by what this split removed. The size budget would only say so once its threshold is crossed.
 *
 * It reads the sources, not the build: a module is in the closure when a module of the closure
 * imports it by a static `import … from`. `import type` is erased and does not count.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const JOIN_DIR = join(
    dirname(fileURLToPath(import.meta.url)),
    "..",
    "..",
    "src",
    "capabilities",
    "join"
);
const ENTRY = "join-engine-entry.ts";
const ON_DEMAND = ["recode-entry.ts", "table-keep.ts"];

const STATIC_IMPORT = /^import\s+(?!type\b)[^;]*?from\s+"\.\/([\w-]+)\.js";/gm;
const DYNAMIC_IMPORT = /import\("\.\/([\w-]+)\.js"\)/g;

function imports(file: string, pattern: RegExp): string[] {
    const source = readFileSync(join(JOIN_DIR, file), "utf8");
    return [...source.matchAll(pattern)].map((m) => `${m[1]}.ts`);
}

/** The modules of the join folder reached from the entry by static imports alone. */
function staticClosure(): Set<string> {
    const seen = new Set<string>([ENTRY]);
    const queue = [ENTRY];
    for (let file = queue.shift(); file !== undefined; file = queue.shift()) {
        for (const next of imports(file, STATIC_IMPORT)) {
            if (seen.has(next)) continue;
            seen.add(next);
            queue.push(next);
        }
    }
    return seen;
}

describe("join engine — parts loaded on demand", () => {
    it("the static closure is read: it holds the engine and its reader", () => {
        const closure = staticClosure();
        // Witness: a pattern that stopped matching would leave a closure of one file, and the
        // assertion below would pass having read nothing.
        expect(closure.has("join-engine.ts")).toBe(true);
        expect(closure.has("table-parse.ts")).toBe(true);
        expect(closure.size).toBeGreaterThan(6);
    });

    it("🛑 neither the correspondence table nor the kept-table store is in it", () => {
        const closure = staticClosure();
        expect(ON_DEMAND.filter((file) => closure.has(file))).toEqual([]);
    });

    it("the engine still reaches both, by a dynamic import", () => {
        // Each is written twice on its line: once as a type, once as the import itself.
        const reached = [...new Set(imports(ENTRY, DYNAMIC_IMPORT))].sort();
        expect(reached).toEqual([...ON_DEMAND].sort());
    });
});
