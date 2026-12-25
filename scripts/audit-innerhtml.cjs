#!/usr/bin/env node
/**
 * DOM injection audit script to detect potentially dangerous usages
 * Scanne: innerHTML, outerHTML, insertAdjacentHTML, document.write, and a document parsed
 * outside the sanitizers (parse, then adopt).
 *
 * Usage: node scripts/audit-innerhtml.cjs                    (report; exits 1 on any high-risk site)
 *        node scripts/audit-innerhtml.cjs --gate             (INNERHTML-SINKS, see below)
 *        node scripts/audit-innerhtml.cjs --update-baseline  (records the high-risk sites)
 *
 * ## The gate (`--gate`)
 *
 * What it catches that nothing else does: a high-risk site ADDED anywhere the scan reaches —
 * tooling, applications and pages included, where the lint rule on HTML sinks (shipped
 * sources only) does not look — and a parse-then-adopt outside the sanitizers, which no lint
 * rule knows.
 *
 *   IHS-01  A high-risk site absent from the baseline is an error.
 *   IHS-02  A baseline entry with no site left must be recorded (`--update-baseline`): a
 *           count left above the measure is a permit to come back up.
 *   IHS-03  The scan must have read files: zero file read is an error, never a green.
 *
 * A site is keyed by its file and its trimmed line, not by its line number: moving code does
 * not redden, rewriting the sink does. Runs in `ci:local` (product), a few hundred ms.
 */

const fs = require("fs");
const path = require("path");

const BASELINE = path.join(__dirname, ".baselines", "innerhtml-sinks.json");
const GATE = process.argv.includes("--gate");
const UPDATE = process.argv.includes("--update-baseline");

// Couleurs pour terminal
const colors = {
    reset: "\x1b[0m",
    red: "\x1b[31m",
    yellow: "\x1b[33m",
    green: "\x1b[32m",
    cyan: "\x1b[36m",
    bold: "\x1b[1m",
};

function scanDirectory(dir, fileList = []) {
    const files = fs.readdirSync(dir);

    files.forEach((file) => {
        const filePath = path.join(dir, file);
        const stat = fs.statSync(filePath);

        if (stat.isDirectory()) {
            // Ignorer node_modules, dist, etc.
            if (
                ![
                    "node_modules",
                    "dist",
                    "__tests__",
                    "__mocks__",
                    ".git",
                    "coverage",
                    "artifacts",
                    "deploy",
                    "docs",
                    // The built documentation site: generated, git-ignored, and full of
                    // the bundled code of its own toolchain. Present on a workstation
                    // after a documentation build, absent on a fresh clone — reading it
                    // made the verdict depend on what the disk happened to hold.
                    "docs-dist",
                    "demo",
                    "_docs_communs",
                    "_docs_projet",
                ].includes(file)
            ) {
                scanDirectory(filePath, fileList);
            }
        } else if (file.endsWith(".js") && !file.endsWith(".test.js")) {
            fileList.push(filePath);
        } else if (file.endsWith(".ts") && !file.endsWith(".test.ts") && !file.endsWith(".d.ts")) {
            fileList.push(filePath);
        } else if (file.endsWith(".html")) {
            fileList.push(filePath);
        }
    });

    return fileList;
}

/**
 * Calls that hand back a parsed document, or move a node from one document into another.
 *
 * An inert parse is not a clean document: once a node of it is adopted by the page, everything
 * it holds is live — an element in the XHTML namespace, a handler, foreign content. So a parse
 * belongs to the modules that sanitize what they parsed, and nowhere else.
 */
const PARSE_THEN_ADOPT = [
    "parseInertSvg(",
    "parseInertHtml(",
    ".parseFromString(",
    ".createContextualFragment(",
    ".adoptNode(",
    ".importNode(",
];

/** Where a parse is at home: the sanitizers, and the door plugins reach them through. */
const PARSE_OWNERS = [/[\\/]kernel[\\/]security[\\/]/, /[\\/]security-seam\.ts$/];

/**
 * @param {string} filePath
 * @param {string[]} lines
 * @returns {{lineNum: number, line: string, risk: string, reason: string}[]}
 */
function analyzeParseThenAdopt(filePath, lines) {
    if (PARSE_OWNERS.some((owner) => owner.test(filePath))) return [];
    const results = [];
    lines.forEach((line, index) => {
        const trimmed = line.trim();
        if (trimmed.startsWith("//") || trimmed.startsWith("*") || trimmed.startsWith("/*")) return;
        const call = PARSE_THEN_ADOPT.find((p) => line.includes(p));
        if (!call || line.includes("// SAFE:")) return;
        results.push({
            lineNum: index + 1,
            line: trimmed,
            risk: "HIGH",
            reason: `${call.replace(/[.(]/g, "")} outside the sanitizers — a parsed node adopted by the page is live`,
        });
    });
    return results;
}

function analyzeFile(filePath) {
    const content = fs.readFileSync(filePath, "utf8");
    const lines = content.split("\n");
    const results = analyzeParseThenAdopt(filePath, lines);

    lines.forEach((line, index) => {
        // Chercher innerHTML, outerHTML, insertAdjacentHTML, document.write
        const patterns = ["innerHTML", "outerHTML", "insertAdjacentHTML", "document.write"];
        const matchedPattern = patterns.find((p) => line.includes(p));
        if (matchedPattern) {
            const lineNum = index + 1;
            const trimmedLine = line.trim();

            // Determine risk level
            let risk = "LOW";
            let reason = "Static HTML";

            if (trimmedLine.includes(matchedPattern) && !trimmedLine.includes("// SAFE:")) {
                if (
                    matchedPattern === "insertAdjacentHTML" ||
                    matchedPattern === "document.write"
                ) {
                    risk = "HIGH";
                    reason = `${matchedPattern} usage — potential XSS vector`;
                } else if (
                    line.match(/innerHTML\s*=\s*[^"']/) ||
                    line.match(/outerHTML\s*=\s*[^"']/) ||
                    line.match(/innerHTML\s*\+=/) ||
                    line.match(/outerHTML\s*\+=/) ||
                    line.match(/innerHTML\s*=.*\$\{/) ||
                    line.match(/outerHTML\s*=.*\$\{/) ||
                    line.match(/innerHTML\s*=.*\+/) ||
                    line.match(/outerHTML\s*=.*\+/)
                ) {
                    risk = "HIGH";
                    reason = "Dynamic content without sanitization";
                } else if (line.includes("escapeHtml") || line.includes("Security.")) {
                    risk = "LOW";
                    reason = "Sanitized with escapeHtml/Security";
                } else {
                    risk = "MEDIUM";
                    reason = "Needs verification";
                }
            }

            results.push({ lineNum, line: trimmedLine, risk, reason });
        }
    });

    return results;
}

/**
 * Every high-risk site of the repository, keyed by file and trimmed line.
 *
 * @returns {{ files: number, sites: string[] }}
 */
function collectHighRisk() {
    const rootDir = path.join(__dirname, "..");
    const files = scanDirectory(rootDir);
    const sites = [];
    for (const filePath of files) {
        const rel = path.relative(rootDir, filePath).split(path.sep).join("/");
        for (const { line, risk } of analyzeFile(filePath)) {
            if (risk === "HIGH") sites.push(`${rel}::${line}`);
        }
    }
    return { files: files.length, sites: sites.sort() };
}

/** INNERHTML-SINKS: the high-risk sites against their baseline. */
function gate() {
    const TAG = "INNERHTML-SINKS";
    const { files, sites } = collectHighRisk();
    if (files === 0) {
        console.error(`ERROR [${TAG}/IHS-03]: aucun fichier lu — le balayage n'a rien mesuré.`);
        process.exit(2);
    }
    if (UPDATE) {
        const body = {
            _comment:
                "Sites à haut risque relevés par scripts/audit-innerhtml.cjs (clé : fichier::ligne). " +
                "Ne peut que décroître : un site neuf est une erreur (IHS-01), un site disparu s'enregistre (IHS-02).",
            _generated: "node scripts/audit-innerhtml.cjs --update-baseline",
            sites,
        };
        fs.writeFileSync(BASELINE, `${JSON.stringify(body, null, 4)}\n`, "utf8");
        console.log(`✅ [${TAG}] baseline régénérée — ${sites.length} site(s).`);
        return;
    }
    if (!fs.existsSync(BASELINE)) {
        console.error(
            `ERROR [${TAG}]: baseline absente. Run: node scripts/audit-innerhtml.cjs --update-baseline`
        );
        process.exit(2);
    }
    /** @type {string[]} */
    const frozen = JSON.parse(fs.readFileSync(BASELINE, "utf8")).sites;
    const left = [...frozen];
    const added = [];
    for (const site of sites) {
        const at = left.indexOf(site);
        if (at === -1) added.push(site);
        else left.splice(at, 1);
    }
    if (added.length > 0) {
        console.error(`❌ [${TAG}/IHS-01] ${added.length} site(s) à haut risque NOUVEAU(X) :`);
        for (const site of added) console.error(`     + ${site}`);
        console.error(
            "\n  Construire en nœuds (`textContent`, `replaceChildren`, la fabrique d'icônes) ou passer\n" +
                "  par le puits du cœur, qui n'accepte qu'une chaîne échappée. Un site n'entre pas au gel."
        );
    }
    if (left.length > 0) {
        console.error(`❌ [${TAG}/IHS-02] ${left.length} entrée(s) de baseline sans site :`);
        for (const site of left) console.error(`     - ${site}`);
        console.error("\n  Bonne nouvelle, à enregistrer : `--update-baseline`.");
    }
    if (added.length > 0 || left.length > 0) process.exit(1);
    console.log(
        `✅ [${TAG}] ${files} fichier(s) lus — ${sites.length} site(s) à haut risque, tous gelés ; aucun neuf.`
    );
}

function main() {
    if (GATE || UPDATE) {
        gate();
        return;
    }
    console.log(`${colors.bold}${colors.cyan}=== AUDIT INNERHTML XSS ===${colors.reset}\n`);

    const rootDir = path.join(__dirname, "..");
    const files = scanDirectory(rootDir);

    let totalIssues = 0;
    let highRisk = 0;
    let mediumRisk = 0;
    let lowRisk = 0;

    files.forEach((filePath) => {
        const relativePath = path.relative(rootDir, filePath);
        const results = analyzeFile(filePath);

        if (results.length > 0) {
            console.log(`${colors.bold}📄 ${relativePath}${colors.reset}`);

            results.forEach(({ lineNum, line, risk, reason }) => {
                totalIssues++;

                let color = colors.green;
                let emoji = "✓";

                if (risk === "HIGH") {
                    color = colors.red;
                    emoji = "🔴";
                    highRisk++;
                } else if (risk === "MEDIUM") {
                    color = colors.yellow;
                    emoji = "🟡";
                    mediumRisk++;
                } else {
                    lowRisk++;
                }

                console.log(
                    `  ${emoji} ${color}[${risk}]${colors.reset} Ligne ${lineNum}: ${line.substring(0, 80)}...`
                );
                console.log(`     └─ ${reason}`);
            });

            console.log("");
        }
    });

    // Summary
    console.log(`${colors.bold}${colors.cyan}=== SUMMARY ===${colors.reset}`);
    console.log(`Total innerHTML found: ${totalIssues}`);
    console.log(`  ${colors.red}🔴 Haut risque: ${highRisk}${colors.reset}`);
    console.log(`  ${colors.yellow}🟡 Moyen risque: ${mediumRisk}${colors.reset}`);
    console.log(`  ${colors.green}✓ Bas risque: ${lowRisk}${colors.reset}`);

    if (highRisk > 0) {
        console.log(
            `\n${colors.red}${colors.bold}⚠️  WARNING: ${highRisk} high-risk usage(s) detected${colors.reset}`
        );
        process.exit(1);
    } else if (mediumRisk > 0) {
        console.log(
            `\n${colors.yellow}${colors.bold}⚠️  ${mediumRisk} usage(s) require review${colors.reset}`
        );
    } else {
        console.log(`\n${colors.green}${colors.bold}✓ No critical issues detected${colors.reset}`);
    }
}

main();
