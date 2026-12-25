/**
 * Fuzzing of every reader the server points at a third party's bytes: a CSV, a GeoJSON, a message
 * of the preview page, the head of a remote file, a path inside a profile, the command line. Each
 * property holds for any input: the reader returns, or refuses with its own typed error — never
 * another exception, never past a time bound, never by writing through `__proto__` —, and what it
 * returns keeps the invariants the server relies on (clean text, bounded size, paths that stay
 * inside the profile on every system the server runs on, Windows included).
 *
 * The inputs are generated from a seed (`fuzz.ts`): a failure prints the seed that replays it. The
 * suites run a short pass; `GEOLEAF_FUZZ_RUNS=20000` makes a campaign of it.
 */

import { mkdir, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, posix, relative, win32 } from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { isIdentifier, isSafeProfilePath } from "@geoleaf/profile-kit";

import { readJsonTable } from "../data/api-json.js";
import { aggregate } from "../data/steps-groups.js";
import {
    MAX_CELLS,
    PrepareError,
    type Row,
    type Table,
    readCsv,
    readGeoJson,
    writeCsv,
    writeGeoJson,
} from "../data/data-table.js";
import { clip, simplify, track } from "../data/steps-geometry.js";
import { extract, filter, pivot } from "../data/steps-rows.js";
import { readTiffHeader } from "../net/tiff.js";
import {
    derive,
    join as joinTables,
    keep,
    points,
    rename,
    PrepareRefusal,
    wktPoints,
} from "../data/steps.js";
import { LaunchError, parseLaunchArgs } from "../launch-args.js";
import {
    MAX_TEXT,
    MAX_URL,
    boundedJson,
    boundedText,
    readPmtilesHeader,
    readVectorLayers,
    safeText,
    safeUrl,
    sampleCsv,
    sniffFormat,
} from "../net/sniff.js";
import { parsePageMessage } from "../preview/messages.js";
import { RootError, preparedName, writeProfileFile } from "../profile-root.js";
import {
    HOSTILE_CHARS,
    PROTO_KEYS,
    type Rng,
    bytes,
    csv,
    forEachSeed,
    forEachSeedAsync,
    geojson,
    jsonValue,
    mutate,
    profilePath,
    prototypeIntact,
    word,
} from "./fuzz.js";

/** No single read may take longer than this, whatever the input; the inputs stay under a megabyte. */
const TIME_LIMIT_MS = 3000;

/** The characters a clean text never carries (the server's own classes, restated). */
const UNCLEAN =
    /[\p{Cc}\u2028\u2029\p{Cf}\p{Cs}\p{Co}\p{Default_Ignorable_Code_Point}\p{Variation_Selector}\u2800]/u;

/** Runs `read`, which may only return or throw one of `allowed`; fails on time. */
function settles<T>(
    read: () => T,
    ...allowed: (abstract new (...args: never[]) => Error)[]
): T | Error {
    const start = performance.now();
    let out: T | Error;
    try {
        out = read();
    } catch (err) {
        if (!allowed.some((type) => err instanceof type)) {
            throw new Error(`unexpected ${(err as Error)?.name}: ${(err as Error)?.message}`, {
                cause: err,
            });
        }
        out = err as Error;
    }
    const spent = performance.now() - start;
    if (spent > TIME_LIMIT_MS) throw new Error(`took ${Math.round(spent)} ms`);
    prototypeIntact();
    return out;
}

/** A text the server hands back is clean (a lone surrogate is `\p{Cs}`) and within its bound. */
function clean(text: string, max: number): void {
    expect(UNCLEAN.test(text), JSON.stringify(text)).toBe(false);
    expect(Array.from(text).length).toBeLessThanOrEqual(max);
}

/** Every string of a value handed back, keys included, is clean. */
function cleanDeep(value: unknown, max: number): void {
    if (typeof value === "string") return clean(value, max);
    if (Array.isArray(value)) return value.forEach((v) => cleanDeep(v, max));
    if (value !== null && typeof value === "object") {
        for (const [k, v] of Object.entries(value)) {
            clean(k, max);
            cleanDeep(v, max);
        }
    }
}

/** A CSV text: generated, sometimes broken. */
function csvInput(rng: Rng): { text: string; delimiter: string | undefined } {
    const { text, delimiter } = csv(rng);
    return {
        text: rng.chance(0.4) ? mutate(rng, text) : text,
        delimiter: rng.chance(0.5)
            ? undefined
            : rng.chance(0.9)
              ? delimiter
              : rng.pick(['"', "\n", "a", " ", "\u2028"]),
    };
}

describe("fuzz — tables read from a third party", () => {
    it("readCsv returns a table that keeps its invariants, or refuses with a PrepareError", () => {
        forEachSeed((rng) => {
            const { text, delimiter } = csvInput(rng);
            const out = settles(() => readCsv(text, delimiter), PrepareError);
            if (out instanceof Error) return;
            expect(new Set(out.columns).size).toBe(out.columns.length);
            for (const c of out.columns) expect(PROTO_KEYS.slice(0, 3)).not.toContain(c);
            for (const row of out.rows) {
                for (const [k, v] of row.cells) {
                    expect(out.columns).toContain(k);
                    expect(typeof v).toBe("string");
                }
            }
        });
    });

    it("a table read from a CSV and written back reads the same", () => {
        forEachSeed((rng) => {
            const { text, delimiter } = csv(rng);
            const first = settles(() => readCsv(text, delimiter), PrepareError);
            if (first instanceof Error) return;
            const written = settles(() => writeCsv(first), PrepareError);
            if (written instanceof Error) return;
            const again = readCsv(written, ",");
            // A text a spreadsheet would run is written behind an apostrophe, a signed number
            // is not: the file reads back the same but for that apostrophe.
            const shown = (v: string): string =>
                /^[=@\t\r]/.test(v) ||
                (/^[+-]/.test(v) && !/^[+-](?:\d+(?:[.,]\d*)?|[.,]\d+)(?:[eE][+-]?\d+)?$/.test(v))
                    ? `'${v}`
                    : v;
            const names = first.columns.map(shown);
            // Two names the apostrophe makes one (`=a` and `'=a`) are one column read back.
            if (new Set(names).size !== names.length) return;
            expect(again.columns).toEqual(names);
            // A row of empty cells is a line of separators, read back as a row — except in a
            // table of one column, where it is an empty line, skipped.
            const kept =
                first.columns.length > 1
                    ? first.rows
                    : first.rows.filter((r) => (r.cells.get(first.columns[0] ?? "") ?? "") !== "");
            expect(again.rows.length).toBe(kept.length);
            kept.forEach((row, i) => {
                for (const c of first.columns) {
                    expect(again.rows[i]?.cells.get(shown(c)) ?? "").toBe(
                        shown(String(row.cells.get(c) ?? ""))
                    );
                }
            });
        });
    });

    it("readGeoJson returns a table that keeps its invariants, or refuses with a PrepareError", () => {
        forEachSeed((rng) => {
            const text = rng.chance(0.4) ? mutate(rng, geojson(rng)) : geojson(rng);
            const out = settles(() => readGeoJson(text), PrepareError);
            if (out instanceof Error) return;
            expect(new Set(out.columns).size).toBe(out.columns.length);
            for (const c of out.columns)
                expect(["__proto__", "constructor", "prototype"]).not.toContain(c);
            for (const row of out.rows) {
                for (const [k, v] of row.cells) {
                    expect(out.columns).toContain(k);
                    expect(v === null || ["string", "number", "boolean"].includes(typeof v)).toBe(
                        true
                    );
                    if (typeof v === "number") expect(Number.isFinite(v)).toBe(true);
                }
            }
            const written = settles(() => writeGeoJson(out), PrepareError);
            if (!(written instanceof Error)) expect(() => JSON.parse(written)).not.toThrow();
        });
    });

    it("every step on any table returns a table or refuses with a PrepareError", () => {
        forEachSeed((rng) => {
            const source = rng.chance(0.5)
                ? csv(rng)
                : { text: geojson(rng), delimiter: undefined };
            const table = settles(
                () =>
                    source.delimiter === undefined
                        ? readGeoJson(source.text)
                        : readCsv(source.text, source.delimiter),
                PrepareError
            );
            if (table instanceof Error) return;
            const name = (): string =>
                table.columns.length > 0 && rng.chance(0.7)
                    ? rng.pick(table.columns)
                    : word(rng, 8);
            const other = settles(() => readCsv(csv(rng).text), PrepareError);
            const step = rng.int(8);
            settles(() => {
                switch (step) {
                    case 0:
                        return keep(table, [name(), name()]);
                    case 1:
                        return rename(table, name(), word(rng, 8));
                    case 2:
                        return derive(table, {
                            op: "derive",
                            name: word(rng, 8),
                            kind: rng.pick(["ratio", "sum"] as const),
                            of: [name(), name()],
                            ...(rng.chance(0.5) ? { scale: rng.pick([100, 1e9, 0.001]) } : {}),
                        });
                    case 3:
                        return aggregate(table, {
                            op: "aggregate",
                            by: name(),
                            sum: [name(), name()],
                        });
                    case 4:
                        return points(table, name(), name());
                    case 5:
                        return wktPoints(table, name());
                    case 6:
                        return other instanceof Error
                            ? null
                            : joinTables(table, other, {
                                  left: name(),
                                  right: rng.pick([...other.columns, "x"]),
                              });
                    default:
                        return writeGeoJson(table);
                }
            }, PrepareError);
        });
    });
});

describe("fuzz — text and values handed back to the model", () => {
    it("boundedText, safeText and safeUrl give clean, well-formed, bounded text", () => {
        forEachSeed((rng) => {
            let text = Array.from({ length: rng.int(40) }, () => word(rng, 30)).join(
                rng.pick(["", " ", "\n"])
            );
            if (rng.chance(0.1)) text = rng.pick(HOSTILE_CHARS).repeat(20000) + text;
            const max = 1 + rng.int(300);
            clean(settles(() => boundedText(text, max)) as string, max);
            clean(settles(() => safeText(text)) as string, MAX_TEXT);
            const url = `https://${word(rng)}.example/${text.slice(0, 2000)}?key=${word(rng)}&apikey=${word(rng)}`;
            clean(settles(() => safeUrl(url)) as string, MAX_URL);
        });
    });

    it("boundedJson hands back a clean copy of any parsed value, never a key on the prototype", () => {
        forEachSeed((rng) => {
            let value: unknown = jsonValue(rng, 10);
            if (rng.chance(0.3)) {
                const text = mutate(rng, JSON.stringify(value) ?? "null").replace(
                    "{",
                    '{"__proto__":{"polluted":1},'
                );
                try {
                    value = JSON.parse(text);
                } catch {
                    return;
                }
            }
            const out = settles(() => boundedJson(value));
            if (out instanceof Error) return;
            cleanDeep(out, MAX_TEXT);
            expect(JSON.stringify(out).length).toBeLessThan(5_000_000);
        });
    });
});

describe("fuzz — heads of remote files", () => {
    it("sniffFormat, readPmtilesHeader and readVectorLayers never throw on any bytes", () => {
        forEachSeed((rng) => {
            const head = bytes(rng, rng.chance(0.1) ? 200_000 : 2048);
            settles(() => sniffFormat(head));
            const header = settles(() => readPmtilesHeader(head));
            if (header !== null && !(header instanceof Error))
                cleanDeep(boundedJson(header), MAX_TEXT);
            const layers = settles(() =>
                readVectorLayers(
                    head,
                    rng.pick(["gzip", "none", "brotli", "zstd", "unknown", word(rng)])
                )
            );
            if (layers !== null && !(layers instanceof Error)) cleanDeep(layers, MAX_TEXT);
        });
    });

    it("sampleCsv never throws, and hands back clean column names", () => {
        forEachSeed((rng) => {
            const text = csvInput(rng).text;
            const out = settles(() => sampleCsv(text));
            if (out === null || out instanceof Error) return;
            // The delimiter is the parser's own guess, among the separators it knows.
            expect([",", "\t", "|", ";", "\u001e", "\u001f"]).toContain(out.delimiter);
            cleanDeep(out.columns, MAX_TEXT);
        });
    });
});

describe("fuzz — messages of the preview page", () => {
    it("parsePageMessage never throws, and a message it keeps carries no forbidden key", () => {
        const forbidden = (value: unknown): boolean =>
            Array.isArray(value)
                ? value.some(forbidden)
                : value !== null &&
                  typeof value === "object" &&
                  Object.keys(value).some(
                      (k) =>
                          ["__proto__", "constructor", "prototype"].includes(k) ||
                          forbidden((value as Record<string, unknown>)[k])
                  );
        forEachSeed((rng) => {
            const base = rng.pick([
                { type: "reply", requestId: rng.int(10), ok: true, result: jsonValue(rng, 6) },
                { type: "reply", requestId: rng.int(10), ok: false, error: word(rng, 40) },
                {
                    type: "status",
                    revision: rng.int(5),
                    state: rng.pick(["ready", "failed", word(rng)]),
                    reason: word(rng),
                },
                { type: rng.pick(["leaving", word(rng)]) },
                jsonValue(rng, 5),
            ]);
            let text = JSON.stringify(base) ?? "null";
            if (rng.chance(0.3))
                text = text.replace(
                    "{",
                    `{"${rng.pick(PROTO_KEYS)}":${JSON.stringify(jsonValue(rng, 2)) ?? 1},`
                );
            if (rng.chance(0.4)) text = mutate(rng, text);
            const out = settles(() => parsePageMessage(text));
            if (out instanceof Error || !out.ok) return;
            expect(forbidden(JSON.parse(text))).toBe(false);
        });
    });
});

describe("fuzz — paths and names inside a profile", () => {
    /** A Windows name that names something else than it seems: a stream, a trailing dot or space. */
    const windowsAlias = (segment: string): boolean =>
        segment.includes(":") ||
        /[. ]$/.test(segment) ||
        /^(?:conin\$|conout\$|clock\$)(?:\.|$)/i.test(segment);

    it("a path the kit accepts stays inside the profile on POSIX and on Windows", () => {
        forEachSeed((rng) => {
            const path = rng.chance(0.3) ? mutate(rng, profilePath(rng)) : profilePath(rng);
            const accepted = settles(() => isSafeProfilePath(path));
            if (accepted !== true) return;
            expect(posix.isAbsolute(path)).toBe(false);
            expect(win32.isAbsolute(path)).toBe(false);
            expect(posix.normalize(path)).toBe(path);
            // Leaving the folder is a `..` segment, not a name that starts with two dots.
            const up = /^\.\.(?:[\\/]|$)/;
            expect(up.test(relative("/r", posix.join("/r", path)))).toBe(false);
            expect(up.test(win32.normalize(path.replaceAll("/", "\\")))).toBe(false);
            for (const segment of path.split("/")) {
                expect(
                    windowsAlias(segment),
                    `segment ${JSON.stringify(segment)} of ${JSON.stringify(path)}`
                ).toBe(false);
            }
        });
    });

    it("a name the kit accepts as an identifier is a plain lowercase name", () => {
        forEachSeed((rng) => {
            const name = rng.chance(0.5)
                ? word(rng, 10)
                : rng.pick(["con", "nul", "a-b", "x_1", "conin$", "clock$", "lpt¹"]);
            if (settles(() => isIdentifier(name)) === true)
                expect(name).toMatch(/^[a-z0-9][a-z0-9_-]{0,63}$/);
            const file = `${name}${rng.pick([".csv", ".geojson", ".json", ".csv.", ".csv ", ""])}`;
            const out = settles(() => preparedName(file), RootError);
            if (!(out instanceof Error))
                expect(out).toMatch(/^[a-z0-9][a-z0-9_-]{0,63}\.(?:csv|geojson)$/);
        });
    });
});

describe("fuzz — the command line", () => {
    it("parseLaunchArgs returns its arguments or refuses with a LaunchError", () => {
        forEachSeed((rng) => {
            const argv = Array.from({ length: rng.int(7) }, () =>
                rng.chance(0.6)
                    ? rng.pick([
                          "--root",
                          "--http",
                          "--tools",
                          "--port",
                          "-h",
                          "--",
                          "--root=x",
                          "0",
                          "65536",
                          "-1",
                          "1e3",
                          "abc",
                      ])
                    : word(rng, 12)
            );
            const env = rng.chance(0.5) ? { GEOLEAF_MCP_TOKEN: word(rng, 60) } : {};
            settles(() => parseLaunchArgs(argv, env), LaunchError);
        });
    });
});

describe("fuzz — writing a file of a profile", () => {
    let base = "";
    let root = "";
    let outside = "";

    beforeAll(async () => {
        base = await mkdtemp(join(tmpdir(), "geoleaf-fuzz-"));
        root = join(base, "root");
        outside = join(base, "outside");
        await mkdir(join(root, "demo"), { recursive: true });
        await mkdir(outside);
        await writeFile(join(outside, "sentinel"), "untouched");
    });

    afterAll(async () => {
        await rm(base, { recursive: true, force: true });
    });

    it("writes under the root, or refuses with a RootError, whatever the path", async () => {
        await forEachSeedAsync(async (rng) => {
            const path = rng.chance(0.3) ? mutate(rng, profilePath(rng)) : profilePath(rng);
            const id = rng.chance(0.9) ? "demo" : word(rng, 8);
            try {
                await writeProfileFile(root, id, path, new TextEncoder().encode("x"));
            } catch (err) {
                if (!(err instanceof RootError)) {
                    throw new Error(
                        `unexpected ${(err as Error)?.name}: ${(err as Error)?.message}`,
                        { cause: err }
                    );
                }
            }
            expect(await readdir(outside)).toEqual(["sentinel"]);
            expect(await readdir(base)).toEqual(["outside", "root"]);
        });
    });
});

/** A JSON-stat dataset, its sizes, categories and values often disagreeing. */
function jsonStat(rng: Rng): string {
    const ids = Array.from({ length: 1 + rng.int(4) }, () =>
        rng.chance(0.1) ? rng.pick([...PROTO_KEYS, "value"]) : word(rng, 6)
    );
    const sizeOf = (): unknown => rng.pick([1, 2, 3, 0, -1, 2.5, 1e6, "2", null]);
    const sizes = ids.map(() => (rng.chance(0.8) ? 1 + rng.int(3) : sizeOf()));
    const dimension = Object.fromEntries(
        ids.map((id, d) => {
            const n = typeof sizes[d] === "number" ? Math.min(Number(sizes[d]), 5) : 2;
            const codes = Array.from({ length: Math.max(0, n) }, (_, k) => `${word(rng, 4)}${k}`);
            const index = rng.chance(0.5)
                ? codes
                : Object.fromEntries(
                      codes.map((c, k) => [c, rng.chance(0.9) ? k : jsonValue(rng, 1)])
                  );
            const label = rng.chance(0.5)
                ? Object.fromEntries(codes.map((c) => [c, jsonValue(rng, 1)]))
                : undefined;
            return [id, rng.chance(0.9) ? { category: { index, label } } : jsonValue(rng, 2)];
        })
    );
    const cells = sizes.reduce<number>((a, b) => a * (typeof b === "number" ? b : 1), 1);
    const value = rng.chance(0.5)
        ? Array.from({ length: Math.min(Math.max(cells, 0), 50) + (rng.chance(0.2) ? 1 : 0) }, () =>
              jsonValue(rng, 0)
          )
        : Object.fromEntries(
              Array.from({ length: rng.int(10) }, () => [
                  rng.chance(0.8) ? String(rng.int(Math.max(cells, 1) + 2)) : word(rng, 4),
                  jsonValue(rng, 0),
              ])
          );
    const doc = { version: "2.0", class: "dataset", id: ids, size: sizes, dimension, value };
    return rng.chance(0.3) ? mutate(rng, JSON.stringify(doc)) : JSON.stringify(doc);
}

/** The JSON of an API: records at one of the places looked at, or anything else. */
function apiJson(rng: Rng): string {
    const records = Array.from({ length: rng.int(rng.chance(0.05) ? 2000 : 12) }, () =>
        rng.chance(0.9)
            ? Object.fromEntries(
                  Array.from({ length: rng.int(6) }, () => [
                      rng.chance(0.1) ? rng.pick(PROTO_KEYS) : word(rng, 8),
                      jsonValue(rng, 6),
                  ])
              )
            : jsonValue(rng, 2)
    );
    const key = rng.pick([
        "results",
        "records",
        "data",
        "lines",
        "observations",
        "items",
        word(rng),
    ]);
    const doc = rng.pick([
        records,
        { [key]: records, total: records.length },
        [{ page: 1 }, records],
    ]);
    let text = JSON.stringify(rng.chance(0.1) ? jsonValue(rng, 5) : doc);
    if (rng.chance(0.2)) text = text.replace(/\{"/, '{"__proto__":{"polluted":1},"');
    return rng.chance(0.2) ? mutate(rng, text) : text;
}

/** A table keeps its invariants: unique, safe column names, cells that are JSON scalars. */
function tableHolds(out: Table): void {
    expect(new Set(out.columns).size).toBe(out.columns.length);
    for (const c of out.columns) expect(["__proto__", "constructor", "prototype"]).not.toContain(c);
    for (const row of out.rows) {
        for (const [k, v] of row.cells) {
            expect(out.columns).toContain(k);
            expect(v === null || ["string", "number", "boolean"].includes(typeof v)).toBe(true);
            if (typeof v === "number") expect(Number.isFinite(v)).toBe(true);
        }
    }
}

describe("fuzz — the readers and steps of the profiles' sources", () => {
    it("readJsonTable reads JSON-stat and API JSON into a sound table, or refuses with a PrepareError", () => {
        forEachSeed((rng) => {
            const text = rng.chance(0.5) ? jsonStat(rng) : apiJson(rng);
            const out = settles(() => readJsonTable(text), PrepareError);
            if (out instanceof Error) return;
            tableHolds(out.table);
            const written = settles(() => writeCsv(out.table), PrepareError);
            if (!(written instanceof Error)) expect(typeof written).toBe("string");
        });
    });

    it("readTiffHeader never throws, and says only numbers and an EPSG code", () => {
        const magic = [
            [0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00],
            [0x4d, 0x4d, 0x00, 0x2a, 0x00, 0x00, 0x00, 0x08],
            [0x49, 0x49, 0x2b, 0x00, 0x08, 0x00, 0x00, 0x00, 0x10, 0, 0, 0, 0, 0, 0, 0],
        ];
        forEachSeed((rng) => {
            const head = bytes(rng, rng.chance(0.1) ? 70_000 : 4096);
            if (head.length > 16) head.set(rng.pick(magic));
            expect(settles(() => sniffFormat(head))).not.toBeInstanceOf(Error);
            const out = settles(() => readTiffHeader(head));
            if (out === null || out instanceof Error) return;
            expect(out.crs === null || /^EPSG:\d+$/.test(out.crs)).toBe(true);
            for (const n of [
                out.width,
                out.height,
                ...(out.bounds ?? []),
                ...(out.pixelSize ?? []),
            ])
                expect(n === null || Number.isFinite(n)).toBe(true);
            expect(out.overviews).toBeLessThan(32);
        });
    });

    it("filter, extract, pivot, simplify, clip and track return a table or refuse with a PrepareError", () => {
        forEachSeed((rng) => {
            const table = settles(
                () => (rng.chance(0.5) ? readGeoJson(geojson(rng)) : readCsv(csv(rng).text)),
                PrepareError
            );
            if (table instanceof Error) return;
            const name = (): string =>
                table.columns.length > 0 && rng.chance(0.8)
                    ? rng.pick(table.columns)
                    : word(rng, 8);
            const n = (): number => rng.pick([0, 1, -1, 2.5, 1e9, -1e9, 180, 90, rng.next() * 100]);
            const step = rng.int(6);
            const out = settles(
                (): Table | null => {
                    switch (step) {
                        case 0:
                            return filter(table, {
                                op: "filter",
                                column: name(),
                                ...rng.pick([
                                    { equals: word(rng) },
                                    { in: [word(rng), word(rng)] },
                                    { min: n(), max: n() },
                                    {},
                                ]),
                                ...(rng.chance(0.3) ? { not: true } : {}),
                            } as never).table;
                        case 1:
                            return extract(table, {
                                op: "extract",
                                column: name(),
                                ...rng.pick([
                                    { after: word(rng, 3) || "_" },
                                    { from: rng.int(5), length: rng.int(5) },
                                    {},
                                ]),
                                ...(rng.chance(0.3) ? { pad: 2 + rng.int(4) } : {}),
                                ...(rng.chance(0.3) ? { to: word(rng, 6) } : {}),
                            } as never);
                        case 2:
                            return pivot(table, {
                                op: "pivot",
                                index: name(),
                                columns: name(),
                                values: name(),
                                ...(rng.chance(0.5) ? { prefix: word(rng, 3) } : {}),
                            } as never).table;
                        case 3:
                            return simplify(table, {
                                op: "simplify",
                                tolerance: rng.pick([1, 30, 500, 10_000]),
                            }).table;
                        case 4:
                            return clip(table, { op: "clip", bbox: [n(), n(), n(), n()] } as never)
                                .table;
                        default:
                            return track(table, { op: "track", by: name(), order: name() }).table;
                    }
                },
                PrepareError,
                PrepareRefusal
            );
            if (out !== null && !(out instanceof Error)) tableHolds(out);
        });
    });

    it("refuses the giant inputs a small file can ask for, before building them", () => {
        // A cube of 10¹² cells, declared in a few bytes.
        const cube = JSON.stringify({
            class: "dataset",
            id: ["a", "b"],
            size: [1_000_000, 1_000_000],
            dimension: {},
            value: {},
        });
        expect((settles(() => readJsonTable(cube), PrepareError) as PrepareError).code).toBe(
            "too-many-cells"
        );
        // More vertices than a table may hold, every one the same array.
        const p = [1, 1];
        const line: Row = {
            cells: new Map(),
            geometry: { type: "LineString", coordinates: new Array(MAX_CELLS + 1).fill(p) },
        };
        const vertices = settles(
            () => simplify({ columns: [], rows: [line] }, { op: "simplify", tolerance: 30 }),
            PrepareError
        );
        expect((vertices as PrepareError).code).toBe("too-many-vertices");
        // A long table whose every row names a new column.
        const rows: Row[] = Array.from({ length: 100_000 }, (_, i) => ({
            cells: new Map<string, string | number>([
                ["g", "x"],
                ["c", `c${i}`],
                ["v", 1],
            ]),
            geometry: null,
        }));
        const wide = settles(
            () =>
                pivot(
                    { columns: ["g", "c", "v"], rows },
                    { op: "pivot", index: "g", columns: "c", values: "v" }
                ),
            PrepareError
        );
        expect((wide as PrepareError).code).toBe("too-many-columns");
        // Objects nested to the parser's limit, under results.
        const deep = `{"results":[${'{"a":'.repeat(60)}1${"}".repeat(60)}]}`;
        const flat = settles(() => readJsonTable(deep), PrepareError);
        expect(flat).not.toBeInstanceOf(Error);
    });
});
