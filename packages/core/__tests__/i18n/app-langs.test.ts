/**
 * The application's language files: the names `init.js` gives to the buttons of plugins that are
 * not downloaded yet, read in those plugins, never copied.
 */
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import de from "../../../../apps/geoleaf-app/src/lang/lang-de.ts";
import en from "../../../../apps/geoleaf-app/src/lang/lang-en.ts";
import es from "../../../../apps/geoleaf-app/src/lang/lang-es.ts";
import fr from "../../../../apps/geoleaf-app/src/lang/lang-fr.ts";
import italian from "../../../../apps/geoleaf-app/src/lang/lang-it.ts";
import pt from "../../../../apps/geoleaf-app/src/lang/lang-pt.ts";

type Table = Record<string, string | undefined>;

const load = createRequire(import.meta.url);
const packages = load("../../../../scripts/lib/packages.cjs") as {
    requireByDirName(name: string): { absDir: string };
};
const langFiles = load("../../../../scripts/lib/lang-files.cjs") as {
    langTable(dir: string, code: string): Table;
};
const appLangs = load("../../../../scripts/lib/app-langs.cjs") as {
    APP_LANGS_MARKER: string;
    buildAppLangs(init: string): Record<string, Table>;
    labelKeys(init: string): string[];
    stampAppLangs(
        init: string,
        tables: Record<string, Table>
    ): { js: string; files: { rel: string; code: string }[] };
};
const { APP_LANGS_MARKER, buildAppLangs, labelKeys, stampAppLangs } = appLangs;
const INIT = readFileSync(join(packages.requireByDirName("geoleaf-app").absDir, "init.js"), "utf8");
const CODES = ["fr", "en", "es", "pt", "it", "de"];

/** What a plugin writes for one of its keys. */
const written = (plugin: string, code: string, key: string): string | undefined =>
    langFiles.langTable(join(packages.requireByDirName(plugin).absDir, "src", "lang"), code)[key];

describe("the application's language files", () => {
    const tables = buildAppLangs(INIT);

    it("🛑 every label init.js names has a text in the six languages", () => {
        expect(Object.keys(tables)).toEqual(CODES);
        // A floor: an empty reading would make the loop below pass for nothing.
        expect(labelKeys(INIT).length).toBeGreaterThanOrEqual(8);
        for (const code of CODES) {
            for (const key of [...labelKeys(INIT), "app.skip_to_map"]) {
                expect(tables[code]![key], `${code} ${key}`).toMatch(/\p{L}/u);
            }
        }
    });

    it("the page's own words are served as written, in each language", () => {
        for (const [code, words] of Object.entries({ fr, en, es, pt, it: italian, de })) {
            expect(tables[code]).toMatchObject(words);
        }
    });

    it("the text is the plugin's own, whatever the language", () => {
        for (const code of CODES) {
            const key = "position-share.menu.panel";
            expect(tables[code]![key]).toBe(written("position-share", code, key));
        }
    });

    it("🛑 no name is lent by French: each plugin writes its own in the six languages", () => {
        const plugins = ["position-share", "studio"];
        for (const plugin of plugins) {
            const keys = labelKeys(INIT).filter((key) => key.startsWith(`${plugin}.`));
            expect(keys, plugin).not.toEqual([]);
            for (const code of CODES) {
                for (const key of keys)
                    expect(written(plugin, code, key), `${code} ${key}`).toBeTruthy();
            }
        }
    });

    it("refuses a label no plugin writes — the button would show its key", () => {
        expect(() => buildAppLangs(`x({ labelKey: "nobody.toolbar.button" });`)).toThrow(
            /nobody\.toolbar\.button/
        );
        expect(() => buildAppLangs(`// labelKey: "table.toolbar.button"`)).toThrow(/no labelKey/);
    });

    it("declares one import per language, named by its content", () => {
        const { js, files } = stampAppLangs(`a();\n    ${APP_LANGS_MARKER}\nb();`, tables);
        expect(files).toHaveLength(6);
        for (const [i, { rel, code }] of files.entries()) {
            expect(rel).toMatch(/^dist\/chunks\/geoleaf-app-lang-[a-z]{2}-[0-9a-f]{8}\.js$/);
            expect(js).toContain(`${CODES[i]}: () => import("./${rel}"),`);
            expect(JSON.parse(code.slice("export default ".length, -2))).toEqual(tables[CODES[i]!]);
        }
        expect(js).toContain(`    gl.I18n.registerLang("app", {`);
    });

    it("refuses an init.js without its line, or with two", () => {
        expect(() => stampAppLangs("boot();", tables)).toThrow(/0 time/);
        const line = `${APP_LANGS_MARKER}\n`;
        expect(() => stampAppLangs(line + line, tables)).toThrow(/2 time/);
    });
});
