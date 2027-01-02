/**
 * photo-bytes.test.ts — what a photo's file says beside its picture.
 *
 * Two promises: the type is read from the content, and the metadata is taken out without the
 * picture being touched. The files come from elsewhere, so the third part holds the reader
 * against containers that lie about their lengths.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { crc32 } from "node:zlib";
import { sniffImageType, stripMetadata } from "../types/photo-bytes.js";
import { compressToFit } from "../types/image-compress.js";
import {
    SECRET,
    bytesOf,
    exif,
    gif,
    jpeg,
    png,
    segment,
    text,
    webp,
} from "./helpers/photo-fixtures.js";

const EXIF_HEADER = bytesOf("Exif\0\0");
const file = (bytes: Uint8Array<ArrayBuffer>, type: string, name = "p"): File =>
    new File([bytes], name, { type, lastModified: 1234 });
const contentOf = async (f: File): Promise<Uint8Array> => new Uint8Array(await f.arrayBuffer());

afterEach(() => {
    vi.restoreAllMocks();
});

describe("compressToFit — le type est celui du contenu", () => {
    it("🛑 une page HTML déclarée image/png est refusée, avec le message de type", async () => {
        const page = file(
            new Uint8Array(bytesOf("<!doctype html><script>x</script>")),
            "image/png"
        );
        expect((await compressToFit(page, 5)).error).toBe("form.error.imageType");
    });

    it("🛑 le contenu d'un autre type admis part sous son vrai type", async () => {
        const out = await compressToFit(file(jpeg(), "image/png", "photo.png"), 5);
        expect(out.error).toBeNull();
        expect(out.file.type).toBe("image/jpeg");
        expect(out.file.name).toBe("photo.png");
    });

    it("reconnaît les quatre types admis, et rien d'autre", () => {
        expect([jpeg(), png(), webp(), gif()].map(sniffImageType)).toEqual([
            "image/jpeg",
            "image/png",
            "image/webp",
            "image/gif",
        ]);
        for (const other of ["", "%PDF-1.7", "RIFF1234WAVE", "<svg xmlns='x'/>", "\xff\xd8"]) {
            expect(sniffImageType(new Uint8Array(bytesOf(other))), other).toBeNull();
        }
    });
});

describe("compressToFit — les métadonnées restent sur l'appareil", () => {
    const withExif = jpeg(segment(0xe1, [...EXIF_HEADER, ...exif(1)]));

    it("🛑 sous la taille visée, un JPEG part sans son EXIF et sans être recompressé", async () => {
        const out = await compressToFit(file(withExif, "image/jpeg"), 5);
        expect(out).toMatchObject({ compressed: false, error: null });
        const sent = await contentOf(out.file);
        expect(text(sent)).not.toContain(SECRET);
        expect(sent).toEqual(jpeg());
        expect(out.file.lastModified).toBe(1234);
    });

    it("`keepMetadata` rend le fichier tel quel", async () => {
        const original = file(withExif, "image/jpeg");
        expect((await compressToFit(original, 5, { keepMetadata: true })).file).toBe(original);
    });

    it("un fichier sans métadonnées est rendu tel quel, sans copie", async () => {
        for (const [bytes, type] of [
            [jpeg(), "image/jpeg"],
            [png(), "image/png"],
            [webp(), "image/webp"],
            [gif(), "image/gif"],
        ] as const) {
            const original = file(bytes, type);
            expect((await compressToFit(original, 5)).file, type).toBe(original);
        }
    });

    it("un conteneur illisible que le canvas ne dessine pas part tel quel, et c'est dit", async () => {
        const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
        const create = document.createElement.bind(document);
        vi.spyOn(document, "createElement").mockImplementation((tag: string) => {
            const element = create(tag);
            if (element instanceof HTMLCanvasElement) element.getContext = () => null;
            return element;
        });
        const broken = file(new Uint8Array([0xff, 0xd8, 0xff, 0xe1, 0xff, 0xff]), "image/jpeg");
        const out = await compressToFit(broken, 5);
        expect(out).toEqual({ file: broken, compressed: false, error: null });
        expect(warn).toHaveBeenCalledTimes(1);
    });
});

describe("stripMetadata — JPEG", () => {
    const strip = (bytes: Uint8Array<ArrayBuffer>) => stripMetadata(bytes, "image/jpeg");

    it("retire EXIF, XMP, IPTC, segments de constructeur, index multi-images et commentaires", () => {
        const dirty = jpeg([
            ...segment(0xe1, [...EXIF_HEADER, ...exif(1)]),
            ...segment(0xe1, bytesOf(`http://ns.adobe.com/xap/1.0/\0${SECRET}`)),
            ...segment(0xed, bytesOf(`Photoshop 3.0\0${SECRET}`)),
            ...segment(0xe2, bytesOf(`MPF\0${SECRET}`)),
            ...segment(0xe5, bytesOf(SECRET)),
            // Content credentials (JUMBF), a JFIF extension's thumbnail, a maker's own APP0.
            ...segment(0xeb, bytesOf(`JP\0\x01jumb${SECRET}`)),
            ...segment(0xe0, bytesOf(`JFXX\0${SECRET}`)),
            ...segment(0xe0, bytesOf(`OLYM\0${SECRET}`)),
            ...segment(0xfe, bytesOf(SECRET)),
        ]);
        expect(strip(dirty)).toEqual(jpeg());
    });

    it("🛑 retire ce qui suit l'image : un second cliché porte sa propre position", () => {
        const second = jpeg(segment(0xe1, [...EXIF_HEADER, ...exif(1)]));
        expect(strip(jpeg([], [...second]))).toEqual(jpeg());
    });

    it.each([
        [6, false],
        [3, true],
        [8, true],
    ])("🛑 garde l'orientation %i, et elle seule (petit-boutiste : %s)", (turn, isLittle) => {
        const clean = strip(jpeg(segment(0xe1, [...EXIF_HEADER, ...exif(turn, isLittle)])));
        expect(clean).not.toBeNull();
        expect(text(clean as Uint8Array)).not.toContain(SECRET);
        const at = text(clean as Uint8Array).indexOf("Exif\0\0");
        expect(at).toBeGreaterThan(0);
        // The JFIF header stays first, and the block is read back by its own rules.
        expect(text(clean as Uint8Array).indexOf("JFIF")).toBeLessThan(at);
        const block = (clean as Uint8Array).subarray(at - 2, at + 6 + 26);
        expect([...block]).toEqual([
            ...[0, 34],
            ...EXIF_HEADER,
            ...[...bytesOf("MM"), 0, 42, 0, 0, 0, 8, 0, 1],
            ...[1, 0x12, 0, 3, 0, 0, 0, 1, 0, turn, 0, 0],
            ...[0, 0, 0, 0],
        ]);
        // Cleaned twice, it does not move.
        expect(strip(clean as Uint8Array<ArrayBuffer>)).toBe(clean);
    });

    it("garde une image coupée avant sa marque de fin", () => {
        const cut = jpeg().slice(0, -2);
        expect(strip(cut)).toBe(cut);
    });
});

describe("stripMetadata — PNG, WebP, GIF", () => {
    it("PNG : retire les blocs de texte, d'EXIF et de date, et ce qui suit la fin", () => {
        const dirty = png(
            [
                ["eXIf", exif(1)],
                ["tEXt", bytesOf(`Comment\0${SECRET}`)],
                ["iTXt", bytesOf(SECRET)],
                ["zTXt", bytesOf(SECRET)],
                ["tIME", [7, 230, 1, 1, 1, 1, 1]],
                ["caBX", bytesOf(`jumb${SECRET}`)],
            ],
            bytesOf(`<script>${SECRET}</script>`)
        );
        expect(stripMetadata(dirty, "image/png")).toEqual(png());
    });

    it("🛑 PNG tourné : garde l'orientation seule, sous une somme de contrôle juste", () => {
        const clean = stripMetadata(png([["eXIf", exif(6)]]), "image/png") as Uint8Array;
        expect(text(clean)).not.toContain(SECRET);
        const at = text(clean).indexOf("eXIf");
        expect([...clean.subarray(at - 4, at)]).toEqual([0, 0, 0, 26]);
        expect(clean[at + 4 + 19]).toBe(6);
        const sum = new DataView(clean.buffer).getUint32(at + 4 + 26);
        expect(sum).toBe(crc32(clean.subarray(at, at + 4 + 26)));
        expect(stripMetadata(clean as Uint8Array<ArrayBuffer>, "image/png")).toBe(clean);
    });

    it("PNG : garde ce qui dessine — transparence, couleurs, animation", () => {
        const drawn = ["tRNS", "gAMA", "iCCP", "pHYs", "acTL", "fcTL", "fdAT", "PLTE"];
        const sound = png(drawn.map((type) => [type, [1, 2]] as const));
        expect(stripMetadata(sound, "image/png")).toBe(sound);
    });

    it("WebP : retire EXIF et XMP, et cesse de les annoncer", () => {
        const dirty = webp(0x10 | 0x08 | 0x04, [
            ["EXIF", exif(1)],
            ["XMP ", bytesOf(SECRET)],
            ["C2PA", bytesOf(SECRET)],
            ["ABCD", bytesOf(SECRET)],
        ]);
        expect(stripMetadata(dirty, "image/webp")).toEqual(webp(0x10));
    });

    it("WebP tourné : garde l'orientation seule", () => {
        const clean = stripMetadata(webp(0x08, [["EXIF", exif(6)]]), "image/webp");
        expect(text(clean as Uint8Array)).not.toContain(SECRET);
        expect(text(clean as Uint8Array)).toContain("EXIF");
        expect((clean as Uint8Array)[20]).toBe(0x08);
    });

    it("GIF : retire commentaires et XMP, garde la boucle d'animation", () => {
        const secret = [SECRET.length, ...bytesOf(SECRET), 0];
        const loop = [0x21, 0xff, 11, ...bytesOf("NETSCAPE2.0"), 3, 1, 0, 0, 0];
        const dirty = gif([
            ...[0x21, 0xfe, ...secret],
            ...[0x21, 0xff, 11, ...bytesOf("XMP DataXMP"), ...secret],
            ...[0x21, 0xff, 11, ...bytesOf("C2PA_GIF\x01\0\0"), ...secret],
            ...loop,
        ]);
        expect(stripMetadata(dirty, "image/gif")).toEqual(gif(loop));
    });
});

describe("stripMetadata — un fichier coupé avant sa fin", () => {
    it.each([
        ["PNG sans IEND", "image/png", png([["tEXt", bytesOf(SECRET)]]).slice(0, -12), png(), 12],
        [
            "PNG coupé dans ses pixels",
            "image/png",
            png([["tEXt", bytesOf(SECRET)]]).slice(0, -18),
            png(),
            18,
        ],
        ["GIF sans octet final", "image/gif", gif([0x21, 0xfe, 1, 65, 0]).slice(0, -1), gif(), 1],
        [
            "GIF coupé dans son image",
            "image/gif",
            gif([0x21, 0xfe, 1, 65, 0]).slice(0, -3),
            gif(),
            3,
        ],
    ])("🛑 %s : nettoyé quand même", (_case, type, cut, whole, missing) => {
        expect(stripMetadata(cut, type)).toEqual(whole.slice(0, -missing));
    });

    it("🛑 WebP coupé dans ses pixels : nettoyé quand même", () => {
        const cut = webp(0x10).slice(0, -2);
        const clean = stripMetadata(cut, "image/webp") as Uint8Array;
        expect(clean.subarray(8)).toEqual(cut.subarray(8));
    });
});

describe("compressToFit — seul un JPEG passe par le canvas pour ses métadonnées", () => {
    it.each([
        ["image/png", png().slice(0, 20)],
        ["image/gif", gif().slice(0, 15)],
        ["image/webp", webp().slice(0, 20)],
    ])(
        "🛑 %s impossible à suivre : il part tel quel, sans perdre sa transparence",
        async (type, bytes) => {
            const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
            const create = vi.spyOn(document, "createElement");
            const broken = file(bytes, type);
            expect(await compressToFit(broken, 5)).toEqual({
                file: broken,
                compressed: false,
                error: null,
            });
            expect(create).not.toHaveBeenCalled();
            expect(warn).toHaveBeenCalledTimes(1);
        }
    );
});

describe("stripMetadata — un fichier qui ment sur ses longueurs", () => {
    const sound: Array<[string, Uint8Array<ArrayBuffer>]> = [
        ["image/jpeg", jpeg(segment(0xe1, [...EXIF_HEADER, ...exif(6, true)]))],
        ["image/png", png([["tEXt", bytesOf(SECRET)]])],
        ["image/webp", webp(0x08, [["EXIF", exif(6)]])],
        ["image/gif", gif([0x21, 0xfe, 1, 65, 0])],
    ];

    it("coupé n'importe où, il ne jette pas et ne rend jamais plus qu'il n'a reçu", () => {
        for (const [type, bytes] of sound) {
            for (let cut = 0; cut < bytes.length; cut++) {
                const out = stripMetadata(bytes.slice(0, cut), type);
                expect(out?.length ?? 0, `${type} @${cut}`).toBeLessThanOrEqual(cut);
            }
        }
    });

    it("chaque octet poussé à 0xff ou à 0 : il finit, et rend un résultat ou `null`", () => {
        for (const [type, bytes] of sound) {
            for (let at = 0; at < bytes.length; at++) {
                for (const value of [0, 0xff]) {
                    const bent = bytes.slice();
                    bent[at] = value;
                    expect(() => stripMetadata(bent, type), `${type} @${at}`).not.toThrow();
                }
            }
        }
    });

    it("un type inconnu, un fichier vide : `null`", () => {
        expect(stripMetadata(jpeg(), "image/tiff")).toBeNull();
        expect(stripMetadata(new Uint8Array(0), "image/gif")).toBeNull();
    });

    it("témoin : les fichiers de ce test, entiers, sont lus", () => {
        for (const [type, bytes] of sound) expect(stripMetadata(bytes, type), type).not.toBeNull();
    });
});
