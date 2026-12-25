// @vitest-environment node
//
// kmz-extractor is pure ZIP + TextDecoder logic (no DOM). It runs under the
// `node` environment because fflate's zipSync/strToU8 mis-encode binary under
// happy-dom (a test-env artifact — fflate works correctly in node and in real
// browsers; the full KMZ→File path is validated in e2e/15-file-import.spec.js).
import { describe, it, expect } from "vitest";
import { zipSync, strToU8 } from "fflate";
import { extractKmlFromKmz } from "../kmz-extractor.js";

const KML = `<?xml version="1.0"?><kml xmlns="http://www.opengis.net/kml/2.2"><Document><Placemark><name>A</name><Point><coordinates>2,48,0</coordinates></Point></Placemark></Document></kml>`;

// ── Forged over-declaring archive ────────────────────────────────────────────
//
// The zip-bomb test below needs an archive that CLAIMS to be huge while carrying almost
// nothing. Both guards in kmz-extractor.ts push the SAME warning string, so a genuinely
// oversized archive satisfies the assertion through EITHER of them — which is how the
// previous version of this test managed to prove nothing:
//
//   Measured 30/07/2026 — with the declared-size guard deleted outright, the old fixture
//   (a real 60 MB of zeros through zipSync) still passed. The payload got inflated, the
//   post-inflate guard caught it, same message, green. The test could not fail for the
//   reason it is named after, and paid ~6 s of real deflate to do it — 10.5 s under
//   istanbul instrumentation, which is what finally broke the CI coverage gate.
//
// With a tiny payload, `actualTotal` can never cross the cap, so the warning can only come
// from the declared-size gate. Remove that gate and the test goes red, as it should.
//
// fflate 0.8.3 reads the declared size from the CENTRAL DIRECTORY record at offset +24
// (`zh()` → `b4(d, b + 24)`). 0xFFFFFFFF is reserved — it sends fflate hunting for a ZIP64
// extra field — so the forged value must stay below it.
const CDIR_UNCOMPRESSED_SIZE_OFFSET = 24;

/** Offset of the single central-directory record ("PK\x01\x02"), or throw. */
function centralDirectoryOffset(zip: Uint8Array): number {
    const hits: number[] = [];
    for (let i = 0; i + 4 <= zip.length; i++) {
        if (zip[i] === 0x50 && zip[i + 1] === 0x4b && zip[i + 2] === 0x01 && zip[i + 3] === 0x02) {
            hits.push(i);
        }
    }
    // One entry in, one record out. Any other count means the archive layout is not what
    // this forge assumes, and patching a guessed offset would yield a fixture that silently
    // tests nothing — the exact failure mode this rewrite exists to remove. Fail loudly.
    if (hits.length !== 1) {
        throw new Error(`forge: expected exactly 1 central-directory record, found ${hits.length}`);
    }
    return hits[0];
}

/** A valid tiny KMZ whose central directory declares `declaredBytes` uncompressed. */
function kmzDeclaringSize(declaredBytes: number): Uint8Array {
    // The claim must stay PLAUSIBLE: deflate cannot expand beyond 1032:1, and the unzip library
    // refuses an entry declaring more than that by itself — the archive would never reach the
    // guard under test. So the entry carries incompressible bytes, enough for the claimed size
    // to be a ratio deflate could produce.
    const payload = new Uint8Array(Math.ceil(declaredBytes / 1000));
    let seed = 0x2545f491;
    for (let i = 0; i < payload.length; i++) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        payload[i] = seed >>> 24;
    }
    const zip = zipSync({ "doc.kml": payload });
    const at = centralDirectoryOffset(zip) + CDIR_UNCOMPRESSED_SIZE_OFFSET;
    zip[at] = declaredBytes & 0xff;
    zip[at + 1] = (declaredBytes >>> 8) & 0xff;
    zip[at + 2] = (declaredBytes >>> 16) & 0xff;
    zip[at + 3] = (declaredBytes >>> 24) & 0xff;
    return zip;
}

// ── Forged UNDER-declaring archive ───────────────────────────────────────────
//
// The mirror of the forge above, and the only way to reach the SECOND guard. That guard sums the
// bytes actually inflated, and it exists for one attacker move: an entry that under-reports its
// `originalSize` to slip past the declared-size gate. No honest archive produces that case, so it
// cannot be built by writing a big file — it has to be forged.
//
// The payload is STORED (`level: 0`) rather than deflated, and that choice is what makes the case
// affordable. Measured: 103 ms to build and 23 ms to inflate, against the ~6 s of real deflate
// that the over-declaring fixture used to cost before it was forged. A guard nobody can afford to
// test is a guard nobody tests.

/** A KMZ carrying `realBytes` of stored payload while its directory declares only 1 KiB. */
function kmzUnderDeclaring(realBytes: number): Uint8Array {
    const payload = new Uint8Array(realBytes);
    payload.fill(0x41); // 'A' — content is irrelevant, only its LENGTH is under test
    const zip = zipSync({ "doc.kml": payload }, { level: 0 });
    const at = centralDirectoryOffset(zip) + CDIR_UNCOMPRESSED_SIZE_OFFSET;
    const declared = 1024;
    zip[at] = declared & 0xff;
    zip[at + 1] = (declared >>> 8) & 0xff;
    zip[at + 2] = (declared >>> 16) & 0xff;
    zip[at + 3] = (declared >>> 24) & 0xff;
    return zip;
}

describe("kmz-extractor", () => {
    it("extracts the inner .kml from a KMZ (doc.kml) archive", () => {
        const kmz = zipSync({ "doc.kml": strToU8(KML) });
        const { kml, warnings } = extractKmlFromKmz(kmz);
        expect(kml).toContain("<Placemark>");
        expect(kml).toContain("coordinates");
        expect(warnings).toEqual([]);
    });

    it("finds a .kml entry regardless of name/case and subfolder", () => {
        const kmz = zipSync({ "layers/Track.KML": strToU8(KML) });
        const { kml } = extractKmlFromKmz(kmz);
        expect(kml).toContain("<Point>");
    });

    it("warns when the archive contains no .kml entry", () => {
        const kmz = zipSync({ "readme.txt": strToU8("not a kml") });
        const { kml, warnings } = extractKmlFromKmz(kmz);
        expect(kml).toBeNull();
        expect(warnings.some((w) => w.includes("No .kml"))).toBe(true);
    });

    it("warns on a corrupt / non-zip buffer (decompression error)", () => {
        const garbage = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]);
        const { kml, warnings } = extractKmlFromKmz(garbage);
        expect(kml).toBeNull();
        expect(warnings.some((w) => w.includes("decompression error"))).toBe(true);
    });

    it("rejects a zip bomb by DECLARED size, before inflating it", () => {
        // The archive carries some sixty kilobytes but CLAIMS 60 MB, above the 50 MB cap.
        // Only the declared-size gate can refuse this one — there is nothing here large
        // enough for the post-inflate guard to catch — so a pass here is proof the archive
        // was refused on its header alone, without ever being inflated.
        const kmz = kmzDeclaringSize(60 * 1024 * 1024);
        expect(kmz.length).toBeLessThan(128 * 1024); // the point: no 60 MB anywhere

        const { kml, warnings } = extractKmlFromKmz(kmz);
        expect(kml).toBeNull();
        expect(warnings.some((w) => w.includes("maximum decompressed size"))).toBe(true);
    });

    it("rejects a deflated .kml entry by its COMPRESSED size, whatever it declares", () => {
        // Six megabytes that deflate cannot shrink: the entry is honest and under both size
        // guards, so only the compressed-size ceiling can refuse it. That ceiling is what bounds
        // the work of an entry that under-declares what it opens into.
        const payload = new Uint8Array(6 * 1024 * 1024);
        let seed = 0x2545f491;
        for (let i = 0; i < payload.length; i++) {
            seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
            payload[i] = seed >>> 24;
        }
        const kmz = zipSync({ "doc.kml": payload }, { level: 1 });
        const { kml, warnings } = extractKmlFromKmz(kmz);
        expect(kml).toBeNull();
        expect(warnings.some((w) => w.includes("maximum decompressed size"))).toBe(true);
    });

    it("still reads a stored .kml entry larger than that ceiling", () => {
        const body = strToU8(KML + " ".repeat(6 * 1024 * 1024));
        const { kml, warnings } = extractKmlFromKmz(zipSync({ "doc.kml": body }, { level: 0 }));
        expect(kml).toContain("<Placemark>");
        expect(warnings).toEqual([]);
    });

    it("rejects a zip bomb that UNDER-declares its size, after inflating it", () => {
        // The archive tells the truth to nobody: its directory claims 1 KiB, its payload is just
        // over the 50 MB cap. The declared-size gate therefore lets it through — which is the
        // point. Only the post-inflate sum can refuse it.
        const kmz = kmzUnderDeclaring(50 * 1024 * 1024 + 4096);

        const { kml, warnings } = extractKmlFromKmz(kmz);
        expect(kml).toBeNull();
        expect(warnings.some((w) => w.includes("maximum decompressed size"))).toBe(true);
    });

    it("accepts an under-declaring archive that stays UNDER the cap", () => {
        // The counter-case, and it is what makes the test above mean something. Both guards emit
        // the SAME warning string, so a fixture that trips either one satisfies the assertion —
        // that is exactly how the over-declaring test managed to prove nothing for months. Here
        // the directory lies in the same way, but the payload is small: nothing should be refused.
        // If this one ever goes red, the post-inflate guard has started rejecting honest archives.
        const kmz = kmzUnderDeclaring(64 * 1024);

        const { kml, warnings } = extractKmlFromKmz(kmz);
        expect(
            kml,
            "a small archive was refused — the cap is being applied to the wrong value"
        ).not.toBeNull();
        expect(warnings.some((w) => w.includes("maximum decompressed size"))).toBe(false);
    });

    it("ignores non-kml entries when locating the KML", () => {
        const kmz = zipSync({
            "images/logo.png": strToU8("not really a png but irrelevant"),
            "doc.kml": strToU8(KML),
        });
        const { kml, warnings } = extractKmlFromKmz(kmz);
        expect(kml).toContain("<Placemark>");
        expect(warnings).toEqual([]);
    });
});

describe("an archive holding several .kml entries", () => {
    it("opens the first one and leaves the others closed", () => {
        // The second entry is broken: opening it would fail the whole archive.
        const zip = zipSync({ "doc.kml": strToU8(KML), "other.kml": strToU8(KML.repeat(4)) });
        const names = new TextDecoder("latin1").decode(zip);
        const body = names.indexOf("other.kml") + "other.kml".length;
        zip.fill(0xff, body, body + 20);

        const { kml, warnings } = extractKmlFromKmz(zip);

        expect(warnings).toEqual([]);
        expect(kml).toBe(KML);
    });
});
