/*!
 * @geoleaf/mcp — the server contract of an exported site
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * What a site asks of the server it is deposited on, written in the folder itself: whoever
 * deposits it has this package nowhere near. Three files — the requirements in words, and a
 * recipe for nginx and for Apache.
 *
 * The facts come from `server-contract.json`, which the workshop's own deliverables read too
 * (`scripts/lib/server-contract.cjs`): the type of the extensions a server does not know, and the
 * security headers only a server can set. One file, so that the two recipes cannot disagree on
 * what makes a map start.
 *
 * Two things are a site's own. The files of a profile that no server types (`.qml`, `.fgb`…) get
 * a type that is no document: a browser left to guess would read markup in them. And the page's
 * content policy is sent as a header on every file: a worker takes the policy of its own file's
 * answer, never its page's, so a policy written in the page alone leaves the map's workers free.
 *
 * Two more things hold for both kinds of folder. A text says its character set: a browser left to
 * guess one can read markup, or a script, where the file holds none. And the server refuses what a
 * folder carries for its keeper alone: a path through a name that begins with a dot (a `.git` left
 * by a clone holds the whole history), this contract and its recipe.
 *
 * The first requirement is the one that blocks: the engine is made of `.mjs` modules, and a
 * browser refuses to run a module served under another type than JavaScript.
 */

import contract from "./server-contract.json";

const types = contract.types;
const profileTypes = contract.profileTypes;

/** What a policy must not hold to be written between the quotes of a recipe's directive. */
const UNQUOTABLE = /["\\$\r\n]/;

/** The headers of a site: the shared ones, the content policy widened to the page's own. */
function headersOf(policy: string): Array<{ name: string; value: string }> {
    return contract.securityHeaders.map((h) => ({
        name: h.name,
        value: h.name === "Content-Security-Policy" ? `${policy}; ${h.value}` : h.value,
    }));
}

/** What the shared contract says of who may frame the page. */
const FRAME = contract.securityHeaders.find((h) => h.name === "Content-Security-Policy")?.value;

/** The type the contract gives the engine's modules. */
const MODULE_TYPE = types.find((t) => t.extension === "mjs")?.type ?? "text/javascript";

const charset = contract.charset;

/** The files written for whoever serves the folder, as a pattern; a precompressed twin included. */
const KEEPERS = `/(SERVER\\.md|${contract.refused.recipe.replace(/\./g, "\\.")})(\\.(gz|br))?$`;

function nginx(headers: ReturnType<typeof headersOf>): string {
    return [
        "# GeoLeaf map — nginx recipe. What each line is for: SERVER.md.",
        "#",
        "# At the `http` level. In a `server` block, a `types` block REPLACES the inherited table:",
        "# add `include mime.types;` as its first line there.",
        "types {",
        ...types.map((t) => `    ${t.type} ${t.extension};`),
        "    # Files of the profile no server types: never a document a browser would render.",
        ...profileTypes.map((t) => `    ${t.type} ${t.extensions.join(" ")};`),
        "}",
        "",
        "server {",
        "    listen 443 ssl;",
        "    server_name YOUR-HOST;",
        "    # ssl_certificate … ; ssl_certificate_key … ;",
        "",
        "    root /var/www/YOUR-FOLDER;",
        "    index index.html;",
        "",
        "    # Every text says its character set; a browser never guesses one.",
        `    charset ${charset.name};`,
        `    charset_types ${charset.types.join(" ")};`,
        "",
        "    # Never served: a name that begins with a dot (`.git`, `.env`, `.htaccess`), whatever the",
        "    # folder it is in, except `.well-known`; then the two files written for you. nginx keeps",
        "    # the FIRST pattern that matches: these two stay above any other one you add.",
        `    location ~ ${contract.refused.hidden} {`,
        "        return 404;",
        "    }",
        `    location ~* ${KEEPERS} {`,
        "        return 404;",
        "    }",
        "",
        "    location / {",
        "        # A file that is not there is a 404, never the page: a fallback on index.html would",
        "        # answer a missing script with HTML.",
        "        try_files $uri $uri/ =404;",
        "        # The names of the engine's files do not change with their content: revalidated.",
        '        add_header Cache-Control "no-cache" always;',
        ...headers.map((h) => `        add_header ${h.name} "${h.value}" always;`),
        "    }",
        "}",
        "",
    ].join("\n");
}

function apache(headers: ReturnType<typeof headersOf>): string {
    return [
        "# GeoLeaf map — Apache recipe. What each line is for: SERVER.md.",
        "#",
        "# This file does nothing where the host sets `AllowOverride None`. Where the host allows",
        "# only some directives here, a line it refuses answers 500 on every file: remove that line.",
        ...types.map((t) => `AddType ${t.type} .${t.extension}`),
        "# Files of the profile no server types: never a document a browser would render.",
        ...profileTypes.map(
            (t) => `AddType ${t.type} ${t.extensions.map((e) => `.${e}`).join(" ")}`
        ),
        "",
        "# Every text says its character set; a browser never guesses one.",
        `AddDefaultCharset ${charset.name}`,
        `AddCharset ${charset.name} ${charset.extensions.map((e) => `.${e}`).join(" ")}`,
        "",
        "Options -MultiViews -Indexes",
        "DirectoryIndex index.html",
        "",
        "# Never served: a name that begins with a dot (`.git`, `.env`), whatever the folder it is in,",
        "# except `.well-known`; then the two files written for you.",
        `RedirectMatch 404 "${contract.refused.hidden}"`,
        `RedirectMatch 404 "(?i)${KEEPERS}"`,
        "",
        "<IfModule mod_headers.c>",
        "    # The names of the engine's files do not change with their content: revalidated.",
        '    Header always set Cache-Control "no-cache"',
        ...headers.map((h) => `    Header always set ${h.name} "${h.value}"`),
        "</IfModule>",
        "",
    ].join("\n");
}

function requirements(headers: ReturnType<typeof headersOf>): string {
    const frame = FRAME ?? "";
    return [
        "# Serving this folder",
        "",
        "A static host is enough: nothing runs on the server. Two recipes are in the folder, `nginx.conf.example` and `.htaccess` (Apache).",
        "",
        "## 1. `.mjs` files are served as JavaScript — or the map does not start",
        "",
        `The map's engine is made of \`.mjs\` modules. A browser refuses to run a module served under another type: the page stays empty, and the console says « Expected a JavaScript-or-Wasm module script ». The type expected is \`${MODULE_TYPE}\`.`,
        "",
        "Check it once the folder is deposited:",
        "",
        "```sh",
        "curl -sI https://YOUR-HOST/YOUR-PATH/engine/maplibre-gl.mjs | grep -i content-type",
        "```",
        "",
        "- **nginx** does not know the extension: the `types` block of `nginx.conf.example` is required.",
        "- **Apache**: the `AddType` line of `.htaccess`, where the host reads `.htaccess` files.",
        "- **Static hosts** (GitHub Pages, GitLab Pages, Netlify, Cloudflare Pages and the like) usually type `.mjs` by themselves: run the check above, it is the only proof.",
        "- **Object storage** (S3 and the like) keeps the type given at upload: set it on the three `engine/*.mjs` files if the check fails.",
        "",
        "## 2. HTTPS",
        "",
        "Serve the folder over HTTPS. Locating the visitor, and the other features a browser keeps for secure pages, do nothing over plain HTTP.",
        "",
        "## 3. Headers only a server can set",
        "",
        "The page carries its own content policy, which lets it reach the hosts the map's data and basemaps name and no other. That policy does not hold the map's workers — a worker takes the policy of its own file's answer — and a page cannot say who may frame it, nor forbid a browser to guess a file's type. The recipes therefore send, on every file:",
        "",
        ...headers.map((h) => `- \`${h.name}: ${h.value}\``),
        "",
        "The last four keep the page's address from the sites it links to, its window and its files from other sites, and switch off the device features the map never asks for (it asks for the visitor's position and for the full screen, nothing else).",
        "",
        "Without the `Content-Security-Policy` header, the map works the same; its workers are then held by no policy. The recipes also give the files of the profile that no server knows (`.qml`, `.fgb`…) a type a browser never renders as a page.",
        "",
        `To show the map inside a page of another site, widen \`${frame}\` to that site's address, and drop \`X-Frame-Options\`.`,
        "",
        "Every text leaves with its character set, UTF-8 (`charset` in nginx, `AddCharset` in Apache): without it, a browser may guess another one and read in the file what is not there.",
        "",
        "The recipes refuse, with a 404, every path through a name that begins with a dot, except `.well-known` — a folder deposited by `git clone` holds a `.git`, and with it the whole history and sometimes an access token — and the two files written for you, `SERVER.md` and `nginx.conf.example`. On another host, check that `https://YOUR-HOST/YOUR-PATH/.git/HEAD` answers 404 or 403, or deposit the files without that folder.",
        "",
        "## 4. Any path, no rewriting",
        "",
        "Every address in the folder is relative: it works at the root of a host and under any path. Do not add a rule that answers a missing file with `index.html`.",
        "",
        "## 5. Not from the disk",
        "",
        "Opened by a double click (`file://`), the page stays empty: a browser loads no module and reads no data file from the disk. To look at the map on your own machine, serve the folder on it, for instance:",
        "",
        "```sh",
        "cd YOUR-FOLDER && python3 -m http.server 8080",
        "```",
        "",
        "then open `http://localhost:8080/`. Should the page stay empty there, run the check of §1 against that address.",
        "",
    ].join("\n");
}

/**
 * The server contract of a site.
 *
 * @param policy - The content policy of the site's page, sent as a header too.
 * @returns The text of `SERVER.md`, `nginx.conf.example` and `.htaccess`, by name.
 * @throws When the policy holds a character a recipe cannot quote.
 */
export function siteContract(policy: string): Map<string, string> {
    if (UNQUOTABLE.test(policy)) throw new Error("A content policy cannot be written in a recipe");
    const headers = headersOf(policy);
    return new Map([
        ["SERVER.md", requirements(headers)],
        ["nginx.conf.example", nginx(headers)],
        [".htaccess", apache(headers)],
    ]);
}
