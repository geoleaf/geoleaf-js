/*!
 * @geoleaf/mcp — the module closure of an exported site
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * A site is deposited far from the build that made it: a module one of its files imports and the
 * folder does not hold would fail at the visitor's, on a blank page. So the export reads every
 * script and style sheet it is about to write, and names what they ask for that is not among them.
 *
 * Read from the text, never run:
 * - a relative specifier of an `import`, an `export … from` or an `import()` — the target must be
 *   one of the files;
 * - a bare specifier of a static import — a browser resolves none, whatever the folder holds;
 * - in the engine, a module named by a string (`"maplibre-gl-worker.mjs"`): MapLibre builds its
 *   worker's address from one, with no `import` to follow. Its `-dev` twins are not asked for;
 * - in a style sheet, a `url()` that is not a `data:` one.
 *
 * A specifier built at run time is not seen: the folder's page is opened in a browser by the
 * package's own probe, which is what tells that the map starts.
 */

/** A relative specifier after `from` or `import`, called or not. */
const RELATIVE_IMPORT = /(?:from|import)\s*\(?\s*["'](\.\.?\/[^"']+)["']/g;

/** A static import or re-export of a bare specifier, at the start of a statement. */
const BARE_FROM = /(?:^|[;\n}])\s*(?:import|export)\b[^;"'()]*?\bfrom\s*["']([^"'./][^"']*)["']/g;

/** A side-effect import of a bare specifier. */
const BARE_IMPORT = /(?:^|[;\n}])\s*import\s*["']([^"'./][^"']*)["']/g;

/** A module the engine names by a string. */
const NAMED_MODULE = /["'`]([\w-]+\.mjs)["'`]/g;

/** A `url()` of a style sheet. */
const STYLE_URL = /url\(\s*["']?([^"')\s]+)/g;

/** The folder of a site path, with its trailing slash; empty at the root. */
function folderOf(path: string): string {
    return path.slice(0, path.lastIndexOf("/") + 1);
}

/** A relative address resolved against a site folder; `null` when it leaves the site. */
function resolved(folder: string, specifier: string): string | null {
    const out: string[] = [];
    for (const part of `${folder}${specifier.split(/[?#]/)[0] ?? ""}`.split("/")) {
        if (part === "" || part === ".") continue;
        if (part !== "..") out.push(part);
        else if (out.pop() === undefined) return null;
    }
    return out.join("/");
}

/** The first capture of every match. */
function captures(text: string, pattern: RegExp): string[] {
    return [...text.matchAll(pattern)].map((m) => m[1] ?? "");
}

/** What a script asks for: `[relative, bare]`. */
function scriptAsks(path: string, text: string): [string[], string[]] {
    const relative = captures(text, RELATIVE_IMPORT);
    if (path.startsWith("engine/")) {
        const named = captures(text, NAMED_MODULE).filter((n) => !n.endsWith("-dev.mjs"));
        relative.push(...named.map((n) => `./${n}`));
    }
    return [relative, [...captures(text, BARE_FROM), ...captures(text, BARE_IMPORT)]];
}

/**
 * What the scripts and style sheets of a site ask for and the site does not hold.
 *
 * @param files - The files about to be written, by their path in the site.
 * @returns One line per missing target, `<file> → <specifier>`, sorted and without repeats; empty
 *   when the closure is complete.
 * @example
 * missingImports(new Map([["core/a.js", bytes('import "./chunks/b.js";')]]));
 * // ["core/a.js → ./chunks/b.js"]
 */
export function missingImports(files: ReadonlyMap<string, Uint8Array>): string[] {
    const decoder = new TextDecoder();
    const missing = new Set<string>();
    for (const [path, bytes] of files) {
        const isScript = path.endsWith(".js") || path.endsWith(".mjs");
        if (!isScript && !path.endsWith(".css")) continue;
        const text = decoder.decode(bytes);
        const [relative, bare] = isScript
            ? scriptAsks(path, text)
            : [captures(text, STYLE_URL).filter((u) => !/^(?:data:|#)/i.test(u)), []];
        for (const specifier of relative) {
            const target = resolved(folderOf(path), specifier);
            if (target === null || !files.has(target)) missing.add(`${path} → ${specifier}`);
        }
        for (const specifier of bare) missing.add(`${path} → ${specifier}`);
    }
    return [...missing].sort();
}
