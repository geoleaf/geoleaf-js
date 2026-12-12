/**
 * @file toolbar-action-direct-listener.guard.test.ts
 * @description Guard test — no plugin, and not the plugin scaffold, names the core's toolbar
 * event: they listen through `onToolbarAction` from `@geoleaf/host-runtime`, which owns the name.
 *
 * Why this guard exists
 * ---------------------
 * The listener — `document.addEventListener("geoleaf:toolbar:action", …)`, a cast of the
 * event, a test on `detail.action` — was copied into every plugin that declares a toolbar
 * slot, and the scaffold propagated it to each new one. The copies had already drifted:
 * one typed the detail by hand, the others through the core's event map. The helper is now
 * the one copy; this guard keeps a new plugin from bringing the old form back.
 *
 * The guard looks for the event NAME, not for an `addEventListener(` call: a listener whose name
 * sits in a constant would slip past a call-shaped pattern, and a plugin has no other reason to
 * write the name — it never emits this event. Comments count too, so prose names the helper.
 *
 * Scope: the shipped sources of every `@geoleaf-plugins/*` package and of the scaffold,
 * tests excluded (a test dispatches and may listen on purpose). The core is out of scope:
 * it emits the event and owns it. `host-runtime` is out of scope: it is the helper.
 *
 * ⚠️ The scaffold sits outside `workspaces`, so the registry never lists it: it is added by
 * path, and the guard throws if that path stops existing rather than scanning nothing.
 */
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(__dirname, "../../../..");

// `packages.cjs` THROWS when a package is not found — no `packages/<name>` path written by hand.
const packages = createRequire(import.meta.url)(path.join(REPO, "scripts/lib/packages.cjs"));

const SCAFFOLD_SRC = path.join(REPO, "packages", "_plugin-template", "src");

/** The event name, wherever it is written. */
const EVENT_NAME = "geoleaf:toolbar:action";
const HELPER_CALL = /\bonToolbarAction\(/;
const SOURCE_EXT = /\.(?:ts|js|mjs)$/;
const TEST_PART = /(?:^|[\\/])(?:__tests__|__mocks__)(?:[\\/]|$)|\.(?:test|spec)\.[cm]?[jt]s$/;

function collect(dir: string, out: string[]): string[] {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (TEST_PART.test(full)) continue;
        if (entry.isDirectory()) collect(full, out);
        else if (SOURCE_EXT.test(entry.name) && !entry.name.endsWith(".d.ts")) out.push(full);
    }
    return out;
}

function corpus(): { roots: string[]; files: string[] } {
    if (!fs.existsSync(SCAFFOLD_SRC)) {
        throw new Error(`plugin scaffold sources not found at ${SCAFFOLD_SRC}`);
    }
    const roots = [
        ...packages.plugins().map((p: { absDir: string }) => path.join(p.absDir, "src")),
        SCAFFOLD_SRC,
    ].filter((dir) => fs.existsSync(dir));
    const files = roots.flatMap((dir) => collect(dir, []));
    return { roots, files };
}

describe("toolbar action listeners go through onToolbarAction", () => {
    const { roots, files } = corpus();
    const read = (f: string): string => fs.readFileSync(f, "utf8");

    it("scans a corpus that is not empty", () => {
        // A floor, not a count: a guard that found no plugin would come out green on nothing.
        expect(roots.length).toBeGreaterThanOrEqual(10);
        expect(files.length).toBeGreaterThan(roots.length);
    });

    it("finds the toolbar event named in no plugin source and not in the scaffold", () => {
        const offenders = files
            .filter((f) => read(f).includes(EVENT_NAME))
            .map((f) => path.relative(REPO, f));
        expect(offenders, "use onToolbarAction from @geoleaf/host-runtime").toEqual([]);
    });

    it("sees the helper used — the scan reads the files the listeners moved out of", () => {
        // Witness that the corpus is the right one: the migrated listeners are visible in it.
        const users = files.filter((f) => HELPER_CALL.test(read(f)));
        expect(users.length).toBeGreaterThanOrEqual(10);
    });
});
