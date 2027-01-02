/**
 * @file deploy-secrets-opened-files.guard.test.ts
 * @description Guard test — the secret gate of the deliverables reads inside an archive, a PDF
 * and a tile, and SAYS what it does not read.
 *
 * Why this guard exists
 * ------------------------------------------------------------------------------------
 * `verify-deploy-no-secrets.cjs` skipped `.zip`, `.pdf` and `.pbf` by extension: a key in a
 * profile's downloadable archive left under a green gate. No deliverable of the repository holds
 * one of those files today, so nothing but a forged one can show that they are read.
 *
 * The real gate runs here, as a process, on a forged `deploy/`: a reader tested alone proves
 * nothing of a gate that would no longer call it.
 *
 * 🛑 Every credential below is FORGED and assembled from fragments: whole, it would be a
 * secret-shaped literal in a tracked file.
 */

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import zlib from "node:zlib";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
const GATE = path.join(ROOT, "scripts", "verify-deploy-no-secrets.cjs");

interface Limits {
    bytes: number;
    entries: number;
    depth: number;
    ms: number;
}
const { LIMITS, readableParts } = createRequire(import.meta.url)(
    path.join(ROOT, "scripts", "lib", "readable-parts.cjs")
) as {
    LIMITS: Limits;
    readableParts(bytes: Buffer, name: string, limits?: Limits): Iterable<{ why?: string }>;
};

/** A forged token, 40 characters: its length byte is `(`. */
const TOKEN = "gh" + "p_" + "0".repeat(36);
/** A forged token of 65 characters: its length byte is the letter `A`. */
const LETTER_LENGTH = "ey" + "JFAUXFAUX0." + "F".repeat(20) + "." + "0".repeat(31);
const PASSWORD = "FAUX" + "-TEMOIN-" + "0000";

interface ZipOptions {
    method?: number;
    flags?: number;
}

/** A zip archive, written by hand: one that is encrypted or damaged has no writer. */
function zip(entries: Record<string, Buffer | string>, { method = 8, flags = 0 }: ZipOptions = {}) {
    const files: Buffer[] = [];
    const lines: Buffer[] = [];
    let at = 0;
    for (const [name, content] of Object.entries(entries)) {
        const data = method === 0 ? Buffer.from(content) : zlib.deflateRawSync(content);
        const local = Buffer.alloc(30);
        local.writeUInt32LE(0x04034b50, 0);
        local.writeUInt16LE(name.length, 26);
        const line = Buffer.alloc(46);
        line.writeUInt32LE(0x02014b50, 0);
        line.writeUInt16LE(flags, 8);
        line.writeUInt16LE(method, 10);
        line.writeUInt32LE(data.length, 20);
        line.writeUInt16LE(name.length, 28);
        line.writeUInt32LE(at, 42);
        files.push(local, Buffer.from(name), data);
        lines.push(line, Buffer.from(name));
        at += local.length + name.length + data.length;
    }
    const end = Buffer.alloc(22);
    end.writeUInt32LE(0x06054b50, 0);
    end.writeUInt16LE(Object.keys(entries).length, 10);
    end.writeUInt32LE(at, 16);
    return Buffer.concat([...files, ...lines, end]);
}

/** A PDF of one deflated page content. */
function pdf(content: string, { filter = "/FlateDecode", trailer = "" } = {}) {
    const data = zlib.deflateSync(content);
    return Buffer.concat([
        Buffer.from(
            `%PDF-1.4\n1 0 obj\n<</Length ${data.length}/Filter ${filter}>>\nstream\n`,
            "latin1"
        ),
        data,
        Buffer.from(`\nendstream\nendobj\ntrailer <<${trailer}>>\n%%EOF\n`, "latin1"),
    ]);
}

/** The same line as an office suite writes it: glyph numbers, and the table that reads them. */
function glyphPdf(text: string) {
    const number = (i: number) => (i + 3).toString(16).padStart(4, "0");
    const letters = [...new Set(text)];
    const table = letters
        .map((l, i) => `<${number(i)}> <00${l.charCodeAt(0).toString(16)}>`)
        .join("\n");
    const line = [...text].map((l) => `<${number(letters.indexOf(l))}> Tj 5 0 Td`).join(" ");
    return Buffer.concat([
        pdf(`BT ${line} ET`),
        pdf(`${letters.length} beginbfchar\n${table}\nendbfchar`, {
            trailer: "/Encoding /Identity-H",
        }),
    ]);
}

/** A length-delimited protobuf field. */
const field = (n: number, value: Buffer | string) => {
    const bytes = Buffer.from(value);
    const size =
        bytes.length < 0x80 ? [bytes.length] : [(bytes.length & 0x7f) | 0x80, bytes.length >> 7];
    return Buffer.concat([Buffer.from([n * 8 + 2, ...size]), bytes]);
};
/** A vector tile of one feature carrying one attribute. */
const tile = (key: string, value: string) =>
    field(
        3,
        Buffer.concat([
            field(1, "sites"),
            field(2, field(2, Buffer.from([0, 0]))),
            field(3, key),
            field(4, field(1, value)),
        ])
    );

let deploy: string;
beforeEach(() => {
    deploy = fs.mkdtempSync(path.join(os.tmpdir(), "geoleaf-secrets-"));
    write("index.html", "<!doctype html><title>carte</title>");
});
afterEach(() => fs.rmSync(deploy, { recursive: true, force: true }));

function write(name: string, content: Buffer | string) {
    const file = path.join(deploy, "deploy-forged", name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content);
}

function gate() {
    const run = spawnSync(process.execPath, [GATE, deploy], { encoding: "utf-8" });
    return { code: run.status, said: `${run.stdout}${run.stderr}` };
}

/** Each case: the file, its content, and the path the gate must print. */
const HOLDING: ReadonlyArray<[string, string, () => Buffer, string]> = [
    ["a deflated zip entry", "d/a.zip", () => zip({ "n/lisez.txt": TOKEN }), "a.zip!n/lisez.txt"],
    [
        "a stored zip entry",
        "d/a.zip",
        () => zip({ "x.json": `{"pass${"word"}":"${PASSWORD}"}` }, { method: 0 }),
        "a.zip!x.json",
    ],
    [
        "an archive inside an archive",
        "d/a.zip",
        () => zip({ "b.zip": zip({ "c.txt": TOKEN }) }),
        "a.zip!b.zip!c.txt",
    ],
    [
        "a zip under another extension",
        "d/a.xlsx",
        () => zip({ "xl/s.xml": TOKEN }),
        "a.xlsx!xl/s.xml",
    ],
    ["a PDF's deflated content", "d/a.pdf", () => pdf(`BT (${TOKEN}) Tj ET`), "a.pdf!flux@"],
    [
        "a PDF line cut by its kerning",
        "d/a.pdf",
        () => pdf(`BT [(${TOKEN.slice(0, 20)}) -20 (${TOKEN.slice(20)})] TJ ET`),
        "a.pdf!flux@",
    ],
    ["a PDF line of glyph numbers", "d/a.pdf", () => glyphPdf(TOKEN), "a.pdf!texte"],
    [
        "a PDF title, outside any stream",
        "d/a.pdf",
        () => pdf("BT ET", { trailer: `/Title (${TOKEN})` }),
        "a.pdf",
    ],
    ["a tile whose length byte is a letter", "d/1.pbf", () => tile("nom", LETTER_LENGTH), "1.pbf"],
    [
        "a tile's attribute, name and value kept apart",
        "d/1.pbf",
        () => tile("pass" + "word", PASSWORD),
        "1.pbf",
    ],
    ["a gzipped tile", "d/1.pbf", () => zlib.gzipSync(tile("nom", TOKEN)), "1.pbf"],
];

/** Each case: a file the gate claims to read and could not. */
const UNREAD: ReadonlyArray<[string, string, () => Buffer, RegExp]> = [
    ["an encrypted zip", "d/a.zip", () => zip({ "x.txt": "x" }, { flags: 1 }), /chiffrée/],
    ["a truncated zip", "d/a.zip", () => zip({ "x.txt": "x" }).subarray(0, 40), /répertoire/],
    ["an unknown method", "d/a.zip", () => zip({ "x.txt": "x" }, { method: 99 }), /méthode/],
    [
        "a zip that opens past the bound",
        "d/a.zip",
        () => zip({ "x.txt": Buffer.alloc(257 * 1024 * 1024) }),
        /au-delà de 256 Mo/,
    ],
    ["an encrypted PDF", "d/a.pdf", () => pdf("x", { trailer: "/Encrypt 9 0 R" }), /chiffré/],
    ["an unread PDF filter", "d/a.pdf", () => pdf("x", { filter: "/LZWDecode" }), /filtre/],
    ["a tile that is no message", "d/1.pbf", () => Buffer.from([0xff, 0xff]), /protobuf/],
];

describe("the secret gate of the deliverables opens what holds text", () => {
    it.each(HOLDING)("🔴 a secret in %s", (_what, name, content, printed) => {
        write(name, content());
        const { code, said } = gate();
        expect(said).toContain("DNS-01");
        expect(said).toContain(printed);
        expect(code).toBe(1);
        // The gate names the defect, it does not copy the value into a kept log.
        for (const value of [TOKEN, LETTER_LENGTH, PASSWORD]) expect(said).not.toContain(value);
    });

    it("🔴 an environment file and the workstation bootstrap, inside an archive", () => {
        write("d/a.zip", zip({ "conf/.env": "A=1", "connector.local.js": "//" }));
        const { code, said } = gate();
        expect(said).toContain("DNS-03");
        expect(said).toContain("DNS-02");
        expect(code).toBe(1);
    });

    it.each(UNREAD)("🔴 %s is a defect, not a silence", (_what, name, content, why) => {
        write(name, content());
        const { code, said } = gate();
        expect(said).toContain("DNS-07");
        expect(said).toMatch(why);
        expect(code).toBe(1);
    });

    it("the same files without a secret pass", () => {
        write("d/a.zip", zip({ "lisez.txt": "Données ouvertes", "d/": "" }));
        write("d/a.pdf", pdf("BT (Notice) Tj ET"));
        write("d/1.pbf", tile("nom", "Fort Diamant"));
        write("d/vide.pbf", Buffer.alloc(0));
        write("d/codes.csv", "PK,nom\n1,Kourou\n");
        const { code, said } = gate();
        expect(said).toContain("✔ DEPLOY-SECRETS");
        expect(code).toBe(0);
    });

    it.each([
        [
            "an environment variable pasted in a notice",
            `Lancer avec DB_PASS${"WORD"}=${PASSWORD} .`,
        ],
        ["a line of settings", `[base]\r\ndb_pass${"word"} = ${PASSWORD}\r\n`],
        ["a YAML line", `service:\n  api_k${"ey"}: ${PASSWORD}\n`],
    ])("🔴 %s, without quotes", (_what, content) => {
        write("d/lisez.txt", content);
        const { code, said } = gate();
        expect(said).toContain("DNS-01 deploy-forged/d/lisez.txt");
        expect(said).not.toContain(PASSWORD);
        expect(code).toBe(1);
    });

    it("🔴 a symbolic link, whose target a server would serve", () => {
        const target = path.join(deploy, "ailleurs.txt");
        fs.writeFileSync(target, "x");
        write("d/lisez.txt", "x");
        fs.symlinkSync(target, path.join(deploy, "deploy-forged", "d", "lien.txt"));
        const { code, said } = gate();
        expect(said).toContain("DNS-07 deploy-forged/d/lien.txt");
        expect(code).toBe(1);
    });

    it("names the files it does not read", () => {
        write("d/vue.png", Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 0]));
        write("d/fond.pmtiles", Buffer.from("PMTiles\x03"));
        const { code, said } = gate();
        expect(said).toMatch(/vue\.png/);
        expect(said).toMatch(/fond\.pmtiles/);
        expect(code).toBe(0);
    });

    it("🔴 every other bound, reached, is said", () => {
        const nested = zip({ "b.zip": zip({ "c.zip": zip({ "d.txt": "x" }) }) });
        const why = (bytes: Buffer, limits: Partial<Limits>) =>
            [...readableParts(bytes, "a.zip", { ...LIMITS, ...limits })].flatMap(
                (part) => part.why ?? []
            );
        expect(why(nested, {})).toEqual([]);
        expect(why(nested, { depth: 2 })).toEqual(["plus de 2 ouvertures imbriquées"]);
        expect(why(zip({ a: "1", b: "2" }), { entries: 1 })).toEqual(["plus de 1 entrées"]);
        expect(why(nested, { ms: -1 })).toEqual([expect.stringContaining("arrêtée après")]);
    });
});
