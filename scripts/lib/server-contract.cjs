"use strict";
/**
 * server-contract.cjs — what a DELIVERABLE variant demands of its server, written WITH it.
 *
 * ## Why this module exists
 *
 * On 2026-08-09, a `deploy-full` copied as-is onto an nginx production server rendered an
 * infinite spinner. The console said the cause in one word:
 *
 *   Failed to load module script: Expected a JavaScript-or-Wasm module script but the server
 *   responded with a MIME type of "application/octet-stream".
 *
 * nginx's `mime.types` table only knows `js`. Since MapLibre 6, the whole engine is in
 * `.mjs` — so nothing boots. That fact was ALREADY written in the repo, at
 * `docker/nginx.dev.conf`, as "🛑 WITHOUT THIS LINE, NOTHING BOOTS", in a comment that
 * itself admitted the hole: "⚠️ This constraint LIVES OUTSIDE THE REPO for the
 * integrator — no gate can see it on their side".
 *
 * There was no knowledge hole, there was a DISTRIBUTION hole: the knowledge lived in a
 * dev file that does not ship with the folder. The deliverable, for its part, carried no
 * companion file — no `.htaccess`, no `nginx.conf`, no README — and the last text the
 * build printed said "Serve via http", which the shipped CSP makes impossible.
 *
 * ## One corpus, three consumers
 *
 *   • `build-deploy.cjs`                    — emits the three files into each deliverable
 *   • `verify-deploy-server-contract.cjs`   — SC-01/02/03, gates their presence and content
 *   • the internal distribution guide — POINTS here instead of duplicating
 *
 * It is the `lib/boot-assets.cjs` and `productDocsFiles()` pattern, for the same reason:
 * two recipes diverge, and the unmaintained one goes green describing something else.
 *
 * ## ⚠️ The gate does NOT compare these strings to themselves
 *
 * SC-02 re-reads the EMITTED files on disk and looks for the type declaration there.
 * Comparing the generator's output to the generator's constant would be a tautology — the
 * failure mode `verify-app-template.cjs` names in its own header ("a gate fixable by
 * aligning the expectation on the wrong change"). Removing the `mjs` line from here makes
 * SC-02 go red; that is the only property that matters, and it was seen going red on that
 * exact mutation.
 */

const { BENCH_DIR } = require("./bench-dir.cjs");
const fs = require("node:fs");
const path = require("node:path");

const registry = require("./packages.cjs");

/**
 * What ANY folder holding the map's code asks of its server, whoever wrote the folder: the types
 * of the extensions a server does not know, and the security headers only a server can set.
 *
 * One file, two writers. The MCP server writes a site with its own, shorter recipes
 * (`export_profile` with `site`), and reads these facts from the same file, which lives in ITS
 * package because a published server cannot read a workshop script. Two texts of one fact
 * diverge; a JSON file is the one form both a built server and this CommonJS script read with
 * nothing to build. Resolved through the registry, which throws if the package moved.
 */
const SHARED_CONTRACT = (() => {
    const mcp = registry.byName("@geoleaf/mcp");
    if (mcp === undefined) throw new Error("server-contract: @geoleaf/mcp est introuvable");
    return require(path.join(mcp.absDir, "src", "site", "server-contract.json"));
})();

/** The type the shared contract gives an extension — throws on one it does not know. */
function sharedType(extension) {
    const found = SHARED_CONTRACT.types.find((t) => t.extension === extension);
    if (found === undefined) throw new Error(`server-contract: type inconnu pour .${extension}`);
    return found.type;
}

/** An nginx `types` line and an Apache `AddType` line, from the shared contract. */
const nginxType = (extension) => `${sharedType(extension)} ${extension};`;
const apacheType = (extension) => `AddType ${sharedType(extension)} .${extension}`;

/** The files of a profile no server types: left to guess, a browser would read markup in them. */
const PROFILE_TYPES = SHARED_CONTRACT.profileTypes;

/** The character set every text leaves with, and the types and extensions it is declared for. */
const CHARSET = SHARED_CONTRACT.charset;

/** A file name as a pattern of both servers writes it. */
const escaped = (name) => name.replace(/\./g, "\\.");

/**
 * What a folder carries for whoever SERVES it, and a visitor never asks for: every path through a
 * name that begins with a dot — `.git` left by a clone, `.env`, `.htaccess` — save `.well-known`,
 * and the two files of this contract that are no dotfile, precompressed twins included.
 */
const REFUSED_PATTERNS = {
    hidden: SHARED_CONTRACT.refused.hidden,
    keepers: `/(SERVEUR\\.md|${escaped(SHARED_CONTRACT.refused.recipe)})(\\.(gz|br))?$`,
};

/** Paths a recipe must refuse, and paths of the same look it must not (SC-11). */
const REFUSED_PATHS = [
    ".git/HEAD",
    ".git/config",
    ".env",
    ".htaccess",
    "profiles/demo/.git/config",
    "dist/.cache/x.js",
    ".well-known/.git/config",
    "SERVEUR.md",
    "nginx.conf.example",
    "nginx.conf.example.gz",
];
const SERVED_PATHS = [
    "index.html",
    "init.js",
    ".well-known/security.txt",
    "profiles/demo/README.md",
    "vendor/maplibre-gl/maplibre-gl.mjs",
];

const CSP_HEADER = "Content-Security-Policy";

/**
 * A content policy as a map: directive → its sources, in the order written.
 *
 * @param {string} policy A policy as a `<meta>` or a header writes it.
 * @returns {Map<string, string[]>}
 */
function policyDirectives(policy) {
    /** @type {Map<string, string[]>} */
    const out = new Map();
    for (const part of policy.split(";")) {
        const [name, ...sources] = part.trim().split(/\s+/).filter(Boolean);
        if (name !== undefined) out.set(name.toLowerCase(), sources);
    }
    return out;
}

/** A policy map, written back on one line. */
const policyText = (directives) =>
    [...directives].map(([name, sources]) => [name, ...sources].join(" ")).join("; ");

/**
 * The content policy a page declares in its `<meta>` — `null` when it declares none.
 *
 * ⚠️ The delimiter is chosen on the OPENING quote: a policy holds apostrophes (`'self'`), so a
 * class excluding both quote kinds stops at the first one (same trap as APP-09's capture).
 *
 * @param {string} html The page.
 * @returns {Map<string, string[]> | null}
 */
function pagePolicy(html) {
    const meta =
        /<meta\s+http-equiv="Content-Security-Policy"\s+content="([^"]*)"/i.exec(html) ??
        /<meta\s+http-equiv='Content-Security-Policy'\s+content='([^']*)'/i.exec(html);
    return meta === null ? null : policyDirectives(meta[1]);
}

/**
 * The policy of the application's page, read from its template — the recipes SEND it as a
 * header, so they cannot be written from a second copy of it.
 *
 * 🛑 **Why a header repeats what the page already says.** A policy written in the page holds the
 * page only: a worker and a service worker take the policy of THEIR OWN file's answer, so under
 * a `<meta>` alone the map's workers and the offline worker run under no policy at all. And
 * `frame-ancestors` is ignored in a `<meta>`.
 *
 * Measured before being shipped: both variants boot under this header on every answer, the
 * engine's worker decoding its tiles (same count of rendered features as without it).
 */
const PAGE_POLICY = (() => {
    const app = registry.requireByDirName("geoleaf-app").absDir;
    const found = pagePolicy(fs.readFileSync(path.join(app, "index.html"), "utf-8"));
    if (found === null)
        throw new Error("server-contract: la page n'a plus de politique de contenu");
    return found;
})();

/** What the shared contract says of who may frame the page: `frame-ancestors …`. */
const FRAME_POLICY = (() => {
    const found = SHARED_CONTRACT.securityHeaders.find((h) => h.name === CSP_HEADER);
    if (found === undefined) throw new Error("server-contract: frame-ancestors est introuvable");
    return found.value;
})();

/** The policy the recipes send: the page's own, then who may frame it. */
const HEADER_POLICY = `${policyText(PAGE_POLICY)}; ${FRAME_POLICY}`;

/**
 * The same policy with its two open doors narrowed to named hosts — a TEMPLATE, written as a
 * comment in both recipes. `https:` lets an injected script send anything anywhere; only the
 * integrator knows the hosts their profiles name, so the recipes cannot write the list.
 */
const TEMPLATE_POLICY = (() => {
    const narrowed = new Map(PAGE_POLICY);
    for (const name of ["img-src", "connect-src"]) {
        const sources = narrowed.get(name);
        if (sources === undefined || !sources.includes("https:")) {
            throw new Error(
                `server-contract: \`${name}\` n'ouvre plus \`https:\` — gabarit à réécrire`
            );
        }
        narrowed.set(
            name,
            sources.flatMap((source) => {
                if (source === "https:")
                    return ["https://VOS-FONDS.example", "https://VOS-DONNEES.example"];
                if (source === "wss:") return ["wss://VOTRE-TEMPS-REEL.example"];
                return [source];
            })
        );
    }
    return `${policyText(narrowed)}; ${FRAME_POLICY}`;
})();

/** The nginx variable the content policy is written in ONCE — see the recipe's own note. */
const NGINX_POLICY_VARIABLE = "$geoleaf_csp";

/**
 * The shared security headers as nginx and Apache write them, one per line at `indent`.
 *
 * nginx repeats them in every `location` that sets a header of its own (it does not inherit
 * `add_header`), so the content policy goes through a variable: an integrator narrowing it edits
 * one line, not seven.
 */
const nginxSecurity = (indent) =>
    SHARED_CONTRACT.securityHeaders
        .map((h) =>
            h.name === CSP_HEADER
                ? `${indent}add_header ${h.name} ${NGINX_POLICY_VARIABLE} always;`
                : `${indent}add_header ${h.name} "${h.value}" always;`
        )
        .join("\n");
const apacheSecurity = (indent) =>
    SHARED_CONTRACT.securityHeaders
        .map(
            (h) =>
                `${indent}Header always set ${h.name} "${h.name === CSP_HEADER ? HEADER_POLICY : h.value}"`
        )
        .join("\n");

/**
 * Variants only ever served on the workstation, which therefore have no use for a
 * contract meant for the operator of a remote server.
 *
 *   • `deploy-local`    — workstation variant, carries the dev bootstrap and its token
 *   • `deploy-coverage` — instrumented copy, serves the boot-coverage measurement
 *
 * 🛑 **THIS LIST IS NOT `NON_DELIVERABLE` FROM `verify-deploy-no-secrets.cjs`, AND MUST
 * NEVER BE MERGED WITH IT.** The two answer different questions:
 *
 *   • there: "is this variant ALLOWED to carry a secret?" — only `deploy-local` is
 *     exempt, and `deploy-coverage` is scanned **on purpose**, out of caution: an
 *     instrumented copy of a deliverable is a deliverable as far as leaking goes.
 *   • here: "does this variant ship to someone who will have to serve it?" —
 *     `deploy-coverage` ships nowhere, it is only served by the dev nginx.
 *
 * Merging the two would stop the secret scan on `deploy-coverage`, i.e. widen a security
 * hole to save one constant. The partial overlap of the two lists is a coincidence, not a
 * redundancy.
 *
 * ⚠️ The list names the EXCLUDED, never the included: an unknown variant receives the
 * contract. The defect by excess is benign (one extra file in a working folder); the
 * defect by omission is exactly the 08-09 outage.
 */
const NO_CONTRACT_VARIANTS = new Set(["deploy-local", "deploy-coverage", BENCH_DIR]);

/**
 * @param {string} variantName Variant directory name (`deploy-core`, `deploy-full`…).
 * @returns {boolean} `true` if the variant must carry the server contract.
 */
function carriesServerContract(variantName) {
    return !NO_CONTRACT_VARIANTS.has(path.basename(variantName));
}

/** The three companion files, in reading order. */
const SERVER_CONTRACT_FILES = ["SERVEUR.md", "nginx.conf.example", ".htaccess"];

/** The expected MIME type — the one fragment whose absence prevents boot. */
const MJS_MIME_TOKEN = sharedType("mjs");

/**
 * Does a recipe actually declare the `.mjs` MIME type?
 *
 * 🛑 **THIS FUNCTION WAS WRITTEN TWICE, AND THE FIRST VERSION WENT GREEN ON THE VERY
 * MUTATION IT EXISTS TO CATCH.** It looked for `"text/javascript"` and `"mjs"` anywhere
 * in the file. Yet both emitted recipes **comment the directive abundantly** —
 * "expected: content-type: text/javascript", "the engine ships as .mjs" (in French in
 * the emitted files) — so both
 * strings stayed present after deleting the directive itself. Measured on 2026-08-09 by
 * replacing `text/javascript mjs;` with `text/css xyz;`: the gate came out **green**,
 * exit 0.
 *
 * It is the defect `verify-app-template.cjs` documents on its own layer ② ("the property
 * was written before being seen to bite"), committed here in the gate invoking the rule.
 * Two corrections follow, neither optional:
 *
 *   ① **Comments are stripped first.** `#` at line start, the only comment of both
 *      formats. Without that, the better documented the recipe, the less the gate bites.
 *   ② **Both tokens must be on the SAME line.** A directive associates a type with an
 *      extension; two distant mentions prove nothing.
 *
 * ⚠️ The final lookahead excludes `.mjs.gz`. The `.htaccess` used to carry a second line,
 * `AddType text/javascript .mjs.gz .js.gz`, for the pre-compressed archives: without this
 * exclusion it satisfied the rule on its own and the MAIN directive could disappear with
 * nothing turning red. That line is gone — measured on an Apache, it typed nothing, the
 * archive's own `.gz` winning — and the archives are typed by `ForceType`; the exclusion
 * stays for whoever writes the line back.
 *
 * @param {string} body Raw content of an `nginx.conf.example` or a `.htaccess`.
 * @returns {boolean}
 */
function declaresMjsType(body) {
    return body
        .split("\n")
        .filter((line) => !/^\s*#/.test(line))
        .some((line) => line.includes(MJS_MIME_TOKEN) && /(?:^|\s)\.?mjs(?![\w.])/.test(line));
}

/**
 * The security headers a shipping recipe MUST declare (SC-04) — the two that guard framing, the
 * one that forbids guessing a type, and the four that keep the page's address, window, files and
 * device features to itself. Each is checked by NAME plus an identifying value token, on an
 * ACTIVE line — never a comment. `Strict-Transport-Security`
 * is deliberately NOT here: it engages the host into HTTPS for `max-age` and an integrator may
 * legitimately hold it back until their HTTPS is stable (see the recipe's own note), so
 * requiring it would punish a correct, cautious deployment.
 */
const SECURITY_HEADER_TOKENS = SHARED_CONTRACT.securityHeaders.map(({ name, token }) => ({
    name,
    value: token,
}));

/**
 * A recipe's ACTIVE lines, as its server reads them: comments stripped (`#` at line start, the
 * one comment form of both formats), and every nginx variable a `set` line defines written back
 * in full where it is used — a header sent through a variable is judged on what it sends.
 *
 * @param {string} body Raw content of an `nginx.conf.example` or a `.htaccess`.
 * @returns {string[]}
 */
function activeLines(body) {
    const active = body.split("\n").filter((line) => !/^\s*#/.test(line));
    /** @type {Map<string, string>} */
    const variables = new Map();
    for (const line of active) {
        const set = /^\s*set\s+\$(\w+)\s+"([^"]*)"\s*;/.exec(line);
        if (set) variables.set(set[1], set[2]);
    }
    if (variables.size === 0) return active;
    return active.map((line) =>
        /^\s*set\s/.test(line)
            ? line
            : line.replace(/\$(\w+)/g, (whole, name) =>
                  variables.has(name) ? `"${variables.get(name)}"` : whole
              )
    );
}

/**
 * Which of the required security headers a recipe FAILS to declare on an active line.
 *
 * Same discipline as {@link declaresMjsType}: comments are stripped first, and the header name
 * and its identifying value must sit on the SAME line — two distant mentions prove nothing.
 * Covers both emitted forms without special-casing: nginx `add_header NAME "VALUE"` and Apache
 * `Header always set NAME "VALUE"` both put name and value on one line.
 *
 * @param {string} body Raw content of an `nginx.conf.example` or a `.htaccess`.
 * @returns {string[]} The names of the missing headers — empty when all are declared.
 */
function missingSecurityHeaders(body) {
    const active = activeLines(body);
    return SECURITY_HEADER_TOKENS.filter(
        ({ name, value }) => !active.some((line) => line.includes(name) && line.includes(value))
    ).map(({ name }) => name);
}

/**
 * Every value a recipe sends for one header, in the order written.
 *
 * @param {string} body Raw content of an `nginx.conf.example` or a `.htaccess`.
 * @param {string} name The header.
 * @returns {string[]}
 */
function sentHeaderValues(body, name) {
    const directive = new RegExp(
        `^\\s*(?:add_header|Header\\s+(?:always\\s+)?set)\\s+${name}\\s+"([^"]*)"`
    );
    return activeLines(body).flatMap((line) => {
        const m = directive.exec(line);
        return m ? [m[1]] : [];
    });
}

/**
 * Does a recipe refuse a path (SC-11)? Read as its server reads it: nginx takes the FIRST pattern
 * that matches, so a refusal under a block that matches too is never reached; an Apache
 * `RedirectMatch` with an error status answers wherever it is written.
 *
 * @param {string} body Raw content of an `nginx.conf.example` or a `.htaccess`.
 * @param {"nginx" | "apache"} server Whose precedence rule applies.
 * @param {string} file Path relative to the served folder.
 * @returns {boolean}
 */
function refusesPath(body, server, file) {
    const active = body.split("\n").filter((line) => !/^\s*#/.test(line));
    if (server === "apache") {
        return active.some((line) => {
            const m = /^\s*RedirectMatch\s+40[34]\s+"(\(\?i\))?([^"]+)"\s*$/.exec(line);
            return m !== null && new RegExp(m[2], m[1] ? "i" : "").test(`/${file}`);
        });
    }
    for (let i = 0; i < active.length; i += 1) {
        const m = /^\s*location\s+(~\*?)\s+(\S+)\s*\{\s*$/.exec(active[i]);
        if (!m || !new RegExp(m[2], m[1] === "~*" ? "i" : "").test(`/${file}`)) continue;
        return /^\s*(?:return\s+40[34]|deny\s+all)\s*;/.test(active[i + 1] ?? "");
    }
    return false;
}

/**
 * The texts a recipe lets leave WITHOUT a character set (SC-12): the media types an nginx recipe
 * leaves out of `charset_types`, the extensions an Apache one leaves out of `AddCharset` — and, for
 * Apache, the precompressed twins, whose `ForceType` replaces the whole type, its set included.
 *
 * @param {string} body Raw content of an `nginx.conf.example` or a `.htaccess`.
 * @param {"nginx" | "apache"} server Which recipe it is.
 * @returns {string[]} What lacks it — empty when every text says its set.
 */
function textsWithoutCharset(body, server) {
    const active = body.split("\n").filter((line) => !/^\s*#/.test(line));
    const has = (pattern) => active.some((line) => pattern.test(line));
    const words = (pattern) =>
        new Set(active.flatMap((l) => pattern.exec(l)?.[1].split(/\s+/) ?? []));
    if (server === "nginx") {
        if (!has(new RegExp(`^\\s*charset\\s+${CHARSET.name}\\s*;`))) return ["charset"];
        const listed = words(/^\s*charset_types\s+([^;]+);/);
        return CHARSET.types.filter((type) => !listed.has(type));
    }
    const listed = words(new RegExp(`^\\s*AddCharset\\s+${CHARSET.name}\\s+(.+?)\\s*$`));
    const forced = active
        .filter((line) => /^\s*ForceType\s/.test(line) && !line.includes(`charset=${CHARSET.name}`))
        .map((line) => line.trim());
    return [
        ...(has(new RegExp(`^\\s*AddDefaultCharset\\s+${CHARSET.name}\\s*$`))
            ? []
            : ["AddDefaultCharset"]),
        ...CHARSET.extensions.filter((e) => !listed.has(`.${e}`)).map((e) => `.${e}`),
        ...forced,
    ];
}

/** What `X-Frame-Options` says, in the words of `frame-ancestors`. */
const FRAME_EQUIVALENT = new Map([
    ["DENY", "'none'"],
    ["SAMEORIGIN", "'self'"],
]);

/**
 * Do the two framing headers of a recipe say ONE rule (SC-04)?
 *
 * 🛑 **The recipes shipped `X-Frame-Options: DENY` beside `frame-ancestors 'self'`.** A recent
 * browser follows the second and ignores the first; an old one knows only the first. The same
 * folder was framable by its own site in one browser and by nobody in another, and each header,
 * read alone, looked right. The older gate asked for both to be PRESENT, which is what a
 * contradiction is made of.
 *
 * @param {string} body Raw content of an `nginx.conf.example` or a `.htaccess`.
 * @returns {string[]} One sentence per contradiction — empty when the two headers agree.
 */
function frameContradictions(body) {
    /** @type {string[]} */
    const out = [];
    const legacy = [...new Set(sentHeaderValues(body, "X-Frame-Options"))];
    const modern = [
        ...new Set(
            sentHeaderValues(body, CSP_HEADER).map((policy) =>
                (policyDirectives(policy).get("frame-ancestors") ?? ["(absent)"]).join(" ")
            )
        ),
    ];
    if (legacy.length > 1)
        out.push(`X-Frame-Options prend ${legacy.length} valeurs (${legacy.join(", ")})`);
    if (modern.length > 1)
        out.push(`frame-ancestors prend ${modern.length} valeurs (${modern.join(" | ")})`);
    for (const value of legacy) {
        const expected = FRAME_EQUIVALENT.get(value.toUpperCase());
        for (const sources of modern) {
            if (expected === sources) continue;
            out.push(
                `\`X-Frame-Options: ${value}\` à côté de \`frame-ancestors ${sources}\`` +
                    (expected === undefined
                        ? ""
                        : ` (son équivalent est \`frame-ancestors ${expected}\`)`)
            );
        }
    }
    return out;
}

/**
 * The nginx `location` blocks that set a header of their own WITHOUT every security header.
 *
 * 🛑 nginx does not inherit `add_header`: a block declaring one loses ALL of its parent's. The
 * recipe warns the integrator of it in its first lines; nothing held the recipe itself to it, and
 * a header added at the `server` level only is a header six blocks out of seven never send.
 *
 * @param {string} body Raw content of an `nginx.conf.example`.
 * @returns {Array<{ location: string, missing: string[] }>}
 */
function nginxLocationsMissingHeaders(body) {
    const active = activeLines(body);
    /** @type {Array<{ location: string, missing: string[] }>} */
    const out = [];
    for (let i = 0; i < active.length; i += 1) {
        const open = /^\s*location\s+(.+?)\s*\{\s*$/.exec(active[i]);
        if (!open) continue;
        /** @type {string[]} */
        const block = [];
        for (let j = i + 1; j < active.length && !/^\s*\}/.test(active[j]); j += 1)
            block.push(active[j]);
        if (!block.some((line) => /^\s*add_header\s/.test(line))) continue; // inherits its parent's
        const missing = SECURITY_HEADER_TOKENS.filter(
            ({ name, value }) => !block.some((line) => line.includes(name) && line.includes(value))
        ).map(({ name }) => name);
        if (missing.length > 0) out.push({ location: open[1], missing });
    }
    return out;
}

/**
 * Does an Apache recipe that engages the host into HTTPS also SEND plain HTTP there (SC-10)?
 *
 * The recipe set `Strict-Transport-Security` and left its redirection commented out: a first
 * visit over `http://` got the page, a browser upgrading every sub-resource, and no header
 * telling it to come back over HTTPS — HSTS is ignored on a plain answer.
 *
 * @param {string} body Raw content of a `.htaccess`.
 * @returns {boolean} True when an active rule redirects to `https://`.
 */
function redirectsToHttps(body) {
    return activeLines(body).some((line) =>
        /^\s*RewriteRule\s+\S+\s+https:\/\/%\{HTTP_HOST\}\S*\s+\[[^\]]*\bR=301\b/.test(line)
    );
}

/**
 * Does the recipe forbid a long cache on the profiles ROOT config (SC-05)?
 *
 * 🛑 **The one cache rule that is not a preference.** `profiles/geoleaf.config.json` carries
 * `data.profileVersion`, the fingerprint that invalidates every other profile resource. A token
 * cannot invalidate the file that CARRIES the token: pinned, it defeats the whole mechanism —
 * profile, sections, layer configs and bundle all keep being served from the browser cache for
 * as long as the integrator's header lasts.
 *
 * Measured on 06/09/2026: at an integrator whose server sent `max-age=604800` on its static
 * files, a changed setting was served correctly — verified by `curl` — and stayed invisible in
 * the page for SEVEN DAYS. Neither a server-side cache flush nor a regeneration changed it.
 *
 * ⚠️ **`SERVEUR.md` §8 stated this rule long before either recipe implemented it**, and that
 * divergence is what this predicate exists to make impossible: a table that prescribes and two
 * recipes that do not is worse than silence, because the integrator copies the recipe and reads
 * the table as confirmation that they are covered.
 *
 * Same discipline as {@link declaresMjsType}: comments are stripped first — otherwise the better
 * documented the recipe, the less the gate bites. The file name and `no-cache` must sit in the
 * SAME directive block: both emitted forms open a block naming the file and put `no-cache` on a
 * following line, so the window is the block, and it stops at the block's close — a `no-cache`
 * belonging to a later block cannot satisfy this one.
 *
 * @param {string} body Raw content of an `nginx.conf.example` or a `.htaccess`.
 * @returns {boolean} True when the profiles root config is declared `no-cache`.
 */
function declaresProfilesRootNoCache(body) {
    const active = body.split("\n").filter((line) => !/^\s*#/.test(line));
    for (let i = 0; i < active.length; i += 1) {
        if (!/geoleaf\\?\.config\\?\.json/.test(active[i])) continue;
        for (let j = i; j < active.length; j += 1) {
            if (active[j].includes("no-cache")) return true;
            if (j > i && /^\s*(\}|<\/FilesMatch>)/.test(active[j])) break;
        }
    }
    return false;
}

/**
 * The files §8 of `SERVEUR.md` declares `no-cache` — the entry points, which reference
 * everything else, and the profiles root, which carries the token that invalidates the rest.
 */
const NO_CACHE_PATHS = [
    "index.html",
    "init.js",
    "manifest.json",
    "sw-core.js",
    "profiles/geoleaf.config.json",
];

const CACHE_REVALIDATE = "no-cache";
const CACHE_HOUR = "public, max-age=3600";
const CACHE_DAY = "public, max-age=86400";
const CACHE_YEAR = "public, max-age=31536000, immutable";

/** The extensions `dist/` is pinned for — `.mjs` included, or the largest files go bare. */
const DIST_PINNED_EXT = /\.(mjs|js|css|woff2?|png|svg)$/;

/**
 * The `Cache-Control` §8 of `SERVEUR.md` DECLARES for a file — the one statement both recipes
 * are held to (SC-08).
 *
 * 🛑 **A year, `immutable`, is granted by FOLDER, not by extension.** The recipes used to pin
 * every `.mjs`, `.js`, `.css`, `.png` and `.svg` wherever it lived. Only `dist/` earns it: each
 * of its files is named after its content or asked for with its token. The map engine, the
 * application's icons and the profile sprites sat under the same rule with a STABLE name and no
 * token — a visitor kept the old engine for a year after an upgrade, and a sprite the
 * integrator had just rewritten never reached them, while `curl` returned the new file.
 *
 * @param {string} file Path relative to the served folder, with `/` separators.
 * @returns {string | null} The declared header, or `null` for a file the table does not name.
 */
function declaredCacheControl(file) {
    if (NO_CACHE_PATHS.includes(file)) return CACHE_REVALIDATE;
    if (file.startsWith("profiles/")) return CACHE_HOUR;
    if (file.startsWith("vendor/")) return CACHE_REVALIDATE;
    if (file.startsWith("icons/")) return CACHE_DAY;
    if (file.startsWith("dist/") && DIST_PINNED_EXT.test(file)) return CACHE_YEAR;
    return null;
}

/**
 * The `Cache-Control` a recipe EFFECTIVELY gives a file — the header its server would send, not
 * the one a block of the recipe names (SC-06).
 *
 * 🛑 **Naming a file next to `no-cache` proves nothing: the server decides which block wins, and
 * the two servers decide in OPPOSITE directions.** nginx tests its regular-expression locations
 * in the order they are written and stops at the FIRST that matches; Apache merges every
 * `<FilesMatch>` that matches, in order, so the LAST one sets the header. The nginx recipe put
 * its `\.(mjs|js|css|…)$` block — one year, `immutable` — ABOVE the block naming `init.js` and
 * `sw-core.js`: both end in `.js`, the first block took them, and the `no-cache` written for
 * them, with its comment, was never reached. The Apache recipe, written in the same order, was
 * right. {@link declaresProfilesRootNoCache} could not see it: it reads one block.
 *
 * ⚠️ A MODEL of each server's documented precedence, not a server: nothing here starts nginx.
 * It reads only what the two recipes use — `location ~` / `location ~*` blocks on one side,
 * `<FilesMatch>` and `<If "%{THE_REQUEST} =~ m#…#">` on the other — and returns `null` for a
 * file no cache block reaches, which is a verdict too: the browser's heuristic then decides.
 *
 * ⚠️ The Apache recipe matches on `THE_REQUEST`, the request line as the client sent it, and
 * that is deliberate: the recipe rewrites a request to its `.gz` twin, and a `<FilesMatch>`
 * judges the file SERVED — `init.js.gz`, which neither `^init\.js$` nor `\.js$` matches.
 *
 * @param {string} body Raw content of an `nginx.conf.example` or a `.htaccess`.
 * @param {"nginx" | "apache"} server Whose precedence rule applies.
 * @param {string} file Path of the file, relative to the served folder (`"init.js"`).
 * @returns {string | null} The header's value, or `null` when no block sets one.
 */
function effectiveCacheControl(body, server, file) {
    const active = body.split("\n").filter((line) => !/^\s*#/.test(line));
    if (server === "nginx") {
        const open = /^\s*location\s+(~\*?)\s+(\S+)\s*\{\s*$/;
        for (let i = 0; i < active.length; i += 1) {
            const m = open.exec(active[i]);
            if (!m) continue;
            if (!new RegExp(m[2], m[1] === "~*" ? "i" : "").test(`/${file}`)) continue;
            // First match wins, with or without a header.
            return blockCacheControl(active, i, /^\s*\}/);
        }
        return null;
    }
    // Apache merges `<FilesMatch>` first, then `<If>` — whatever their order in the file — and
    // within each kind the LAST section that matches and sets the header wins.
    /** @type {string | null} */
    let verdict = null;
    const kinds = [
        {
            open: /^\s*<FilesMatch\s+"([^"]+)">\s*$/,
            close: /^\s*<\/FilesMatch>/,
            subject: file.slice(file.lastIndexOf("/") + 1),
        },
        {
            open: /^\s*<If\s+"%\{THE_REQUEST\}\s+=~\s+m#(.+)#">\s*$/,
            close: /^\s*<\/If>/,
            subject: `GET /${file} HTTP/1.1`,
        },
    ];
    for (const kind of kinds) {
        for (let i = 0; i < active.length; i += 1) {
            const m = kind.open.exec(active[i]);
            if (!m || !new RegExp(m[1]).test(kind.subject)) continue;
            const header = blockCacheControl(active, i, kind.close);
            if (header !== null) verdict = header;
        }
    }
    return verdict;
}

/**
 * The `Cache-Control` a block sets, read from its opening line to its closing one.
 *
 * @param {string[]} lines The recipe's active lines.
 * @param {number} from Index of the block's opening line.
 * @param {RegExp} close What ends the block.
 * @returns {string | null}
 */
function blockCacheControl(lines, from, close) {
    /** @type {string | null} */
    let header = null;
    for (let j = from + 1; j < lines.length && !close.test(lines[j]); j += 1) {
        const set = /Cache-Control\s+"([^"]+)"/.exec(lines[j]);
        if (set) header = set[1];
    }
    return header;
}

/** What each shared header holds, in the words of `SERVEUR.md` §7 — throws on one left unsaid. */
const HEADER_PURPOSE = (() => {
    /** @type {Record<string, string>} */
    const said = {
        "X-Content-Type-Options": "le navigateur ne devine pas le type d'un fichier",
        "X-Frame-Options": "qui peut afficher la page dans un cadre (navigateurs anciens)",
        [CSP_HEADER]:
            "ce que la page et ses workers peuvent charger et joindre, et qui peut l'encadrer",
        "Referrer-Policy": "l'adresse complète de la page ne part pas vers un autre site",
        "Permissions-Policy":
            "position et plein écran pour la page seule ; caméra, micro, paiement, USB coupés",
        "Cross-Origin-Opener-Policy":
            "une fenêtre d'un autre site ne garde aucune prise sur celle-ci",
        "Cross-Origin-Resource-Policy": "un autre site ne charge pas vos fichiers par une balise",
    };
    for (const { name } of SHARED_CONTRACT.securityHeaders) {
        if (said[name] === undefined)
            throw new Error(`server-contract: ${name} n'a pas de motif écrit`);
    }
    return said;
})();

/** What the shared contract sends in `X-Frame-Options`. */
const FRAME_LEGACY = (() => {
    const found = SHARED_CONTRACT.securityHeaders.find((h) => h.name === "X-Frame-Options");
    if (found === undefined) throw new Error("server-contract: X-Frame-Options est introuvable");
    return found.value;
})();

const SERVEUR_MD = `# Servir ce dossier — contrat serveur

> Émis automatiquement par \`build-deploy.cjs\` avec la variante. Ne pas éditer sur place :
> le prochain déploiement écrase le dossier.

Ce dossier est une application statique. Il n'exige **aucun** runtime, aucune base de données et
aucun processus — mais il exige **quatre choses de son serveur**, dont deux sans lesquelles rien
ne s'affiche. Chaque section dit le symptôme exact si l'exigence manque, parce qu'aucune ne
produit de message qui la nomme.

Recettes prêtes à coller, dans ce même dossier :

| Serveur | Fichier | Actif tout seul ? |
| --- | --- | --- |
| nginx | \`nginx.conf.example\` | non — à recopier dans votre vhost |
| Apache | \`.htaccess\` | **oui**, si \`AllowOverride\` le permet (voir §9) |

---

## 1. 🛑 Le type MIME de \`.mjs\` — BLOQUANT

**L'exigence.** Le serveur doit rendre les fichiers \`.mjs\` avec un type MIME JavaScript.

**Pourquoi.** Le moteur cartographique (MapLibre GL JS 6, version 6.22 au moins) est *ESM-only* :
il est livré sous forme de modules \`.mjs\`, dans \`vendor/maplibre-gl/\`. Or la table de types par défaut de nginx
ne connaît que \`.js\` — un \`.mjs\` part donc en \`application/octet-stream\`, et les navigateurs
**refusent d'exécuter un module servi sous un type non-JavaScript**. C'est une règle stricte de
la spécification HTML, pas une préférence : il n'y a pas de repli, pas d'avertissement, et
\`X-Content-Type-Options: nosniff\` (§7) la rend définitive.

**Le symptôme.** La page se charge, le fond et le styles s'affichent, **le spinner tourne
indéfiniment**. En console :

\`\`\`
global.mjs:1  Failed to load module script: Expected a JavaScript-or-Wasm module script
              but the server responded with a MIME type of "application/octet-stream".
\`\`\`

**Et le type de \`.geojson\`.** Les données des couches sont des fichiers \`.geojson\`, que la table
par défaut de nginx ne connaît pas non plus : ils partent en \`application/octet-stream\`. Les deux
recettes fournies les déclarent en \`application/json\` ; une recette écrite à la main doit le faire
aussi.

⚠️ Les erreurs suivantes — \`maplibregl is not defined\`, \`MapLibre adapter not found\`,
\`Failed to load layer\` répété, \`map is not ready\` — sont toutes des **conséquences**. Ne pas les
instruire : elles disparaissent toutes avec celle-ci.

**La vérification**, avant même de recharger la page :

\`\`\`bash
curl -sI https://VOTRE-HOTE/vendor/maplibre-gl/global.mjs | grep -i content-type
\`\`\`

Attendu : \`content-type: text/javascript\`. Tant que la réponse est \`application/octet-stream\`,
inutile d'aller plus loin — rien d'autre ne peut fonctionner.

---

## 2. 🛑 HTTPS — BLOQUANT

**L'exigence.** Servir en HTTPS, avec un certificat reconnu par le navigateur.

**Pourquoi.** Trois raisons indépendantes, dont la première suffit :

1. La politique de sécurité de la page déclare \`upgrade-insecure-requests\`. Sur un serveur en
   HTTP nu, le navigateur réécrit **toutes** les sous-ressources en \`https://\` ; si le port 443
   n'écoute pas, chacune échoue en \`ERR_CONNECTION_REFUSED\`.
2. Le *service worker* (mode hors-ligne, mise en cache) n'existe pas hors contexte sécurisé.
3. \`crypto.randomUUID()\` (identifiants des photos de l'éditeur) et
   \`navigator.storage.persist()\` (protection du stockage local), non plus.

⚠️ \`localhost\` est exempté par les navigateurs — c'est pourquoi un dossier qui fonctionne en
local peut échouer une fois déployé, sans que rien n'ait changé dans le dossier.

**Le symptôme.** Page blanche, console pleine de \`net::ERR_\` sur des URL en \`https://\` alors que
la barre d'adresse affiche \`http://\`.

Un certificat **auto-signé** produit un symptôme voisin mais distinct : la navigation passe après
acceptation de l'exception, et l'enregistrement du service worker échoue quand même.

---

## 3. Le slash final, et le fichier d'index

**L'exigence.** \`index.html\` doit être servi pour le répertoire, et une URL de répertoire sans
slash final doit être redirigée vers la même avec slash.

**Pourquoi.** Tous les chemins de \`index.html\` sont **relatifs** — c'est délibéré, cela rend le
dossier déployable dans un sous-répertoire sans le reconstruire. Mais un chemin relatif se résout
contre l'URL du document : servi à \`https://hote/carte\` (sans slash), le document a pour base
\`https://hote/\`, et **toutes** les références partent vers le parent.

**Le symptôme.** \`403 Forbidden\` ou un listing de répertoire s'il manque la directive d'index ;
une page blanche et une console pleine de 404 s'il manque le slash.

---

## 4. \`gzip_static\` — non bloquant, mais tout est déjà là

**L'exigence.** Activer le service des fichiers pré-compressés.

**Pourquoi.** Chaque artefact texte de ce dossier est accompagné d'un jumeau \`.gz\` **déjà
produit**. Sans la directive, ces fichiers existent et ne sont **jamais servis** : l'original part
sur le fil. Le plus gros module du moteur est plus de quatre fois plus léger compressé.

**Le symptôme.** Aucun — c'est précisément le problème. Rien ne casse, le transfert est simplement
quatre fois plus lourd que ce que le dossier permet.

⚠️ Des jumeaux \`.br\` (Brotli) sont également produits. Les servir demande \`ngx_brotli\`, un module
tiers qui exige une recompilation de nginx. **Ces fichiers n'ont jamais été éprouvés** par le
projet, qui ne dispose pas de ce module : ne pas les supposer servis au motif qu'ils existent.

---

## 5. Ne pas installer de repli « SPA »

**L'exigence.** Un fichier absent doit rendre un vrai **404**. Ne PAS écrire
\`try_files $uri /index.html;\`.

**Pourquoi.** Ce n'est pas une application à routes côté client : elle n'a rien à rattraper. Et un
repli global est activement nuisible ici — le service worker pré-cache une liste d'URL avec
\`cache.addAll()\`, qui est **tout-ou-rien**. Avec un repli, une URL manquante rend du HTML avec un
code 200 : le pré-cache **réussit** en enregistrant du HTML à la place d'un script, et le mode
hors-ligne est silencieusement corrompu. Sans repli, il échoue franchement et l'application
continue en ligne.

**Le symptôme, avec le repli** : tout fonctionne en ligne, et l'application est cassée hors ligne
— le pire ordre de découverte possible. En console : \`Uncaught SyntaxError: Unexpected token '<'\`.

---

## 6. Ne pas normaliser les chaînes de requête

**L'exigence.** \`dist/geoleaf.esm.js?v=71b6e192\` doit rester distinct de \`dist/geoleaf.esm.js\`.

**Pourquoi.** Le suffixe \`?v=\` est une empreinte de contenu, et le service worker met en cache
**avec** la clé exacte. Un CDN ou un proxy qui retire ou réordonne la chaîne de requête produit un
raté de cache permanent.

**Le symptôme.** L'application fonctionne en ligne, ne démarre jamais hors ligne, et le journal du
service worker signale un pré-cache en échec à chaque chargement.

---

## 7. En-têtes de sécurité

Aucun n'empêche le boot ; tous sont recommandés, et **seul le serveur peut les poser** — pour la
plupart, une balise \`<meta>\` ne fonctionne pas. Les deux recettes les envoient sur chaque
réponse.

| En-tête | Valeur | Ce qu'il tient |
| --- | --- | --- |
${SHARED_CONTRACT.securityHeaders
    .map(
        (h) =>
            `| \`${h.name}\` | \`${h.name === CSP_HEADER ? `<politique de la page>; ${h.value}` : h.value}\` | ${HEADER_PURPOSE[h.name]} |`
    )
    .join("\n")}
| \`Strict-Transport-Security\` | \`max-age=31536000\` | n'a d'effet qu'en HTTPS ; voir la mise en garde ci-dessous |

🛑 **Piège nginx, qui a déjà coûté.** \`add_header\` **ne s'hérite pas** : un bloc \`location\` ou
\`server\` qui déclare son propre \`add_header\` perd **tous** ceux du bloc parent. Un oubli sur un
seul bloc est donc un trou complet, et parfaitement silencieux.

### Ce que le serveur ne rend pas, et le jeu de caractères

Les deux recettes répondent **404** à tout chemin qui passe par un nom commençant par un point
(\`.git\`, \`.env\`, \`.htaccess\`), sauf \`.well-known\`, et aux deux fichiers écrits pour vous,
\`SERVEUR.md\` et \`nginx.conf.example\`. 🛑 Un dossier déposé par \`git clone\` porte un \`.git\` :
sans ce refus, l'historique entier du dépôt se télécharge, et parfois le jeton inscrit dans son
adresse. À vérifier, surtout si vous écrivez votre recette :
\`curl -sI https://VOTRE-HOTE/.git/HEAD\` → 404 ou 403.

Elles annoncent aussi le **jeu de caractères** de chaque texte (\`charset=${CHARSET.name}\`) : sans lui, un
navigateur peut en deviner un autre, et lire dans un fichier ce qui n'y est pas.

### La politique de contenu, en en-tête

La page porte sa politique de contenu en \`<meta>\`. Les recettes l'envoient **aussi** en en-tête,
à l'identique, suivie de \`${FRAME_POLICY}\`, pour deux raisons :

- **un worker prend la politique de la réponse de SON fichier, jamais celle de la page.** Sous une
  balise seule, les workers de la carte et le service worker (mode hors-ligne) ne sont tenus par
  aucune politique ;
- \`frame-ancestors\` est ignoré dans une balise.

Politique envoyée :

\`\`\`
${HEADER_POLICY}
\`\`\`

🛑 **Elle est large, et c'est à vous de la resserrer.** \`connect-src 'self' https: wss:\` et
\`img-src … https:\` laissent la page joindre **n'importe quel** hôte en HTTPS : l'application ne
peut pas connaître d'avance les hôtes que nomment vos profils. Si un script était injecté dans la
page, rien ne l'empêcherait d'envoyer ce qu'il lit où il veut. Une fois vos hôtes connus,
remplacez la politique par le gabarit que chaque recette porte en commentaire :

\`\`\`
${TEMPLATE_POLICY}
\`\`\`

- \`VOS-FONDS\`, \`VOS-DONNEES\`, \`VOTRE-TEMPS-REEL\` sont des emplacements : listez-y les hôtes
  des fonds de carte, des données et des services (itinéraire, recherche d'adresse, relief, flux
  temps réel) que vos profils et les greffons activés nomment. Un hôte oublié se voit tout de
  suite : la console nomme la directive et l'adresse refusée.
- **Les deux politiques s'appliquent, et c'est leur intersection qui vaut** : resserrer l'en-tête
  suffit, la balise de la page n'a pas à changer. Pour la même raison, un en-tête qui RETIRE une
  directive de la page ne l'élargit pas.
- Il n'y a **qu'une ligne à changer** par recette : nginx tient la politique dans une variable
  (\`${NGINX_POLICY_VARIABLE}\`) que chaque bloc renvoie.

### Qui peut afficher la page dans un cadre

**Le même site, et lui seul** : \`X-Frame-Options: ${FRAME_LEGACY}\` et \`${FRAME_POLICY}\` disent
la même règle, le premier pour les navigateurs anciens. Les deux se changent **ensemble** : deux
en-têtes qui se contredisent donnent une réponse par navigateur. Pour afficher la carte dans une
page d'un AUTRE site, élargissez \`frame-ancestors\` à l'adresse de ce site et **retirez**
\`X-Frame-Options\`, qui ne sait pas nommer un site.

### Deux en-têtes qui demandent un regard

- \`Cross-Origin-Resource-Policy: same-origin\` interdit à la page d'un autre site de charger vos
  fichiers par une balise. ⚠️ Si ce serveur sert ses profils à une application hébergée ailleurs
  (§10), passez-le à \`cross-origin\` sur \`profiles/\` : une image de légende demandée par une
  balise serait refusée.
- \`Permissions-Policy\` laisse à la page la position de l'appareil et le plein écran, et coupe
  caméra, micro, paiement et USB, que l'application ne demande jamais.

🛑 **HSTS engage — mesurez sa portée avant de servir.** Les recettes posent
\`Strict-Transport-Security: max-age=31536000\` (un an, **sans** \`includeSubDomains\` ni \`preload\`).
Une fois reçu, le navigateur refuse tout accès HTTP à cet hôte pendant \`max-age\` : c'est la
protection recherchée, mais elle est **difficile à défaire** si le certificat expire ou si l'hôte
doit repasser en HTTP. Ne le servez donc **qu'une fois le HTTPS confirmé stable** — sinon retirez
la ligne jusque-là. Le renforcement (\`; includeSubDomains\`, qui couvre TOUS les sous-domaines,
puis \`; preload\`, quasi irréversible) se décide séparément et après coup.

---

## 8. Cache-Control

| Ressource | En-tête | Motif |
| --- | --- | --- |
| \`dist/**\` — scripts, feuilles, polices, images (\`.mjs\`, \`.js\`, \`.css\`, \`.woff\`, \`.woff2\`, \`.png\`, \`.svg\`) | \`${CACHE_YEAR}\` | chaque fichier est nommé par son contenu, ou demandé avec son jeton (\`?v=\`) — et c'est le SEUL dossier dans ce cas |
| \`vendor/**\` | \`${CACHE_REVALIDATE}\` | le moteur de carte : noms STABLES, importés l'un par l'autre — revalidé à chaque visite (un \`304\` s'il n'a pas changé), sans quoi une montée de version n'arrive pas |
| \`icons/**\` | \`${CACHE_DAY}\` | icônes de l'application : noms stables, changent rarement |
| \`index.html\`, \`init.js\`, \`manifest.json\` | \`no-cache\` | référencent les artefacts empreintés |
| \`sw-core.js\` | \`no-cache\` | le navigateur doit voir les mises à jour du worker |
| \`profiles/geoleaf.config.json\` | **\`no-cache\`, obligatoire** | il porte \`data.profileVersion\` — voir l'encadré |
| \`profiles/**\` (autres) | \`${CACHE_HOUR}\` (ou \`no-cache\`) | données métier, selon votre fréquence — sprites d'icônes compris |

⚠️ **Un an ne s'accorde qu'à ce qui est demandé par son contenu.** Une règle écrite par
EXTENSION (\`\\.(js|css|png|svg)$\`) épingle aussi le moteur, les icônes et le sprite de vos
profils, qui gardent leur nom d'une version à l'autre : un visiteur déjà venu garde l'ancien
jusqu'à l'échéance, et \`curl\` rend le nouveau. Les deux recettes fournies épinglent par
DOSSIER ; si vous écrivez la vôtre, ne revenez pas à l'extension.

🛑 **Le fichier racine des profils ne se met JAMAIS en cache longtemps, et ce n'est pas une
préférence.** \`profiles/geoleaf.config.json\` porte \`data.profileVersion\`, l'empreinte qui
déclenche le rafraîchissement de tout le reste du profil. **On ne peut pas invalider par un jeton
le fichier qui PORTE ce jeton** : s'il est épinglé, la nouvelle empreinte n'arrive jamais et
l'ensemble du mécanisme est défait — profil, sections, configs de couche et bundle restent servis
depuis le cache du navigateur aussi longtemps que dure votre en-tête.

⚠️ **Mesuré, et le symptôme ne ressemble pas à sa cause** : chez un intégrateur dont le serveur
envoyait \`max-age=604800\` sur ses fichiers statiques, un réglage modifié était servi
correctement par le serveur — vérifié au \`curl\` — et restait invisible dans la page **sept
jours**. Ni un vidage de cache serveur ni une régénération n'y changeaient rien ; seule la
navigation privée montrait la vérité. Les deux recettes fournies posent la règle ; si vous
écrivez la vôtre, ne l'omettez pas.

⚠️ Ne pas reprendre le \`no-store\` du serveur de développement du projet : il est délibéré, et
local.

---

## 9. Spécificités Apache

Le \`.htaccess\` fourni couvre les mêmes points. Quatre réserves :

- **Il est inerte si \`AllowOverride None\`** — le cas par défaut de nombreuses configurations.
  Le fichier est alors présent, lu par personne, et l'application échoue comme s'il était absent.
  À vérifier dans le vhost avant de conclure.
- **Désactiver \`MultiViews\`.** Avec \`Options +MultiViews\`, la présence de \`fichier.js.gz\` à côté
  de \`fichier.js\` peut faire servir l'archive sans l'en-tête \`Content-Encoding\` correspondant.
  Symptôme : \`Uncaught SyntaxError: Invalid or unexpected token\`. Le \`.htaccess\` fourni la
  désactive explicitement.
- 🛑 **Sans \`mod_headers\`, AUCUN en-tête de sécurité ne part, et rien ne le dit.** Leur bloc est
  sous \`<IfModule mod_headers.c>\` pour que le dossier démarre partout ; le module absent, le bloc
  est sauté en silence — ni sécurité d'en-têtes, ni \`Cache-Control\`, ni jumeaux \`.gz\`. À
  vérifier sur la réponse, pas dans la configuration :
  \`curl -sI https://VOTRE-HOTE/ | grep -i x-content-type-options\` — une sortie vide = module
  absent (\`a2enmod headers\`, ou la case équivalente chez votre hébergeur).
- **La redirection vers HTTPS est active** (elle demande \`mod_rewrite\`). Elle laisse passer
  \`localhost\`, et une requête qu'un proxy ou un CDN a déjà reçue en HTTPS
  (\`X-Forwarded-Proto: https\`). Si votre amont termine le TLS **sans** poser cet en-tête, la
  redirection tourne en boucle (\`ERR_TOO_MANY_REDIRECTS\`) : retirez ce bloc, la redirection
  appartient alors à l'amont.

---

## 10. Profils servis par un autre serveur — optionnel

Les profils peuvent vivre ailleurs que l'application : un dossier de profil se copie tel quel sur
un autre serveur, et \`profiles/geoleaf.config.json\` (ici) le désigne par une adresse absolue :

\`\`\`json
{ "data": { "activeProfile": "amerique", "profilesBasePath": "https://profils.example.org/geoleaf" } }
\`\`\`

Le profil est alors lu à \`<profilesBasePath>/<activeProfile>/profile.json\` : le dossier distant
porte **le nom exact de l'identifiant du profil**, et **une seule base** vaut pour tous les profils
de l'application. Les chemins des couches restent relatifs, rien n'est à réécrire. Le slash final de
la base est indifférent.

Ce que le serveur **distant** doit tenir :

- 🛑 **CORS** : \`Access-Control-Allow-Origin\` sur **tous** ses fichiers, avec l'origine de
  l'application (ou \`*\`). Sans lui, le navigateur refuse la réponse et le profil échoue au
  démarrage, écran d'échec à l'appui.
- 🛑 **HTTPS** : la politique de contenu de la page n'autorise que \`connect-src 'self' https:\`.
  Un serveur de profils en \`http:\` est refusé.
- **\`Cross-Origin-Resource-Policy: cross-origin\`** (ou pas d'en-tête) sur ses fichiers : les
  recettes de CE dossier posent \`same-origin\`, ce qui convient à l'application et pas à un
  serveur dont le métier est d'être lu d'ailleurs.
- **\`application/json\`** pour les \`.json\` : un autre type est refusé, pour qu'une page HTML
  servie à la place d'un JSON ne passe jamais pour une configuration.
- **Le cache** : \`data.profileVersion\` n'est pas calculé pour une base distante — le déploiement
  ne connaît pas ces fichiers. Posez-le vous-même dans ce fichier à chaque modification du profil
  (une empreinte, un numéro de révision), ou servez les fichiers du profil en \`no-cache\`. Sinon,
  un \`max-age\` long fige le profil dans les navigateurs déjà ouverts.
- **Le sélecteur de profils** : la liste \`data.availableProfiles\` n'est pas récoltée pour une
  base distante. Écrivez-la ici à la main si le sélecteur doit proposer un choix.
- **Hors ligne** : si le profil déclare ses origines de données, l'origine du serveur de profils
  doit y figurer, sinon le service worker ne met pas ses fichiers en cache.

Un lien de données vers une autre source s'écrit en URL absolue dans \`data.file\` ou
\`data.dataUrl\` : il est utilisé tel quel. Un chemin commençant par \`/\` vise la racine du
serveur **de l'application**, pas celle du serveur de profils.

---

## Ordre de diagnostic recommandé

Si l'application ne démarre pas, dans cet ordre — chaque étape rend la suivante lisible :

1. \`curl -sI https://VOTRE-HOTE/\` → 200, et \`content-type: text/html\`.
2. \`curl -sI https://VOTRE-HOTE/vendor/maplibre-gl/global.mjs\` → \`content-type: text/javascript\`
   (§1). **C'est la cause la plus fréquente, de très loin.**
3. Console du navigateur, **première ligne rouge seulement** — les suivantes en découlent presque
   toujours.
4. Onglet réseau, filtre sur les échecs : un 404 nomme le chemin qui manque.
`;

const NGINX_CONF_EXAMPLE = `# ── GeoLeaf — recette nginx ───────────────────────────────────────────────────
#
# À recopier dans votre configuration. Les deux premières directives sont les seules
# sans lesquelles l'application NE DÉMARRE PAS. Détail et symptômes : SERVEUR.md.
#
# ⚠️ nginx N'HÉRITE PAS \`add_header\` : un bloc qui déclare le sien perd tous ceux du
# parent. Si vous ajoutez un \`location\` avec un \`add_header\`, il faut y REPOSER les
# en-têtes de sécurité ci-dessous.

# 🛑 SANS CETTE LIGNE, RIEN NE BOOTE.
#
# La table \`mime.types\` de nginx ne connaît que \`js\`. Le moteur cartographique
# (MapLibre GL JS 6) est ESM-only et entièrement livré en \`.mjs\` : servi en
# \`application/octet-stream\`, le navigateur REFUSE de l'exécuter — « Strict MIME type
# checking is enforced for module scripts ». Symptôme : spinner infini.
#
# À placer au niveau \`http\` (s'applique à tous les vhosts). Dans un \`server\`, le bloc
# REMPLACE la table de types héritée au lieu de la compléter : y ajouter alors
# \`include mime.types;\` en première ligne, sans quoi \`.js\`, \`.css\` et \`.html\` perdent le leur.
#
# Vérification :
#   curl -sI https://VOTRE-HOTE/vendor/maplibre-gl/global.mjs | grep -i content-type
#   → attendu : content-type: text/javascript
types {
    ${nginxType("mjs")}
    # Les données des couches. nginx ne connaît pas l'extension : sans cette ligne un
    # \`.geojson\` part en \`application/octet-stream\`.
    ${nginxType("geojson")}
    # Les autres fichiers d'un profil que nginx ne connaît pas : un type qui n'est pas un document.
${PROFILE_TYPES.map((t) => `    ${t.type} ${t.extensions.join(" ")};`).join("\n")}
}

# Sert les jumeaux \`.gz\` déjà présents à côté de chaque artefact texte. Sans cette
# directive ils existent et ne sont JAMAIS servis : l'original brut part sur le fil.
# (Les \`.br\` demandent \`ngx_brotli\`, un module tiers — voir SERVEUR.md §4.)
gzip_static on;

server {
    listen 443 ssl;
    http2 on;
    server_name VOTRE-HOTE;

    # 🛑 HTTPS N'EST PAS OPTIONNEL. La page déclare \`upgrade-insecure-requests\` : en
    # HTTP nu, le navigateur réécrit toutes les sous-ressources en https:// et chacune
    # échoue. Le service worker et crypto.randomUUID() exigent un contexte sécurisé.
    ssl_certificate     /chemin/vers/fullchain.pem;
    ssl_certificate_key /chemin/vers/privkey.pem;

    root /chemin/vers/ce/dossier;
    index index.html;

    # 🛑 Politique de contenu, écrite UNE fois et renvoyée par chaque bloc ci-dessous.
    # C'est celle de la page, suivie de \`${FRAME_POLICY}\`. Elle part en en-tête parce qu'un
    # worker prend la politique de la réponse de SON fichier : sous la seule balise de la
    # page, les workers de la carte et le service worker ne sont tenus par rien.
    set ${NGINX_POLICY_VARIABLE} "${HEADER_POLICY}";
    # ⚠️ GABARIT RESSERRÉ — \`https:\` laisse la page joindre n'importe quel hôte. Une fois les
    # hôtes de vos profils connus, remplacez la ligne ci-dessus par celle-ci, complétée
    # (détail et emplacements : SERVEUR.md §7) :
    # set ${NGINX_POLICY_VARIABLE} "${TEMPLATE_POLICY}";

    # En-têtes de sécurité. Aucun n'empêche le boot ; tous sont recommandés, et seul le
    # serveur peut les poser. \`X-Frame-Options\` et \`frame-ancestors\` disent la MÊME règle
    # (le même site seulement) : ils se changent ensemble.
${nginxSecurity("    ")}
    # HSTS — engage l'hôte en HTTPS pour \`max-age\` (un an ici). C'est la protection
    # voulue, mais elle est DIFFICILE À DÉFAIRE si le certificat expire ou si l'hôte doit
    # repasser en HTTP : RETIREZ cette ligne tant que votre HTTPS n'est pas confirmé stable.
    # Renforcement à décider SÉPARÉMENT : \`; includeSubDomains\` (touche TOUS les
    # sous-domaines) puis \`; preload\` (quasi irréversible). Sans effet, et sans risque, en HTTP.
    add_header Strict-Transport-Security "max-age=31536000" always;

    # Chaque texte annonce son jeu de caractères : sans lui, un navigateur peut en deviner un
    # autre, et lire dans le fichier ce qui n'y est pas.
    charset ${CHARSET.name};
    charset_types ${CHARSET.types.join(" ")};

    # 🛑 JAMAIS SERVIS, et ces deux blocs restent LES PREMIERS : nginx retient la PREMIÈRE
    # location à expression régulière qui matche, et \`/profiles/…/.git/\` matche aussi un bloc
    # ci-dessous. D'abord tout nom commençant par un point, où qu'il soit — un dossier déposé
    # par \`git clone\` porte un \`.git\`, donc tout l'historique, parfois un jeton d'accès — sauf
    # \`.well-known\` (certificats). Puis les deux fichiers écrits pour vous, pas pour un visiteur.
    location ~ ${REFUSED_PATTERNS.hidden} {
        return 404;
    }
    location ~* ${REFUSED_PATTERNS.keepers} {
        return 404;
    }

    # ⚠️ NE PAS remplacer par \`try_files $uri /index.html\`. Ce n'est pas une application
    # à routes côté client, et un repli global fait RÉUSSIR le pré-cache du service
    # worker sur du HTML — le mode hors-ligne est alors silencieusement corrompu.
    location / {
        try_files $uri $uri/ =404;
    }

    # Point d'entrée, bootstrap, manifeste et service worker : toujours revalidés — ils
    # référencent tout le reste, par nom ou par jeton de contenu.
    # 🛑 CE BLOC DOIT RESTER LE PREMIER après les deux refus ci-dessus. nginx retient la
    # PREMIÈRE location à expression régulière qui matche : écrit sous le bloc des extensions,
    # \`init.js\` et \`sw-core.js\` — deux \`.js\` — partaient en \`immutable\` pour un an, et ce bloc n'était jamais atteint.
    location ~* /(index\\.html|init\\.js|manifest\\.json|sw-core\\.js)$ {
        add_header Cache-Control "no-cache" always;
${nginxSecurity("        ")}
        add_header Strict-Transport-Security "max-age=31536000" always;
    }

    # 🛑 Racine des profils : JAMAIS de cache long. Ce fichier porte \`data.profileVersion\`,
    # l'empreinte qui invalide tout le reste du profil — on ne peut pas invalider par un jeton
    # le fichier qui porte ce jeton. Épinglé, il défait le mécanisme entier (SERVEUR.md §8).
    # ⚠️ Ce bloc doit rester AVANT le suivant : nginx retient la PREMIÈRE regex qui matche.
    location ~* /profiles/geoleaf\\.config\\.json$ {
        add_header Cache-Control "no-cache" always;
${nginxSecurity("        ")}
        add_header Strict-Transport-Security "max-age=31536000" always;
    }

    # Données de profil : revalidées à l'heure — JSON, GeoJSON, et le sprite d'icônes que
    # vous réécrivez quand vous ajoutez un symbole. Sans ce bloc elles tombent dans
    # \`location /\` SANS aucun \`Cache-Control\`, et le navigateur applique alors son
    # heuristique — plusieurs jours sur un fichier ancien (SERVEUR.md §8).
    # ⚠️ AVANT le bloc \`/icons/\` : un sprite vit sous \`profiles/<id>/icons/\`.
    location ~* /profiles/ {
        add_header Cache-Control "${CACHE_HOUR}" always;
${nginxSecurity("        ")}
        add_header Strict-Transport-Security "max-age=31536000" always;
    }

    # Moteur de carte : ses fichiers gardent leur NOM d'une version à l'autre et s'importent
    # l'un l'autre par ce nom — aucun jeton ne peut les marquer. Revalidés à chaque visite :
    # un \`304\` tant que rien n'a changé, le nouveau moteur dès qu'il est déposé.
    location ~* /vendor/ {
        add_header Cache-Control "${CACHE_REVALIDATE}" always;
${nginxSecurity("        ")}
        add_header Strict-Transport-Security "max-age=31536000" always;
    }

    # Icônes de l'application : noms stables, changent rarement — une journée.
    location ~* /icons/ {
        add_header Cache-Control "${CACHE_DAY}" always;
${nginxSecurity("        ")}
        add_header Strict-Transport-Security "max-age=31536000" always;
    }

    # Artefacts empreintés : leur nom, ou le jeton \`?v=\` de leur URL, change avec leur
    # contenu — donc cache maximal.
    # 🛑 BORNÉ À \`/dist/\`, et ce n'est pas une préférence : c'est le seul dossier dont
    # chaque fichier est demandé par son contenu. Écrit par extension seule, ce bloc épinglait
    # un an le moteur, les icônes et les sprites — des fichiers au nom stable, que rien ne
    # peut invalider.
    # Le motif couvre \`.mjs\` — un \`\\.(js|css)$\` ne le matcherait PAS.
    # ⚠️ Cache-Control SANS \`always\` ici, et seulement ici : \`always\` le pose aussi sur un 404,
    # que le navigateur garderait un an, \`immutable\`, au-delà du déploiement qui apporte le fichier.
    location ~* /dist/.*\\.(mjs|js|css|woff2?|png|svg)$ {
        add_header Cache-Control "${CACHE_YEAR}";
${nginxSecurity("        ")}
        add_header Strict-Transport-Security "max-age=31536000" always;
    }
}

# Redirection HTTP → HTTPS. Elle rend aussi le slash final, dont l'absence casse tous
# les chemins relatifs du document (SERVEUR.md §3).
server {
    listen 80;
    server_name VOTRE-HOTE;
    return 301 https://$host$request_uri;
}
`;

const HTACCESS = `# ── GeoLeaf — recette Apache ──────────────────────────────────────────────────
#
# ⚠️ CE FICHIER EST INERTE SI \`AllowOverride None\` — le cas par défaut de beaucoup de
# configurations. Il est alors présent, lu par personne, et l'application échoue
# exactement comme s'il était absent. À vérifier dans le vhost AVANT de conclure.
#
# Détail de chaque exigence et de son symptôme : SERVEUR.md.

# 🛑 SANS CETTE LIGNE, RIEN NE BOOTE.
#
# Le moteur cartographique (MapLibre GL JS 6) est ESM-only et entièrement livré en
# \`.mjs\`. Servi sous un type non-JavaScript, le navigateur REFUSE de l'exécuter —
# « Strict MIME type checking is enforced for module scripts ». Symptôme : spinner
# infini, et une console dont seule la PREMIÈRE ligne rouge est la cause.
${apacheType("mjs")}

# Les données des couches. Apache ne connaît pas l'extension : mesuré, un \`.geojson\` partait
# SANS \`Content-Type\`, alors que son jumeau \`.gz\` partait typé — deux réponses pour un
# même fichier, selon ce que le client accepte.
${apacheType("geojson")}
# Les autres fichiers d'un profil qu'Apache ne connaît pas : un type qui n'est pas un document.
${PROFILE_TYPES.map((t) => `AddType ${t.type} ${t.extensions.map((e) => `.${e}`).join(" ")}`).join("\n")}

# Chaque texte annonce son jeu de caractères : sans lui, un navigateur peut en deviner un
# autre, et lire dans le fichier ce qui n'y est pas.
AddDefaultCharset ${CHARSET.name}
AddCharset ${CHARSET.name} ${CHARSET.extensions.map((e) => `.${e}`).join(" ")}

# 🛑 JAMAIS SERVIS : tout nom commençant par un point, où qu'il soit — un dossier déposé par
# \`git clone\` porte un \`.git\`, donc tout l'historique, parfois un jeton d'accès — sauf
# \`.well-known\` (certificats) ; puis les deux fichiers écrits pour vous, pas pour un visiteur.
RedirectMatch 404 "${REFUSED_PATTERNS.hidden}"
RedirectMatch 404 "(?i)${REFUSED_PATTERNS.keepers}"

# ⚠️ MultiViews doit rester désactivé. Avec lui, la présence de \`fichier.js.gz\` à côté
# de \`fichier.js\` peut faire servir l'archive sans son \`Content-Encoding\` —
# « Uncaught SyntaxError: Invalid or unexpected token ».
Options -MultiViews -Indexes

DirectoryIndex index.html

# 🛑 HTTPS N'EST PAS OPTIONNEL — la page déclare \`upgrade-insecure-requests\`, le service
# worker exige un contexte sécurisé, et l'en-tête HSTS plus bas n'a aucun effet sur une
# réponse en HTTP : sans cette redirection, une première visite en \`http://\` y reste.
# AVANT la règle des jumeaux \`.gz\` : \`[L]\` arrête la lecture à la première qui s'applique.
# Passent sans redirection : \`localhost\`, et une requête qu'un proxy ou un CDN a déjà reçue
# en HTTPS (\`X-Forwarded-Proto\`). ⚠️ Un amont qui termine le TLS SANS poser cet en-tête fait
# tourner la redirection en boucle : retirer alors ce bloc (SERVEUR.md §9).
<IfModule mod_rewrite.c>
    RewriteEngine On
    RewriteCond %{HTTPS} !=on
    RewriteCond %{HTTP:X-Forwarded-Proto} !=https
    RewriteCond %{HTTP_HOST} !^(localhost|127\\.0\\.0\\.1)(:[0-9]+)?$
    RewriteRule ^ https://%{HTTP_HOST}%{REQUEST_URI} [R=301,L]
</IfModule>

# Sert les jumeaux \`.gz\` déjà présents. Sans ces règles ils existent et ne sont jamais
# servis. La réécriture est SOUS \`mod_headers\` : sans lui l'archive partirait sans son
# \`Content-Encoding\`, et le navigateur lirait du gzip comme du JavaScript.
<IfModule mod_headers.c>
    <IfModule mod_rewrite.c>
        RewriteEngine On
        RewriteCond %{HTTP:Accept-Encoding} gzip
        RewriteCond %{REQUEST_FILENAME}.gz -f
        RewriteRule ^(.*)$ $1.gz [QSA,L]
    </IfModule>
    <FilesMatch "\\.(mjs|js|css|json|geojson|svg|html)\\.gz$">
        Header set Content-Encoding gzip
        Header append Vary Accept-Encoding
    </FilesMatch>
</IfModule>
# 🛑 Les archives doivent conserver le type de l'ORIGINAL, pas celui de l'archive : un module
# servi \`application/x-gzip\` est REFUSÉ par le navigateur, comme un \`.mjs\` sans son type.
# \`ForceType\`, et non \`AddType .js.gz\` : Apache lit les extensions une à une, et celle de
# l'archive — \`.gz\`, que sa configuration par défaut associe à \`application/x-gzip\` —
# l'emporte sur celle de l'original. Mesuré : avec \`AddType\`, tout jumeau partait sous le
# type de l'archive.
<FilesMatch "\\.m?js\\.gz$">
    ForceType "text/javascript; charset=${CHARSET.name}"
</FilesMatch>
<FilesMatch "\\.css\\.gz$">
    ForceType "text/css; charset=${CHARSET.name}"
</FilesMatch>
<FilesMatch "\\.(json|geojson)\\.gz$">
    ForceType "application/json; charset=${CHARSET.name}"
</FilesMatch>
<FilesMatch "\\.svg\\.gz$">
    ForceType "image/svg+xml; charset=${CHARSET.name}"
</FilesMatch>
<FilesMatch "\\.html\\.gz$">
    ForceType "text/html; charset=${CHARSET.name}"
</FilesMatch>

# En-têtes de sécurité. Aucun n'empêche le boot ; seul le serveur peut les poser.
# 🛑 Sans \`mod_headers\`, ce bloc entier est sauté EN SILENCE : vérifier sur la réponse
# (\`curl -sI https://VOTRE-HOTE/ | grep -i x-content-type-options\`), pas ici.
# \`X-Frame-Options\` et \`frame-ancestors\` disent la MÊME règle (le même site seulement) :
# ils se changent ensemble. La politique de contenu est celle de la page, suivie de
# \`${FRAME_POLICY}\` : en en-tête, elle tient aussi les workers et le service worker.
<IfModule mod_headers.c>
${apacheSecurity("    ")}
    # ⚠️ GABARIT RESSERRÉ — \`https:\` laisse la page joindre n'importe quel hôte. Une fois les
    # hôtes de vos profils connus, remplacez la ligne Content-Security-Policy ci-dessus par
    # celle-ci, complétée (détail et emplacements : SERVEUR.md §7) :
    # Header always set ${CSP_HEADER} "${TEMPLATE_POLICY}"
    # HSTS — à activer une fois le HTTPS stable (voir la note de la recette nginx :
    # difficile à révoquer, renforcer par \`; includeSubDomains\`/\`; preload\` délibérément).
    Header always set Strict-Transport-Security "max-age=31536000"

    # Cache. 🛑 Les blocs jugent la LIGNE DE REQUÊTE (\`THE_REQUEST\`), pas le fichier servi, et
    # c'est délibéré : la réécriture ci-dessus sert \`init.js.gz\` à la place de \`init.js\`, et
    # un \`<FilesMatch "^init\\.js$">\` ne matche pas l'archive — la règle ne s'appliquerait
    # qu'aux clients qui refusent gzip. \`THE_REQUEST\` ne change pas avec la réécriture.
    # Demande Apache 2.4 (\`<If>\`). ⚠️ Apache applique ces blocs DANS L'ORDRE et le dernier
    # qui matche l'emporte : du plus général au plus précis.

    # Artefacts empreintés — BORNÉ À \`dist/\`, le seul dossier dont chaque fichier est demandé
    # par son contenu. Par extension seule, le moteur, les icônes et les sprites partaient
    # épinglés un an sous un nom stable (SERVEUR.md §8).
    <If "%{THE_REQUEST} =~ m#^\\S+ [^ ?]*/dist/[^ ?]*\\.(mjs|js|css|woff2?|png|svg)[ ?]#">
        Header set Cache-Control "${CACHE_YEAR}"
    </If>
    # Icônes de l'application : noms stables, changent rarement — une journée.
    <If "%{THE_REQUEST} =~ m#^\\S+ [^ ?]*/icons/#">
        Header set Cache-Control "${CACHE_DAY}"
    </If>
    # Moteur de carte : noms stables, importés l'un par l'autre — revalidé à chaque visite.
    <If "%{THE_REQUEST} =~ m#^\\S+ [^ ?]*/vendor/#">
        Header set Cache-Control "${CACHE_REVALIDATE}"
    </If>
    # Données de profil : revalidées à l'heure — JSON, GeoJSON et sprite d'icônes. Sans cette
    # règle elles n'ont AUCUN \`Cache-Control\` et le navigateur applique son heuristique.
    # ⚠️ APRÈS le bloc \`/icons/\` : un sprite vit sous \`profiles/<id>/icons/\`.
    <If "%{THE_REQUEST} =~ m#^\\S+ [^ ?]*/profiles/#">
        Header set Cache-Control "${CACHE_HOUR}"
    </If>
    # Point d'entrée, bootstrap, manifeste et service worker : toujours revalidés — ils
    # référencent tout le reste. Le motif prend aussi la requête sur le dossier (\`/\`), qui
    # sert \`index.html\`.
    <If "%{THE_REQUEST} =~ m#^\\S+ [^ ?]*/(index\\.html|init\\.js|manifest\\.json|sw-core\\.js)?[ ?]#">
        Header set Cache-Control "${CACHE_REVALIDATE}"
    </If>
    # 🛑 Racine des profils : elle porte \`data.profileVersion\`, l'empreinte qui invalide tout
    # le reste. On ne peut pas invalider par un jeton le fichier qui porte ce jeton — épinglé,
    # il défait le mécanisme entier. Ce bloc est le DERNIER pour cette raison.
    <If "%{THE_REQUEST} =~ m#^\\S+ [^ ?]*/profiles/geoleaf\\.config\\.json[ ?]#">
        Header set Cache-Control "${CACHE_REVALIDATE}"
    </If>
</IfModule>

# ⚠️ NE PAS ajouter de repli « SPA » (FallbackResource / RewriteRule vers index.html).
# Ce n'est pas une application à routes côté client, et un repli global fait RÉUSSIR le
# pré-cache du service worker sur du HTML : le mode hors-ligne est alors silencieusement
# corrompu, et le défaut ne se voit qu'une fois déconnecté.
`;

/**
 * Renders the three companion files of a deliverable variant.
 *
 * @returns {Record<string, string>} file name → content, ready to write.
 */
function serverContractFiles() {
    return {
        "SERVEUR.md": SERVEUR_MD,
        "nginx.conf.example": NGINX_CONF_EXAMPLE,
        ".htaccess": HTACCESS,
    };
}

module.exports = {
    NO_CONTRACT_VARIANTS,
    carriesServerContract,
    SERVER_CONTRACT_FILES,
    MJS_MIME_TOKEN,
    declaresMjsType,
    declaresProfilesRootNoCache,
    NO_CACHE_PATHS,
    declaredCacheControl,
    effectiveCacheControl,
    SECURITY_HEADER_TOKENS,
    missingSecurityHeaders,
    sentHeaderValues,
    frameContradictions,
    nginxLocationsMissingHeaders,
    redirectsToHttps,
    REFUSED_PATHS,
    SERVED_PATHS,
    refusesPath,
    CHARSET,
    textsWithoutCharset,
    pagePolicy,
    policyDirectives,
    FRAME_POLICY,
    serverContractFiles,
};
