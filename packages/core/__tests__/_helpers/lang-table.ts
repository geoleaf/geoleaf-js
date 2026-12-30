/**
 * What a label key resolves to in one language, once every source is merged: the core's table, the
 * boot sentences, and the keys that say a shared word.
 */
import { SHARED_WORDS } from "../../src/lang/shared-words.js";

/** The whole table of the core in `code`. */
export async function langTable(code: string): Promise<Record<string, string>> {
    const core = (await import(/* @vite-ignore */ `../../src/lang/lang-${code}.ts`)) as {
        default: Record<string, string>;
    };
    const boot = (await import(/* @vite-ignore */ `../../src/lang/boot/lang-${code}.ts`)) as {
        default: Record<string, string>;
    };
    const table: Record<string, string> = { ...boot.default, ...core.default };
    for (const [key, word] of Object.entries(SHARED_WORDS)) {
        const text = core.default[word];
        if (text !== undefined) table[key] = text;
    }
    return table;
}
