/**
 * What a plugin's label keys resolve to in one language, as the page merges them: the plugin's own
 * table, and the words it shares (`lang/shared-words.ts`), written in the core or in that table.
 *
 * Read as text: a plugin's test program never compiles the core's sources.
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import langFiles from "../../../scripts/lib/lang-files.cjs";

/**
 * The table of `code`, for the package whose `src/__tests__/` holds the test at `testUrl`.
 *
 * @param {string} testUrl
 * @param {string} code
 * @returns {Record<string, string>}
 */
export function langTable(testUrl, code) {
    const langDir = path.resolve(path.dirname(fileURLToPath(testUrl)), "../lang");
    return langFiles.langTable(langDir, code);
}
