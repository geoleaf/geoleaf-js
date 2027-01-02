"use strict";
/**
 * secret-patterns.cjs — what a secret looks like in a shipped file, and the forged witnesses that
 * prove each pattern still bites.
 *
 * Read by `verify-deploy-no-secrets.cjs`, which scans the deliverables with the patterns and runs
 * the witnesses at every run. A pattern and its witnesses are edited together, here.
 */

/** Query parameters that carry a credential, by the names tile, data and routing services use. */
const KEY_PARAMETERS = [
    "key",
    "(?:x-)?api[_-]?key",
    "(?:access|app|auth|secret|licen[cs]e|map|user)[_-]?key",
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
    "pass",
    "session[_-]?id",
    "credentials?",
    "signature",
    "sig",
];

/** The keys that open something, by the word before `key`. */
const NAMED_KEY = "(?:API|ACCESS|SECRET|PRIVATE|SUBSCRIPTION|AUTH|LICEN[CS]E)[_-]?KEY";
/**
 * How an environment or settings file ends the name of what it keeps secret. `_PWD` with its
 * underscore: `PWD` alone is the folder a shell is in.
 */
const SECRET_NAME = `(?:PASSWORD|PASSWD|PASSPHRASE|_PASS|_PWD|SECRET|TOKEN|${NAMED_KEY})`;
/** A value written bare: no quote, no variable, nothing a line of code would hold. */
const BARE = "[^\\s\"'`$<>{}()\\[\\],;]{8,}";
/** A value in quotes, spaces included, a digit among them: without one it reads as a label. */
const QUOTED_WORDS = ['"', "'"]
    .map((q) => `${q}(?=[^${q}\\n]{0,200}\\d)[^${q}$<>{}\\n]{8,200}${q}`)
    .join("|");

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
        // The same names behind another word (`dbPassword`), the short ones (`smtp_pass`), and a
        // value of several words. A digit is asked of it: an interface's label has none.
        name: "secret sous un nom composé, ou en plusieurs mots",
        re: new RegExp(
            `(?:PASSWORD|PASSWD|PASSPHRASE|PWD|(?<!com|by)PASS|CLIENT[_-]?SECRET|` +
                `(?:ACCESS|REFRESH|AUTH)[_-]?TOKEN|${NAMED_KEY})["']?\\s*[:=]\\s*(?:${QUOTED_WORDS})`,
            "gi"
        ),
    },
    {
        // Without quotes, the form of a `.env`, in whatever file it was pasted: a notice, a CSV, a
        // `docker run -e` line. Capitals only — in a minified bundle, `token=` is a variable.
        name: "variable d'environnement secrète avec sa valeur",
        re: new RegExp(
            `(?:^|[\\s;])[A-Z0-9_]*${SECRET_NAME}=(?:["']?${BARE}|${QUOTED_WORDS})`,
            "gm"
        ),
    },
    {
        // Any case, when the WHOLE line is the assignment: an `.ini`, a YAML. After a colon the
        // value must hold a digit, otherwise `token: undefined` would bite.
        name: "ligne de réglage secrète avec sa valeur",
        re: new RegExp(
            `^[ \\t]*(?:export[ \\t]+|-[ \\t]+)?[\\w.-]*${SECRET_NAME}[ \\t]*` +
                `(?:=[ \\t]*["']?|:[ \\t]*["']?(?=\\S*\\d))${BARE}["']?[ \\t]*\\r?$`,
            "gim"
        ),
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
        pattern: "secret sous un nom composé, ou en plusieurs mots",
        bites: [
            `{"dbPass` + `word":"${FORGED}"}`,
            `{"subscription` + `Key": "${FORGED}"}`,
            `"smtp_pa` + `ss": "${FORGED}"`,
            `dbP` + `wd = '${FORGED}'`,
            `{"pass` + `word": "faux temoin 0000"}`,
            `licence` + `Key: "FAUX 0000 TEMOIN"`,
        ],
        passes: [
            '"passwordLabel": "Mot de passe 2026"',
            '"password": "Votre mot de passe"',
            '"dbPassword": ""',
            'compass:"Nord 12 degres"',
            "dbPassword:e.password2",
            'renderPass:"translucent"',
            '"password": "court 1"',
        ],
    },
    {
        pattern: "variable d'environnement secrète avec sa valeur",
        bites: [
            "DB_PASS" + "WORD=" + FORGED,
            "docker run -e SERVICE_TO" + "KEN=" + FORGED + " image",
            "S3_SEC" + 'RET="' + FORGED + '"',
            "API_K" + "EY=" + FORGED,
            "DB_PA" + "SS=" + FORGED,
            "DB_P" + "WD=" + FORGED,
            "SUBSCRIPTION_K" + "EY=" + FORGED,
            "DB_PASS" + 'WORD="faux temoin 0000"',
        ],
        passes: [
            "PWD=/home/app/public",
            "BYPASS=ce-dossier-la",
            'DB_PASSWORD="$MOT_DE_PASSE"',
            "DB_PASSWORD=",
            "DB_PASSWORD=$MOT_DE_PASSE",
            "API_KEY=<votre-cle-ici>",
            ";token=element.value",
            "Le MOT_DE_PASSE=long",
        ],
    },
    {
        pattern: "ligne de réglage secrète avec sa valeur",
        bites: [
            "a = 1\ndb_pass" + "word = " + FORGED + "\nb = 2",
            "service:\n    api_k" + "ey: " + FORGED + "\n",
            "export to" + "ken=" + FORGED,
            "db_p" + "wd = " + FORGED,
        ],
        passes: [
            "password: Votre mot de passe",
            "token: undefined",
            "const token = readToken();",
            "password: ${SECRET}",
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
            "?licenseK" + "ey=" + FORGED,
            "?user=x&pa" + "ss=" + FORGED,
        ],
        passes: [
            "?key=${k}",
            "?key=",
            "?v=71b6e192",
            "&token=court",
            "?appid=${id}",
            "?capid=" + "0".repeat(16),
            "?bypass=" + "0".repeat(16),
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

module.exports = { PATTERNS, WITNESSES };
