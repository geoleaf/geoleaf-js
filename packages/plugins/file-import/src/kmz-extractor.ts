/*!
 * GeoLeaf File Import Plugin — KMZ Extractor
 * Decompresses KMZ (zipped KML) and extracts the inner .kml file.
 *
 * Uses fflate for ZIP decompression (lightweight, no Node.js deps).
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import { unzipSync } from "fflate";
import { errorMessage } from "@geoleaf/host-runtime";
import type { ConvertResult } from "./converters/i-converter.js";
import { boundedIssues } from "./converters/issues.js";
import { decodeText } from "./decode-text.js";

/** Maximum total decompressed size (50 MB) — zip-bomb protection. */
const MAX_DECOMPRESSED_BYTES = 50 * 1024 * 1024;

/**
 * Maximum COMPRESSED size of one deflated `.kml` entry (5 MB). The declared decompressed size is
 * the archive's word: an entry that under-declares it has its output cut to the declaration, but
 * its whole stream is still walked — up to 1032 times its compressed size. The compressed size is
 * the only figure that bounds that work. A stored entry opens into its own size: it is left to
 * the two guards below.
 */
const MAX_COMPRESSED_ENTRY_BYTES = 5 * 1024 * 1024;

/**
 * Extract the KML content string from a KMZ (ZIP) buffer: the first `.kml` entry of the archive,
 * the only one opened.
 * @param data - The raw KMZ file as a Uint8Array.
 * @returns The KML string content, or null when there is no .kml entry, when it is too large or when the
 *   archive cannot be read, and what there is to say.
 */
export function extractKmlFromKmz(
    data: Uint8Array
): { kml: string | null } & Pick<ConvertResult, "warnings" | "issues"> {
    const warnings = boundedIssues();
    const tooLarge = { max: MAX_DECOMPRESSED_BYTES / 1024 / 1024 };

    try {
        // Zip-bomb guard, FIRST line: fflate reads each entry's declared decompressed
        // size from the central directory BEFORE inflating it, so we refuse to inflate
        // once the declared total across all entries exceeds the cap — the bomb never
        // lands in memory. We also only inflate the FIRST `.kml` entry, the one that is
        // read: opening them all let many entries point at one stream, each within its own
        // limits, and add up their cost.
        //
        // `originalSize` lives inside the archive and is therefore attacker-controlled,
        // so this is a gate, not a proof — see the post-inflate check below.
        let declaredTotal = 0;
        let bombDetected = false;
        let kmlEntry: string | null = null;

        // Shape annotated at the boundary rather than inferred. `fflate` exposes its
        // types through a conditional `exports` map (`.` / `./node` / `./browser`),
        // and the ESLint type-aware project service does not always resolve that the
        // way `tsc -p` does — it then sees an `error` type and every downstream use
        // trips no-unsafe-*. `Unzipped` IS `Record<string, Uint8Array>`, so this
        // states the real contract instead of widening it: no type safety is lost,
        // and the resolution quirk stops leaking into three unrelated diagnostics.
        const files: Record<string, Uint8Array> = unzipSync(data, {
            filter: (file) => {
                declaredTotal += file.originalSize;
                if (declaredTotal > MAX_DECOMPRESSED_BYTES) {
                    bombDetected = true;
                    return false;
                }
                if (kmlEntry !== null || !file.name.toLowerCase().endsWith(".kml")) return false;
                if (file.compression !== 0 && file.size > MAX_COMPRESSED_ENTRY_BYTES) {
                    bombDetected = true;
                    return false;
                }
                kmlEntry = file.name;
                return true;
            },
        });

        if (bombDetected) {
            warnings.push("kmzTooLarge", tooLarge);
            return { kml: null, ...warnings.list() };
        }

        // Zip-bomb guard, SECOND line: sum the bytes we ACTUALLY inflated (real, not the
        // archive's claim). Catches an entry that under-reports its `originalSize` to
        // slip past the declared-size gate above.
        let actualTotal = 0;
        for (const content of Object.values(files)) {
            actualTotal += content.length;
            if (actualTotal > MAX_DECOMPRESSED_BYTES) {
                warnings.push("kmzTooLarge", tooLarge);
                return { kml: null, ...warnings.list() };
            }
        }

        if (kmlEntry === null) {
            warnings.push("kmzNoKml");
            return { kml: null, ...warnings.list() };
        }

        const { text: kml, assumed } = decodeText(files[kmlEntry] ?? new Uint8Array());
        if (assumed !== null) warnings.push("encoding", { encoding: assumed });
        return { kml, ...warnings.list() };
    } catch (err) {
        warnings.push("kmz", { detail: errorMessage(err) });
        return { kml: null, ...warnings.list() };
    }
}
