/*!
 * @geoleaf-plugins/print — The name of the downloaded file
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/** Longest name, before its extension: 240 bytes at most in UTF-8, where a disk holds 255. */
const MAX_LENGTH = 80;

/** Names Windows keeps for its devices, whatever extension follows. */
const DEVICE_NAME = /^(con|prn|aux|nul|com\d|lpt\d)(?=\.|$)/i;

/**
 * Names the exported file after a title: letters, accents, spaces and apostrophes are kept, and
 * only what Windows, macOS or Linux refuses in a name is changed. `:`, `/`, `\` and `|` part two
 * words and become a dash; the other characters refused are dropped.
 *
 * @param title - The page's title, or the name the caller asked for.
 * @param extension - Without its dot.
 * @returns The file name; `carte` stands for a title that leaves nothing.
 * @example
 * exportFilename("Guyane : été 2026", "pdf"); // "Guyane - été 2026.pdf"
 */
export function exportFilename(title: string, extension: string): string {
    const name = title
        .normalize("NFC")
        .replace(/\s+/g, " ")
        .replace(/[:/\\|]+/g, "-")
        .slice(0, MAX_LENGTH)
        // Control and invisible characters, and the half of a character the cut left.
        .replace(/[\p{C}<>"?*]/gu, "")
        .replace(/^[\s.-]+|[\s.-]+$/g, "")
        .replace(DEVICE_NAME, "$1_");
    return `${name || "carte"}.${extension}`;
}
