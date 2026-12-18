/**
 * The server runs on the user's machine and takes its arguments from a model. No tool may run a
 * command or evaluate code: this guard reads every source the server is built from — this
 * package's and the profile library's, which the build inlines — and the built files when they
 * exist, and refuses the modules and constructs that would let one: a process spawned, a native
 * module loaded, code compiled at run time.
 *
 * A regex guard is a tripwire, not a proof. It aims at the ways round the obvious names: a module
 * name built at run time (`getBuiltinModule`, `import()` or `require()` of a non-literal), `eval`
 * reached as a property or without being called by name, `Function` named at all (aliased,
 * `.call`ed, handed to `Reflect.construct`), a function constructor reached through
 * `.constructor`, `process` read by computed key, `execve`, WebAssembly. None of these words
 * appears in the corpus, so each is refused whole rather than in the forms one thought of.
 *
 * The runtime dependencies (`@modelcontextprotocol/server`, `zod`, `papaparse`, `fflate`) stay
 * external to the bundle and are not read here: some compile their own fixed schemas at run time
 * (`zod`, the SDK's validator) or keep a worker for APIs the server does not call (`fflate`).
 * What this guard proves is that the server's own code reaches none of it with its data.
 */

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join, relative, resolve, sep } from "node:path";

import { describe, expect, it } from "vitest";

const SRC = join(__dirname, "..");
const PKG = resolve(SRC, "..");
const REPO = resolve(PKG, "../..");

// `packages.cjs` is the packages' single registry, and it THROWS when a package is not found —
// which is why no package path is written here by hand.
const packages = createRequire(__filename)(join(REPO, "scripts/lib/packages.cjs"));
const PROFILE_KIT_SRC = join(packages.requireByDirName("profile-kit").absDir, "src");
const DIST = join(PKG, "dist");

/**
 * The preview page is a script for the user's browser, never run under Node: it loads the engine,
 * the core and the plugins by URL from the preview server, through `import()` of a computed path.
 * That one construct is allowed there, and only there; every other one is refused in the page too.
 */
const COMPUTED_IMPORT = "import() of a computed name";
const BROWSER_PAGE = [join(SRC, "preview", "page"), join(DIST, "preview")];

/** Modules that run a command, load or evaluate code, or open a debugger. */
const CODE_MODULES = "child_process|worker_threads|vm|inspector|repl|wasi|trace_events";

const FORBIDDEN: ReadonlyArray<[string, RegExp]> = [
    // Named anywhere as a string: `"node:child_process"`, `'vm'`, `` `inspector/promises` ``.
    [
        "a module that runs or evaluates code",
        new RegExp(`["'\`](?:node:)?(?:${CODE_MODULES})(?:/\\w+)?["'\`]`),
    ],
    // `cluster` and `module` are also plain words (a profile key, `type: "module"`): only their
    // `node:` form or an import of the bare name is refused.
    [
        "node:cluster or node:module",
        /["'`]node:(?:cluster|module)["'`]|\b(?:from|import)\s*\(?\s*["'`](?:cluster|module)["'`]/,
    ],
    ["createRequire", /\bcreateRequire\b/],
    ["getBuiltinModule", /\bgetBuiltinModule\b/],
    ["a native binding", /\b(?:dlopen|_linkedBinding|mainModule)\b|\bprocess\s*\.\s*binding\b/],
    // Called on something other than a string literal: the module's name is built at run time.
    ["require() of a computed name", /(?<![.\w$])require\s*\(\s*[\w$`([]/],
    [COMPUTED_IMPORT, /(?<![.\w$])import\s*\(\s*[\w$`([]/],
    // Any reference, called or not, as a property too: `const e = eval; e(x)` and
    // `globalThis.eval(x)` are both indirect evals.
    ["eval", /(?<![\w$])eval\b/],
    ["global object by computed key", /(?<![.\w$])(?:globalThis|global|self|window|process)\s*\[/],
    // Named at all, and its async and generator siblings: `new F()` after `const F = Function`,
    // `Function.call(null, src)` and `Reflect.construct(Function, [src])` never write `Function(`.
    ["Function constructor", /(?<![.\w$])(?:Async|AsyncGenerator|Generator)?Function\b/],
    ["Reflect.construct, apply or get", /\bReflect\s*\.\s*(?:construct|apply|get)\b/],
    // `(() => {}).constructor("…")`, `.constructor.call(…)`: the constructor reached unnamed.
    ["constructor reached", /\.constructor\b/],
    ["a process replaced", /\bexecve\b/],
    ["WebAssembly", /\bWebAssembly\b/],
];

function files(dir: string, ext: string): string[] {
    return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
        const path = join(dir, e.name);
        if (e.isDirectory())
            return e.name === "__tests__" || e.name === "types" ? [] : files(path, ext);
        return e.name.endsWith(ext) && !e.name.endsWith(".d.ts") ? [path] : [];
    });
}

function hits(corpus: readonly string[], pattern: RegExp, name: string): string[] {
    const exempt = (f: string): boolean =>
        name === COMPUTED_IMPORT && BROWSER_PAGE.some((dir) => f.startsWith(dir + sep));
    return corpus
        .filter((f) => !exempt(f) && pattern.test(readFileSync(f, "utf8")))
        .map((f) => relative(REPO, f));
}

describe("no tool can run a command or evaluate code", () => {
    const sources = files(SRC, ".ts");
    const kit = files(PROFILE_KIT_SRC, ".ts");

    it("reads the whole package and the profile library", () => {
        // A guard that scans nothing passes: count what it read.
        expect(sources.length).toBeGreaterThanOrEqual(15);
        expect(kit.length).toBeGreaterThanOrEqual(5);
    });

    it.each(FORBIDDEN)("no source uses %s", (name, pattern) => {
        expect(hits([...sources, ...kit], pattern, name)).toEqual([]);
    });

    // The built files are what ships: the server's code and the profile library inlined in it,
    // in every module format. Before a build there is no `dist/`: the check is skipped, under a
    // name that says so, and runs again after any build.
    const built = existsSync(DIST)
        ? [".js", ".mjs", ".cjs"].flatMap((ext) => files(DIST, ext))
        : [];
    const shipped =
        built.length > 0 ? "the built files" : "the built files (SKIPPED: no dist/ yet)";

    it.skipIf(built.length === 0).each(FORBIDDEN)(`${shipped}: none uses %s`, (name, pattern) => {
        expect(hits(built, pattern, name)).toEqual([]);
    });
});

describe("the preview page writes text, never markup", () => {
    // What the page shows comes from the profile and its sources: written as markup, a label
    // `<img onerror>` would run at the preview's origin. The map itself renders through the core's
    // sanitizers; the page's own script goes through `textContent`.
    const MARKUP: ReadonlyArray<[string, RegExp]> = [
        ["innerHTML", /\.innerHTML\s*=/],
        ["outerHTML", /\.outerHTML\s*=/],
        ["insertAdjacentHTML", /\binsertAdjacentHTML\s*\(/],
        ["document.write", /\bdocument\.write(?:ln)?\s*\(/],
        ["createContextualFragment", /\bcreateContextualFragment\s*\(/],
    ];
    const page = files(join(SRC, "preview", "page"), ".ts");

    it("reads the page's script", () => {
        expect(page.map((f) => relative(SRC, f))).toContain(join("preview", "page", "page.ts"));
    });

    it.each(MARKUP)("the page never uses %s", (_name, pattern) => {
        const found = page.filter((f) => pattern.test(readFileSync(f, "utf8")));
        expect(found.map((f) => relative(SRC, f))).toEqual([]);
    });
});
