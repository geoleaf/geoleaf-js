/**
 * Frontier guard — the offline engine must stay OFF the boot static closure (S14 Phase B, B3).
 *
 * The heavy offline engine (IndexedDB / cache / download / sync / poi-restore, ~7.4 kLOC)
 * is loaded on demand via `OFFLINE_CAPABILITY.loader = () => import("./offline-engine-entry.js")`.
 * That dynamic `import()` keeps it out of the boot bundle: `check-bundle-size.cjs` follows only
 * STATIC `import`/`export … from`, so a dynamic-only engine is mechanically off-budget.
 *
 * This guard is the code-level proof of that invariant (complements the golden-master bootGz):
 *   1. No core/src file STATICALLY imports an engine module — except the engine's own
 *      composition root (`offline-engine-entry.ts`) and intra-engine imports.
 *   2. `offline-engine-entry.ts` itself is NEVER statically imported (only via `import()`).
 *   3. The capability loader reaches the engine through a dynamic `import()`.
 *
 * If any of these fail, a static edge has re-anchored the engine into the boot closure and
 * bootGz will jump ~20 KB gz — the frontier is broken.
 */
import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { resolve, dirname, relative, join } from "node:path";
import { fileURLToPath } from "node:url";

const SRC = resolve(dirname(fileURLToPath(import.meta.url)), "../../../src");
const OFFLINE = join(SRC, "capabilities", "offline");
// ⚠️ HARDCODED LIST, HENCE TO MAINTAIN — and it already fell behind once.
// `pull/` arrived and was NOT added: the guard stayed green by simply ceasing
// to cover one engine directory, exactly the blindness class
// `probe-gate-visibility.cjs` watches elsewhere. `write/` turned it red by
// importing `db/local-edit.js`, which revealed the earlier omission.
//
// A new directory under `capabilities/offline/` is an ENGINE directory by
// default: it goes in the deferred chunk and must never enter the boot's
// static closure.
// ⚠️ HARDCODED LIST — every new engine directory must be declared here,
// otherwise this guard stays GREEN by simply ceasing to scan the new code. It
// has already been caught out this way: `pull/` was created without being
// added, and the guard covered one directory fewer without a word. `report/`
// added later.
// `ui/` added 05/09/2026 (R7, the sync banner). The list above is exactly what this
// file's own comment demands of a new directory: declared, or the guard stays GREEN by
// covering one directory fewer — which has already happened twice (`pull/`, `report/`).
// `options/` added 25/09/2026 (the option lists kept off-network) — and this time
// the guard said so itself: it turned red on `options/option-lists.ts → ../db/indexeddb.js`
// before the directory was declared.
const ENGINE_DIRS = [
    "core",
    "db",
    "cache",
    "poi-restore",
    "pull",
    "report",
    "write",
    "ui",
    "options",
].map((d) => join(OFFLINE, d));
const ENGINE_ENTRY = join(OFFLINE, "offline-engine-entry.ts");

/** True when `abs` is a heavy-engine module (or its composition root). */
function isEngineFile(abs: string): boolean {
    if (abs === ENGINE_ENTRY) return true;
    return ENGINE_DIRS.some((d) => !relative(d, abs).startsWith(".."));
}

/** All non-declaration .ts files under `dir`, recursively. */
function allTsFiles(dir: string): string[] {
    const out: string[] = [];
    for (const e of readdirSync(dir, { withFileTypes: true })) {
        const full = join(dir, e.name);
        if (e.isDirectory()) out.push(...allTsFiles(full));
        else if (e.name.endsWith(".ts") && !e.name.endsWith(".d.ts")) out.push(full);
    }
    return out;
}

/** STATIC import specifiers only — `from "x"` and side-effect `import "x"`; NOT `import()`. */
function staticImportSpecifiers(code: string): string[] {
    const specs = new Set<string>();
    let m: RegExpExecArray | null;
    const fromRe = /(?<![\w$.])from\s*["']([^"']+)["']/g;
    while ((m = fromRe.exec(code))) specs.add(m[1] as string);
    const sideRe = /(?<![\w$.])import\s*["']([^"']+)["']/g;
    while ((m = sideRe.exec(code))) specs.add(m[1] as string);
    return [...specs];
}

/** Resolve a relative specifier to an absolute .ts file, or null if not local. */
function resolveSpec(fromFile: string, spec: string): string | null {
    if (!spec.startsWith(".")) return null;
    const base = resolve(dirname(fromFile), spec.replace(/\.js$/, ""));
    for (const cand of [base + ".ts", join(base, "index.ts")]) {
        try {
            if (statSync(cand).isFile()) return cand;
        } catch {
            /* not this candidate */
        }
    }
    return null;
}

describe("frontier — offline engine stays off the boot static closure (S14 Phase B)", () => {
    const files = allTsFiles(SRC);

    it("no core/src file statically imports the engine (except intra-engine + its composition root)", () => {
        const offenders = [];
        for (const f of files) {
            if (isEngineFile(f)) continue; // intra-engine + the entry may import the engine
            for (const spec of staticImportSpecifiers(readFileSync(f, "utf8"))) {
                const target = resolveSpec(f, spec);
                if (target && isEngineFile(target)) {
                    offenders.push(`${relative(SRC, f)} → ${spec}`);
                }
            }
        }
        expect(offenders).toEqual([]);
    });

    it("offline-engine-entry.ts is imported ONLY dynamically (never a static import)", () => {
        const staticImporters = [];
        for (const f of files) {
            if (f === ENGINE_ENTRY) continue;
            for (const spec of staticImportSpecifiers(readFileSync(f, "utf8"))) {
                if (resolveSpec(f, spec) === ENGINE_ENTRY) staticImporters.push(relative(SRC, f));
            }
        }
        expect(staticImporters).toEqual([]);
    });

    it("the offline capability loader reaches the engine via a dynamic import()", () => {
        const cap = readFileSync(join(OFFLINE, "offline-capability.ts"), "utf8");
        expect(cap).toMatch(/loader\s*:/);
        expect(cap).toMatch(/import\(\s*["']\.\/offline-engine-entry\.js["']\s*\)/);
    });
});
