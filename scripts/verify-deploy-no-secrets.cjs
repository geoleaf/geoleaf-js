#!/usr/bin/env node
"use strict";
/**
 * verify-deploy-no-secrets.cjs — no secret in what we SHIP.
 *
 * ## The hole this gate closes
 *
 * The repo had two secret nets, and a blind spot exactly between the two:
 *
 *   • `gitleaks` (`scripts/gitleaks-local.cjs`, `ci.yml`) scans **commit ranges**
 *     (`detect --log-opts`). It reads neither the working tree nor an untracked file.
 *   • `.gitignore` covers the **git** channel, and nothing else.
 *
 * `deploy/` is git-ignored. It is thus, structurally, out of both nets' reach — while
 * being precisely what ships to a client or a prod server. Measured on 2026-08-09:
 * `connector.local.js`, carrying a NON-EXPIRED `geoleaf_editor` JWT against a host
 * reachable from the Internet, was copied as-is to the root of `deploy-core`,
 * `deploy-full` and `deploy-coverage`, **plus** into their `.gz` and `.br`. Four
 * gates looked at `deploy/` — none looked at its CONTENT, they weighed bytes.
 *
 * ⚠️ **The reasoning that let it happen only measured execution.** `init.js`'s
 * `localhost` guard prevents the bootstrap from activating on a deployed origin. True,
 * and without effect: a secret is READ. `curl https://<host>/connector.local.js`
 * returned it in the clear, guard or not. This gate measures the other half, the one
 * nobody measured.
 *
 * ## What is verified
 *
 *   DNS-01  no DELIVERABLE variant contains a secret pattern (JWT, literal `Bearer` or
 *           `Basic`,
 *           assigned key/password in its script AND its JSON form, key in a query string,
 *           or in the path of an address, exact JSON key `token`/`secret`, home-made
 *           `X-Auth` header, private key, token with a publisher's prefix, credentials in
 *           an address) — in the raw file AND in its `.gz`/`.br` forms, because the token was also found in
 *           the `.gz`.
 *           ⚠️ Until 2026-12-24 the assigned-key pattern asked for `key:` — a script's
 *           form. A profile is JSON: the key is followed by a quote, and `{"password":
 *           "…"}` in a profile, the one place an integrator types a secret, went green.
 *   DNS-02  a deliverable variant does NOT contain `connector.local.js`, and its
 *           `index.html` NAMES it nowhere. Distinct from DNS-01, which looks for
 *           patterns: a bootstrap whose token took another shape would escape it, not
 *           an absence requirement.
 *           ⚠️ This invariant compared the file to an INERT STUB until 2026-08-09.
 *           The stub existed because `init.js` imported the file unconditionally; the
 *           gated tag in `index.html` removed that obligation, hence the stub, hence
 *           the comparison. Requiring an absence is stronger than verifying a shape:
 *           there is one way to be absent, and a thousand to look inert.
 *   DNS-03  no environment file (`.env*`) was copied into a variant.
 *   DNS-04  the scan is not empty — at least one variant, one file, one byte.
 *           Otherwise a `deploy/` rename would make this gate green and mute.
 *   DNS-05  no deliverable variant references a PROOF-BACKEND host
 *           (`lib/dev-backend.cjs`). ⚠️ It is NOT a secret, and that is why DNS-01
 *           could not see it: no token pattern, just an origin. Measured on
 *           2026-08-09 — four bindings to `qgis.geoleaf.dev`, mounted by
 *           `docker-compose.dev.yml` and resolved only by the machine's `hosts`
 *           file, lived in the profiles of `deploy-core` AND `deploy-full`. At a
 *           client's they could only fail, and nothing said so before operation.
 *           Since 2026-12-24 the rule also knows the CLASS that list cannot name: an
 *           address whose host resolves only on a workstation (`*.test`, `*.localhost`,
 *           `localhost`, a loopback address), outside the code folders — a profile bound
 *           to a development vhost or to a bench ships just as dead.
 *   DNS-06  every pattern of DNS-01 and the class of DNS-05 are run, at EACH run, against a
 *           forged witness that must bite and a legitimate neighbour that must not. A
 *           pattern edited into muteness reddens here, on the run that carries the edit,
 *           instead of going green on a deliverable it no longer reads.
 *   DNS-07  a file whose format this gate opens WAS opened: archive, PDF, tile, compressed
 *           twin (`lib/readable-parts.cjs`). Damaged, encrypted or over a bound of size or
 *           time, it is a defect. What the gate does not open at all — pixels, glyph
 *           outlines, other archives — is NAMED in its output.
 *           ⚠️ Until 2026-12-24 `.zip`, `.pdf` and `.pbf` were skipped by extension, as one
 *           number at the end of a green line: a key in a profile's archive shipped.
 *
 * ## `deploy-local` is the only place a secret is allowed to be
 *
 * The workstation variant (`npm run build:deploy:local`) receives the real bootstrap
 * — its reason to exist: concentrating in one NAMED directory, outside deliverables,
 * what used to be scattered across the three others. It is thus excluded from
 * DNS-01/02, and that exclusion is the repo's only place deciding what is
 * deliverable.
 *
 * ⚠️ **The exclusion goes by name, and there is nothing better to do.** A `deploy/`
 * is an artifact directory: nothing inside carries its own destination. The day a
 * non-deliverable variant is added, it is added HERE, and the default is the right
 * one — an unknown variant is treated as DELIVERABLE, hence scanned.
 *
 * Usage: node scripts/verify-deploy-no-secrets.cjs [folder of variants]
 * Exit: 0 if no secret in the deliverables, 1 otherwise.
 */

const fs = require("node:fs");
const path = require("node:path");

const { BENCH_DIR } = require("./lib/bench-dir.cjs");
const { readableParts } = require("./lib/readable-parts.cjs");
const { DEV_BACKEND_HOSTS, workstationHostsIn } = require("./lib/dev-backend.cjs");

const ROOT = path.resolve(__dirname, "..");
/** The repository's own `deploy/`; another folder of variants when one is given (guard test). */
const DEPLOY = path.resolve(process.argv[2] ?? path.join(ROOT, "deploy"));

const C = {
    red: "\x1b[31m",
    green: "\x1b[32m",
    yellow: "\x1b[33m",
    dim: "\x1b[2m",
    bold: "\x1b[1m",
    x: "\x1b[0m",
};

/**
 * Variants ALLOWED to carry a secret, because they are never shipped.
 *
 * `deploy-coverage` is NOT here, deliberately: it is copied from `deploy-core`
 * (`build-deploy-coverage.cjs`), so it mechanically inherits what a deliverable
 * carries. Excluding it would mean ceasing to watch a deliverable's copy.
 */
const NON_DELIVERABLE = new Set(["deploy-local", BENCH_DIR]);

/** Query parameters that carry a credential, by the names tile, data and routing services use. */
const KEY_PARAMETERS = [
    "key",
    "(?:x-)?api[_-]?key",
    "(?:access|app)[_-]?key",
    "(?:ocp-apim-)?subscription[_-]?key",
    "token",
    "(?:access|auth)[_-]?token",
    "app[_-]?(?:id|code)",
    "auth",
    "authorization",
    "bearer",
    "jwt",
    "secret",
    "client[_-]?secret",
    "password",
    "passwd",
    "pwd",
    "session[_-]?id",
    "credentials?",
    "signature",
    "sig",
];

/**
 * Secret patterns. Each carries its name: a red must say WHAT was recognized,
 * otherwise the first reaction is to suspect the gate rather than the artifact.
 *
 * ⚠️ Do not look for bare `token` nor bare `secret`: the deploy output legitimately
 * contains them (auth-mode declarations `"auth": "bearer"` in the profiles, variable
 * names in the bundles). A gate reddening on the legitimate gets disabled — the exact
 * trajectory already recorded for an over-broad lint rule.
 */
const PATTERNS = [
    {
        name: "JWT",
        re: /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g,
    },
    {
        name: "en-tête Authorization avec valeur littérale",
        re: /Authorization["'\s:]*[:=]?["'\s]*(?:Bearer|Basic)\s+[A-Za-z0-9._~+/-]{12,}/gi,
    },
    {
        // The closing quote of a JSON key sits between the name and the colon: `["']?` on
        // both sides is the whole difference between a script's form and a profile's.
        name: "clé ou mot de passe assigné à un littéral",
        re: /["']?\b(?:api[_-]?key|apikey|secret[_-]?key|client[_-]?secret|access[_-]?token|refresh[_-]?token|auth[_-]?token|password|passwd)["']?\s*[:=]\s*["'][^"'\s]{8,}["']/gi,
    },
    {
        // The exact JSON keys, quotes included, and a value without a space: a bare `token` or
        // `secret` is a variable's name, and a label is a sentence.
        name: "clé JSON « token » ou « secret » avec valeur littérale",
        re: /"(?:token|secret)"\s*:\s*"[^"\s]{12,}"/gi,
    },
    {
        name: "en-tête d'authentification maison avec valeur littérale",
        re: /["']x-auth(?:-token|-key|orization)?["']\s*[:=]\s*["'][^"'\s]{8,}["']/gi,
    },
    {
        // A literal value only: `?key=${k}` and `?key=`+k carry none, and are how code writes it.
        name: "clé ou jeton dans une chaîne de requête",
        re: new RegExp(`[?&](?:${KEY_PARAMETERS.join("|")})=[A-Za-z0-9._~%-]{12,}`, "gi"),
    },
    {
        // After the segment that names it, and only when it looks drawn — a digit and a letter,
        // no dot: after `/key/`, a folder or a page is the ordinary case.
        name: "clé dans le chemin d'une adresse",
        re: /\/(?:api[_-]?key|access[_-]?token|key|token|secret|signature)\/(?=[\w~=-]*\d)(?=[\w~=-]*[a-z])[\w~=-]{16,}(?=[/?#"'`\s]|$)/gi,
    },
    {
        name: "clé privée (PEM)",
        re: /-----BEGIN [A-Z0-9 ]{0,40}PRIVATE KEY-----/g,
    },
    {
        name: "jeton à préfixe d'éditeur",
        re: /\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{40,}|glpat-[A-Za-z0-9_-]{20,}|npm_[A-Za-z0-9]{36}|xox[abprs]-[A-Za-z0-9-]{10,}|AKIA[0-9A-Z]{16}|AIza[0-9A-Za-z_-]{35}|sk-[A-Za-z0-9]{20,}|[ps]k\.eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,})/g,
    },
    {
        name: "identifiants dans une adresse",
        re: /\b[a-z][a-z0-9+.-]*:\/\/[^\s/:@"'<>`\\]+:[^\s/@"'<>`\\]+@[^\s/"'`\\]+/gi,
    },
];

/**
 * Is this file CODE rather than data? The workstation-host class of DNS-05 is not read there:
 * a bundle legitimately writes `https://localhost` as the base it resolves a relative address
 * against, and a rule red on the legitimate gets disabled.
 *
 * @param {string} relInVariant Path inside the variant, `/` separators.
 * @returns {boolean}
 */
function isCodeFolder(relInVariant) {
    return /^(?:dist|vendor)\//.test(relInVariant);
}

/**
 * DNS-06 — forged witnesses, and the legitimate neighbours they must not be confused with.
 *
 * 🛑 **Every value below is FORGED, and assembled from fragments on purpose**: written whole,
 * a witness would be a secret-shaped literal in a tracked file, and the commit scanner
 * (`gitleaks`, default rules) would redden on the guard of the guard. The fragments are joined
 * at run time; nothing here ever was a credential.
 */
const FORGED = "FAUX" + "-" + "TEMOIN" + "-" + "0000";
const WITNESSES = [
    {
        pattern: "JWT",
        bites: ["ey" + "JFAUXFAUX0." + "FAUXFAUX0000." + "FAUXFAUX0000"],
        passes: ["eyJ.court.court"],
    },
    {
        pattern: "en-tête Authorization avec valeur littérale",
        bites: ["Authorization: Bea" + "rer " + FORGED, `"Authorization": "Ba` + `sic ${FORGED}"`],
        passes: ['"auth": "bearer"', '"auth": "basic"', "Authorization: Basic ${b64}"],
    },
    {
        pattern: "clé ou mot de passe assigné à un littéral",
        bites: [
            `{"pass` + `word":"${FORGED}"}`,
            `{ "api` + `Key": "${FORGED}" }`,
            `pass` + `word: '${FORGED}'`,
            `"client_` + `secret" : "${FORGED}"`,
        ],
        passes: [
            '"password": "Mot de passe"',
            'type:"password"',
            '"apiKey": ""',
            "apiKey:e.apiKey",
        ],
    },
    {
        pattern: "clé JSON « token » ou « secret » avec valeur littérale",
        bites: [`{"to` + `ken":"${FORGED}"}`, `"sec` + `ret" : "${FORGED}"`],
        passes: [
            '"token": ""',
            '"token": "Jeton du service"',
            '"token": "court"',
            "token:e.token",
            '"secretary": "aaaaaaaaaaaaaaaa"',
        ],
    },
    {
        pattern: "en-tête d'authentification maison avec valeur littérale",
        bites: [`"X-Au` + `th": "${FORGED}"`, `'x-auth-to` + `ken': '${FORGED}'`],
        passes: ['"X-Author": "Mattieu-Pottier"', '"X-Auth": ""', '"X-Auth": t'],
    },
    {
        pattern: "clé ou jeton dans une chaîne de requête",
        bites: [
            "https://tuiles.example/1/2/3.png?k" + "ey=" + FORGED,
            "?a=1&to" + "ken=" + FORGED,
            "?subscription-k" + "ey=" + FORGED,
            "?q=Cayenne&app" + "id=" + FORGED,
        ],
        passes: [
            "?key=${k}",
            "?key=",
            "?v=71b6e192",
            "&token=court",
            "?appid=${id}",
            "?capid=" + "0".repeat(16),
        ],
    },
    {
        pattern: "clé dans le chemin d'une adresse",
        bites: [
            "https://tuiles.example/k" + "ey/faux0temoin0000fx/{z}/{x}/{y}.png",
            "https://tuiles.example/to" + "ken/faux0temoin0000fx",
        ],
        passes: [
            "https://docs.example/api/key/how-to-get-one",
            "https://docs.example/token/0123456789012345",
            "https://data.example/datasets/2ne0caym1gcwtbpsdtb3u511",
        ],
    },
    {
        pattern: "clé privée (PEM)",
        bites: ["-----BEGIN " + "PRIVATE KEY-----", "-----BEGIN RSA " + "PRIVATE KEY-----"],
        passes: ["-----BEGIN PUBLIC KEY-----", "-----BEGIN CERTIFICATE-----"],
    },
    {
        pattern: "jeton à préfixe d'éditeur",
        bites: [
            "gh" + "p_" + "0".repeat(36),
            "AK" + "IA" + "0".repeat(16),
            "pk" + ".eyJ" + "0".repeat(24) + "." + "0".repeat(12),
        ],
        passes: ["sk-SK", "ghp_court", "task-0000000000000000000000"],
    },
    {
        pattern: "identifiants dans une adresse",
        bites: [
            "https://faux" + ":" + FORGED + "@" + "donnees.example/wfs",
            "postgres://u" + ":" + "p" + "@" + "base.example:5432/x",
        ],
        passes: [
            "https://donnees.example/wfs?a=b@c",
            "mailto:contact@example.org",
            "https://example.org:8443/x",
        ],
    },
];
const WORKSTATION_WITNESSES = {
    bites: [
        "https://demo.geoleaf.local.test/ogc",
        "http://localhost:8099/features",
        "https://127.0.0.1/x",
        "wss://banc.localhost/flux",
    ],
    passes: [
        "https://data.example.org/latest",
        "https://example.org/contest/",
        "localhost est exempté",
    ],
};

/** @returns {string[]} One sentence per pattern that no longer does what its witness says. */
function selfTest() {
    /** @type {string[]} */
    const mute = [];
    for (const { name, re } of PATTERNS) {
        const witness = WITNESSES.find((w) => w.pattern === name);
        if (witness === undefined || witness.bites.length === 0) {
            mute.push(`le motif « ${name} » n'a aucun témoin forgé`);
            continue;
        }
        const hit = (/** @type {string} */ text) => {
            re.lastIndex = 0;
            return re.test(text);
        };
        witness.bites.forEach((text, i) => {
            if (!hit(text))
                mute.push(`le motif « ${name} » ne mord plus son témoin forgé n° ${i + 1}`);
        });
        witness.passes.forEach((text, i) => {
            if (hit(text)) mute.push(`le motif « ${name} » mord un voisin légitime (n° ${i + 1})`);
        });
    }
    for (const witness of WITNESSES) {
        if (!PATTERNS.some((p) => p.name === witness.pattern)) {
            mute.push(`un témoin vise le motif « ${witness.pattern} », qui n'existe plus`);
        }
    }
    WORKSTATION_WITNESSES.bites.forEach((text, i) => {
        if (workstationHostsIn(text).length !== 1) {
            mute.push(`la classe des hôtes de poste ne reconnaît plus son témoin n° ${i + 1}`);
        }
    });
    WORKSTATION_WITNESSES.passes.forEach((text, i) => {
        if (workstationHostsIn(text).length !== 0) {
            mute.push(`la classe des hôtes de poste prend un hôte public (n° ${i + 1})`);
        }
    });
    return mute;
}

const errors = [];
/** Tallies printed at the end of the run — never copied into prose elsewhere. */
const stats = {
    variants: 0,
    deliverable: 0,
    files: 0,
    bytes: 0,
    opened: 0,
    hostScanned: 0,
};
/** What was not read, by reason, and where: printed at every run, green ones included. */
/** @type {Map<string, string[]>} */
const notRead = new Map();

/**
 * Every text of a file, under the path that leads to it (`archive.zip!folder/file.txt`).
 *
 * 🛑 ALL THE SERVED FORMS, AND THAT IS THE POINT. `build-deploy.cjs` pre-compresses every
 * text artifact over 1 KB, and `nginx.dev.conf` sets `gzip_static on`: the `.gz` is
 * SERVED. The 2026-08-09 token was in all three. Scanning only the raw would have
 * gone green on an orphaned `.gz` — a file whose source was fixed but whose
 * compressed form remained.
 *
 * What did not open is a DEFECT, not a skip: it is the only path through which an artifact
 * would escape the scan in silence. What is not opened by design is noted, and printed.
 *
 * @param {string} file absolute path
 * @returns {Generator<{ path: string, text: string }>}
 */
function* textsOf(file) {
    const rel = path.relative(DEPLOY, file);
    /** @type {Buffer} */
    let raw;
    try {
        raw = fs.readFileSync(file);
    } catch (e) {
        errors.push(`DNS-07 ${rel} — illisible (${String(e).slice(0, 90)})`);
        return;
    }
    let texts = 0;
    for (const part of readableParts(raw, rel)) {
        if (part.kind === "text") {
            texts++;
            yield part;
        } else if (part.kind === "note") {
            notRead.set(part.why, [...(notRead.get(part.why) ?? []), part.path]);
        } else {
            errors.push(
                `DNS-07 ${part.path} — ${part.why}.\n` +
                    `        ${C.dim}Ce contenu part dans un livrable sans avoir été lu. Le livrer sous une forme lisible, ou le retirer.${C.x}`
            );
        }
    }
    if (texts > 1) stats.opened++;
}

/** @param {string} dir @returns {string[]} every file, recursively */
function walk(dir) {
    const out = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, entry.name);
        if (entry.isDirectory()) out.push(...walk(p));
        else if (entry.isFile()) out.push(p);
    }
    return out;
}

/**
 * Masks a recognized value: the gate NAMES the defect, it does not copy it into a CI
 * log which, for its part, is kept and sometimes public. Same precaution as
 * `gitleaks --redact`.
 * @param {string} v @returns {string}
 */
function redact(v) {
    // Up to the separator that ends the NAME (`:`, `=`, `://`), never into the value: a short
    // key name used to leave the first characters of the secret in the log.
    const named = /^[\s\S]*?(?::\/\/|[:=]\s*["']?)/.exec(v);
    const head = named ? named[0] : v.slice(0, 4);
    return `${head}…[${v.length - head.length} car. masqués]`;
}

/**
 * Judges one text of a deliverable: DNS-01, 02, 03 and 05.
 *
 * @param {string} text
 * @param {string} rel What the defect is printed under: the file, then the path inside it.
 * @param {string} relInVariant The file's path inside its variant, `/` separators.
 */
function judge(text, rel, relInVariant) {
    // An archive's own files answer to the same names: a `.env` ships as well zipped.
    const base = path.posix.basename(rel.split(path.sep).join("/").split("!").pop() ?? rel);

    // DNS-01 — the patterns.
    for (const { name, re } of PATTERNS) {
        re.lastIndex = 0;
        const hit = re.exec(text);
        if (hit) {
            errors.push(
                `DNS-01 ${rel} — ${name} : ${redact(hit[0])}\n` +
                    `        ${C.dim}Une variante livrable ne doit porter aucun secret. Si c'est un bootstrap de poste, il va dans deploy-local (npm run build:deploy:local).${C.x}`
            );
        }
    }

    // DNS-02 — the workstation bootstrap must not EXIST, nor be NAMED.
    if (base === "connector.local.js") {
        errors.push(
            `DNS-02 ${rel} — le bootstrap de poste n'a rien à faire dans une variante livrable.\n` +
                `        ${C.dim}Il ne doit être copié que dans deploy-local. Vérifier \`includeDevConnector\` dans build-deploy.cjs.${C.x}`
        );
    }
    if (base === "index.html" && text.includes("connector.local.js")) {
        errors.push(
            `DNS-02 ${rel} — nomme encore connector.local.js.\n` +
                `        ${C.dim}\`stripDevConnectorScript\` n'a pas retiré le bloc DEV-CONNECTOR : la variante irait chercher un fichier qu'elle ne porte pas (404 console), ou pire, qu'elle porte.${C.x}`
        );
    }

    // DNS-03 — a copied `.env`.
    if (base.startsWith(".env")) {
        errors.push(
            `DNS-03 ${rel} — fichier d'environnement dans un artefact livrable.\n` +
                `        ${C.dim}Un .env n'est jamais lisible par un navigateur : sa présence ici ne sert à rien et diffuse tout ce qu'il contient.${C.x}`
        );
    }

    // DNS-05 — the PROOF backend does not ship to a client.
    //
    // 🛑 It is not a secret, and that is why DNS-01 could not see it: no token
    // pattern, just an origin. Measured on 2026-08-09 — four bindings to
    // `qgis.geoleaf.dev`, `docker-compose.dev.yml`'s host, lived in the profiles
    // of `deploy-core` AND `deploy-full`. At a client's, they can only fail.
    //
    // ⚠️ The rule names a small set of dev hosts, NEVER an allowlist of
    // legitimate providers — see the rationale in `lib/dev-backend.cjs`. An
    // allowlist would silently strip a client profile's production backend.
    for (const host of DEV_BACKEND_HOSTS) {
        if (!text.includes(host)) continue;
        errors.push(
            `DNS-05 ${rel} — référence le backend de preuve \`${host}\`.\n` +
                `        ${C.dim}Cet hôte n'est monté que par docker-compose.dev.yml et ne résout que sur le poste. Le retrait est fait à l'étape 9a de build-deploy.cjs (stripDevBackendBindings) ; s'il a été contourné, la variante nomme une cible qu'aucun client ne peut atteindre.${C.x}`
        );
    }
    // …and the hosts no list names: an address that resolves only on a workstation.
    // Data only — see `isCodeFolder()`.
    if (!isCodeFolder(relInVariant)) {
        stats.hostScanned++;
        for (const host of workstationHostsIn(text)) {
            errors.push(
                `DNS-05 ${rel} — nomme \`${host}\`, un hôte qui ne résout que sur un poste.\n` +
                    `        ${C.dim}Vhost de développement, banc ou adresse de bouclage : chez un client la liaison ne peut qu'échouer. Corriger le profil (ou construire au banc par GEOLEAF_BACKEND_BASE_URL, ce qui produit une variante délibérément non livrable).${C.x}`
            );
        }
    }
}

// ── The scan ─────────────────────────────────────────────────────────────────

if (!fs.existsSync(DEPLOY)) {
    console.error(
        `${C.red}✖ DEPLOY-SECRETS${C.x} — ${path.relative(ROOT, DEPLOY)}/ absent.\n` +
            `  ${C.dim}Construire d'abord : npm run build:deploy${C.x}`
    );
    process.exit(1);
}

const variantDirs = fs
    .readdirSync(DEPLOY, { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e) => e.name)
    .sort();

stats.variants = variantDirs.length;

for (const variant of variantDirs) {
    if (NON_DELIVERABLE.has(variant)) {
        console.log(
            `${C.yellow}↷${C.x} ${variant} ${C.dim}— variante NON LIVRABLE, non scannée (elle porte le bootstrap dev par construction)${C.x}`
        );
        continue;
    }
    stats.deliverable++;

    const variantDir = path.join(DEPLOY, variant);
    for (const file of walk(variantDir)) {
        const relInVariant = path.relative(variantDir, file).split(path.sep).join("/");
        let read = false;
        for (const { path: at, text } of textsOf(file)) {
            read = true;
            stats.bytes += Buffer.byteLength(text, "utf-8");
            judge(text, at, relInVariant);
        }
        if (read) stats.files++;
    }
}

// ── DNS-04 — the scan is not empty ───────────────────────────────────────────
//
// 🛑 WITHOUT THIS BLOCK, THIS GATE IS DECORATIVE. An empty `deploy/`, a variant
// rename, a `walk()` that no longer descends: in all three cases, zero patterns
// found, and a green. This repo already paid that class twice (`PREMIUM_RE` guarding
// nothing anymore, the boot probe green on a deleted marker) — hence
// `probe-gate-visibility.cjs`. A guard never seen red guards nothing; a guard that
// CANNOT go red guards nothing either.
if (stats.deliverable === 0) {
    errors.push(
        `DNS-04 — aucune variante livrable trouvée sous ${path.relative(ROOT, DEPLOY)}/ ` +
            `(vues : ${variantDirs.join(", ") || "aucune"}). Le scan n'a rien couvert.`
    );
}
if (stats.files === 0 || stats.bytes === 0) {
    errors.push(
        `DNS-04 — ${stats.files} fichier(s), ${stats.bytes} octet(s) scannés. Un verdict sur un ` +
            `corpus vide n'est pas un verdict.`
    );
}

if (stats.deliverable > 0 && stats.hostScanned === 0) {
    errors.push(
        `DNS-04 — aucun fichier de données lu pour les hôtes de poste : la règle des dossiers ` +
            `de code a tout écarté, et DNS-05 n'a jugé que la liste nommée.`
    );
}

// ── DNS-06 — the patterns still bite their forged witnesses ──────────────────
//
// 🛑 A pattern is a regular expression somebody will edit. Edited into muteness it finds
// nothing, and « nothing found » is this gate's green. The witnesses are run at every run:
// the cost is a few dozen `test()` calls, and the alternative is a guard seen red once.
for (const mute of selfTest()) {
    errors.push(
        `DNS-06 — ${mute}. Un motif muet ne trouve rien, et « rien trouvé » est le vert de ` +
            `cette gate : corriger le motif ou son témoin avant de croire le scan.`
    );
}

// ── Verdict ──────────────────────────────────────────────────────────────────

const scanned =
    `${stats.deliverable}/${stats.variants} variante(s) livrable(s), ` +
    `${stats.files} fichier(s), ${(stats.bytes / 1024).toFixed(0)} Ko de texte ` +
    `(${stats.opened} fichier(s) ouvert(s) en plusieurs textes), ` +
    `${stats.hostScanned} texte(s) de données lus pour les hôtes de poste, ${PATTERNS.length} motif(s) éprouvé(s) sur ` +
    `${WITNESSES.reduce((n, w) => n + w.bites.length, 0)} témoin(s) forgé(s)`;

/** The files of one reason, the first ones by name: a list nobody reads names nothing. */
const NAMED = 12;
const unreadLines = [...notRead].map(
    ([why, files]) =>
        `  ${C.yellow}↷${C.x} non lu, ${why} : ${files.length} — ${C.dim}` +
        `${files.slice(0, NAMED).join(", ")}` +
        `${files.length > NAMED ? `, et ${files.length - NAMED} autre(s)` : ""}${C.x}`
);
if (unreadLines.length > 0) console.log(unreadLines.join("\n"));

if (errors.length) {
    console.error(`\n${C.red}${C.bold}✖ DEPLOY-SECRETS — ${errors.length} défaut(s)${C.x}\n`);
    for (const e of errors) console.error(`  ${C.red}•${C.x} ${e}`);
    console.error(`\n  ${C.dim}Scanné : ${scanned}${C.x}\n`);
    process.exit(1);
}

console.log(
    `${C.green}✔ DEPLOY-SECRETS${C.x} : aucun secret dans les livrables — ` +
        `7 invariants tenus (motifs, absence du bootstrap de poste, .env, scan non vide, ` +
        `backend de preuve et hôtes de poste, motifs éprouvés sur leurs témoins, archives, PDF ` +
        `et tuiles ouverts).\n` +
        `  ${C.dim}Scanné : ${scanned}${C.x}`
);
