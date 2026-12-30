/**
 * @geoleaf-plugins/isochrone — does every dictionary say what the code asks for?
 *
 * `GeoLeaf.I18n.getLabel` answers with the KEY when it does not know it: a label missing from
 * one language shows the raw key there, and nothing turns red at runtime. The keys are
 * therefore found by reading the source — every `"isochrone.*"` literal — and each one must be
 * declared, non-empty and with the same placeholders, in all six languages. A key no source
 * reads is refused too: a dead entry is a label nobody will notice going wrong.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { langTable } from "@geoleaf/build-config/vitest/lang-table.mjs";

const ALL: Record<string, Record<string, string>> = Object.fromEntries(
    ["fr", "en", "es", "pt", "it", "de"].map((code) => [code, langTable(import.meta.url, code)])
);

/** The package's `src/`, reached from this file — never by a path written from the root. */
const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/** `"isochrone.<key>"` inside a string literal. */
// The id of a menu function, of a tool or of a panel is written like a key and shown to nobody.
const KEY_RE = /(?<!\bid: |\bTOOL = |_PANE = )["'`](isochrone\.[a-zA-Z0-9_.]+)["'`]/g;

/** A `{name}` placeholder. */
const PLACEHOLDER_RE = /\{(\w+)\}/g;

/** Strips comments, so prose that cites a key is not read as code. */
function stripComments(src: string): string {
    return src.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/(^|[^:])\/\/[^\n]*/g, "$1");
}

/** The package's sources, without the tests and the dictionaries themselves. */
function sourceFiles(dir: string): string[] {
    const out: string[] = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            if (entry.name === "__tests__" || entry.name === "lang") continue;
            out.push(...sourceFiles(p));
        } else if (/\.ts$/.test(entry.name) && !/\.d\.ts$/.test(entry.name)) {
            out.push(p);
        }
    }
    return out;
}

const files = sourceFiles(SRC);
const used = new Set<string>();
for (const file of files) {
    for (const m of stripComments(fs.readFileSync(file, "utf8")).matchAll(KEY_RE)) {
        if (m[1]) used.add(m[1]);
    }
}

/** The placeholders of a label, sorted. */
function placeholders(text: string): string[] {
    return [...text.matchAll(PLACEHOLDER_RE)].map((m) => m[1] ?? "").sort();
}

describe("the scanned corpus", () => {
    // A guard that reads nothing comes out green guarding nothing.
    it("reads the tool, the list and the entry", () => {
        const names = files.map((f) => path.relative(SRC, f).replaceAll(path.sep, "/"));
        expect(names).toEqual(
            expect.arrayContaining(["entry.ts", "isochrone-tool.ts", "ui/layer-list.ts"])
        );
        expect(used.size).toBeGreaterThan(30);
    });
});

describe.each(Object.keys(ALL))("the %s dictionary", (lang) => {
    const dict = ALL[lang] ?? {};

    it("declares every key the code reads", () => {
        expect([...used].filter((k) => !(k in dict))).toEqual([]);
    });

    it("declares no key the code does not read", () => {
        expect(Object.keys(dict).filter((k) => !used.has(k))).toEqual([]);
    });

    it("has no empty label", () => {
        expect(Object.entries(dict).filter(([, v]) => v.trim() === "")).toEqual([]);
    });

    it("keeps the French placeholders, no more, no fewer", () => {
        const french = ALL.fr ?? {};
        const drift = Object.keys(french).filter(
            (k) => placeholders(dict[k] ?? "").join() !== placeholders(french[k] ?? "").join()
        );
        expect(drift).toEqual([]);
    });
});
