/*!
 * @geoleaf-plugins/studio — turning a QGIS style file into a style of the profile
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * A `.qml` — dropped, or kept with the profile beside a layer's styles — is read only when the
 * user asks for it, never when the profile opens. Its size is checked before any byte is read;
 * then it is decoded, read (`domain/qml-read.ts`), converted (`domain/qml-style.ts`), and the
 * style is checked against the profile's style schema before anything is written: the studio
 * writes no style the map cannot read. What the conversion lost comes back as notices, one per
 * loss, its QGIS name a value of the notice, never markup.
 * Nothing here touches the browser: the XML parser and the validators are handed in.
 */

import type { JsonObject } from "../domain/json.js";
import { MAX_QML_CHARS, type XmlParse, readQml } from "../domain/qml-read.js";
import { convertQml } from "../domain/qml-style.js";
import type { DroppedFile, Notice } from "./import.js";
import type { Validators } from "./validate.js";

/** A converted style, ready to write; or why it was refused. */
type QmlImport =
    | { readonly ok: true; readonly content: JsonObject; readonly notices: readonly Notice[] }
    | { readonly ok: false; readonly reason: Notice };

/** Longest id derived from a file name, leaving room for a suffix. */
const MAX_DERIVED = 48;

/**
 * Reads, converts and checks a QGIS style file. A failed read of the bytes is not caught: its
 * rejection reaches the caller.
 *
 * @param file - The file; its bytes are read only once its size passed.
 * @param parse - The XML parser.
 * @param validators - The compiled profile validators; the `style` one checks the result.
 * @returns The content of the style file and the losses; or the refusal.
 */
export async function importQml(
    file: DroppedFile,
    parse: XmlParse,
    validators: Validators
): Promise<QmlImport> {
    if (file.size > MAX_QML_CHARS) return refused("studio.qml.tooLarge");
    // A failed read rejects: the caller reports it as such, not as a file that is not text.
    const bytes = await file.read();
    let text: string;
    try {
        text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch {
        return refused("studio.qml.badText");
    }
    const read = readQml(text, parse);
    if (!read.ok) return refused(read.reason);
    const { file: content, lost } = convertQml(read.doc);
    const validate = validators["style"];
    if (!validate || !validate(content)) return refused("studio.qml.invalid");
    const notices = lost.map((l): Notice =>
        l.detail ? { key: l.key, params: { detail: l.detail } } : { key: l.key }
    );
    return { ok: true, content, notices };
}

/**
 * The identifier of an imported style, derived from its file name: lower case, other characters
 * as `_`, and `_qgis`, then `_qgis_2`… when it is taken — a style the layer has keeps its name.
 *
 * @param fileName - The name of the `.qml`.
 * @param isFree - Whether an identifier is still free on the layer.
 * @returns A free identifier, or `null` when none could be found.
 * @example
 * styleIdFor("Défaut.qml", () => true);          // "d_faut"
 * styleIdFor("defaut.qml", (id) => id !== "defaut"); // "defaut_qgis"
 */
export function styleIdFor(fileName: string, isFree: (id: string) => boolean): string | null {
    const stem = fileName.replace(/\.qml$/i, "").toLowerCase();
    const base =
        stem
            .replace(/[^a-z0-9_-]/g, "_")
            .replace(/^[_-]+/, "")
            .slice(0, MAX_DERIVED) || "qgis";
    const candidates = [base, `${base}_qgis`];
    for (let n = 2; n < 100; n += 1) candidates.push(`${base}_qgis_${n}`);
    return candidates.find(isFree) ?? null;
}

function refused(key: string): QmlImport {
    return { ok: false, reason: { key } };
}
