#!/usr/bin/env node
/**
 * WORKFLOW-PERMISSIONS — what a job may do with the rights it holds.
 *
 * A GitHub token is granted to a JOB, and every command of that job runs with it. Two
 * grants turn a compromised dependency into a supply-chain incident, so each is tied to
 * what the job is allowed to execute:
 *
 *   WFP-01  `id-token: write` — the right to obtain the OIDC token npm trusts to publish
 *           with provenance. A job holding it must neither install dependencies nor
 *           build: an install script or a build plugin would run with the right to
 *           publish every package of the repository, with a valid attestation.
 *   WFP-02  `contents: write` — the right to push. A job holding it must carry a
 *           repository guard (`if:` naming `github.repository`), so a fork or a mirror
 *           never pushes with it.
 *   WFP-03  `contents: write` again — the job that pushes must not install or build
 *           either, for the reason of WFP-01: it would lend its right to push to every
 *           install script and build plugin it runs.
 *   WFP-04  a workflow-level or job-level `env:` never reads the `runner` context. That
 *           context only exists once a job runs on its runner, so GitHub refuses the WHOLE
 *           file: no trigger starts it any more, and a publication workflow is then found
 *           broken on the day it is needed. Step-level `env:` and `with:` may read it.
 *   WFP-05  `id-token: write` is granted to the JOB that uses it, never to the workflow: at
 *           workflow level, the next job added receives it without anyone deciding so.
 *   WFP-06  a job holding it says from where it may run: an `environment:` (whose branches and
 *           approvals GitHub enforces), or an `if:` requiring both a `github.repository` and a
 *           `github.ref`, joined by `&&` and by nothing else. A manual run accepts any branch, and the script of that branch would
 *           receive the token.
 *   WFP-00  the corpus is not empty and every workflow was read down to its steps: a
 *           gate that parsed nothing would be green for the wrong reason.
 *
 * Permissions are EFFECTIVE permissions: a job without its own `permissions:` inherits
 * the workflow's, which is exactly how a right granted "for one job" reaches all of them.
 *
 * What this gate does not see: a right used through a personal token stored as a secret,
 * and an install hidden inside a script the job calls. The second is why the publish job
 * runs a script that takes tarballs built elsewhere.
 *
 * Usage: node scripts/verify-workflow-permissions.cjs [--dir <workflows directory>]
 */

const fs = require("node:fs");
const path = require("node:path");
const YAML = require("yaml");

const ROOT = path.resolve(__dirname, "..");
const DEFAULT_DIR = path.join(ROOT, ".github", "workflows");

/**
 * Commands that install dependencies or build. Matched against each `run:` of a job.
 * A lifecycle script of any dependency runs during the first group; a build plugin or a
 * package script runs during the second.
 */
const INSTALL_OR_BUILD = [
    /\bnpm\s+(ci|install|i|rebuild)\b/,
    /\b(pnpm|yarn)\s+(install|add|build)\b/,
    /\bnpx\s+turbo\b/,
    /\bturbo\s+run\b/,
    /\bnpm\s+run\s+build\b/,
];

/**
 * The one install a job holding `id-token: write` may run: npm itself, at a version the
 * workflow names, with install scripts off. Trusted publishing needs a newer npm than the
 * runner ships, and this job is the one that publishes. The form is exact on purpose — a
 * range, a second package or a missing `--ignore-scripts` falls back under WFP-01.
 */
const PINNED_NPM = /^npm install -g --ignore-scripts "npm@(\$\{[A-Z_]+\}|\d+\.\d+\.\d+)"$/;

/**
 * @typedef {object} Step
 * @property {string} [run] - The shell text of the step.
 * @property {string} [uses] - The action the step calls.
 */

/**
 * @typedef {object} Job
 * @property {unknown} [permissions] - The job's own grant, when it declares one.
 * @property {string} [if] - The job's condition.
 * @property {unknown} [environment] - The deployment environment the job runs in.
 * @property {unknown} [env] - The job's own `env:` block.
 * @property {Step[]} [steps] - The steps of the job.
 */

/**
 * @typedef {object} Finding
 * @property {string} rule - The rule that fired.
 * @property {string} file - The workflow file name.
 * @property {string} job - The job identifier.
 * @property {string} detail - What was found.
 */

/**
 * Tells whether a `permissions:` value grants `write` on a scope.
 *
 * @param {unknown} permissions - A workflow-level or job-level `permissions:` value.
 * @param {string} scope - The scope to test, e.g. `id-token`.
 * @returns {boolean} `true` when the scope is writable under this value.
 */
function grantsWrite(permissions, scope) {
    if (permissions === "write-all") return true;
    if (permissions === null || typeof permissions !== "object") return false;
    return /** @type {Record<string, unknown>} */ (permissions)[scope] === "write";
}

/**
 * The permissions a job really runs with: its own, or the workflow's when it has none.
 *
 * @param {Job} job - The job.
 * @param {unknown} workflowPermissions - The workflow-level `permissions:` value.
 * @returns {unknown} The effective `permissions:` value.
 */
function effectivePermissions(job, workflowPermissions) {
    return job.permissions === undefined ? workflowPermissions : job.permissions;
}

/**
 * The first command of a job that installs or builds.
 *
 * @param {Job} job - The job.
 * @returns {string | null} The offending line, or `null` when the job does neither.
 */
function firstInstallOrBuild(job) {
    for (const step of job.steps ?? []) {
        for (const line of String(step.run ?? "").split("\n")) {
            const command = line.trim();
            if (PINNED_NPM.test(command)) continue;
            if (INSTALL_OR_BUILD.some((re) => re.test(command))) return command;
        }
    }
    return null;
}

/**
 * Tells whether a job's condition REQUIRES a context to equal a value: one of the comparisons the
 * whole condition is the conjunction of. Naming the context is not requiring it — joined by `||`,
 * negated, or compared with `!=`, the same words let every other branch or repository through.
 *
 * @param {string | undefined} condition - The job's `if:`.
 * @param {"github.repository" | "github.ref"} context - The context compared.
 * @returns {boolean} `true` when the job cannot run without the equality.
 */
function requires(condition, context) {
    const text = String(condition ?? "")
        .trim()
        .replace(/^\$\{\{(.*)\}\}$/s, "$1");
    if (text.includes("||")) return false;
    return text.split("&&").some((part) => {
        const bare = part.trim().replace(/^\((.*)\)$/s, "$1");
        const [left, right, ...rest] = bare.split("==").map((side) => side.trim());
        return left === context && rest.length === 0 && /^'[^']+'$/.test(right ?? "");
    });
}

/**
 * Judges a job that holds `contents: write` against WFP-02 and WFP-03.
 *
 * @param {string} file - The workflow file name.
 * @param {string} id - The job identifier.
 * @param {Job} job - The job.
 * @returns {Finding[]} The findings of this job.
 */
function judgePush(file, id, job) {
    /** @type {Finding[]} */
    const findings = [];
    if (!requires(job.if, "github.repository")) {
        findings.push({
            rule: "WFP-02",
            file,
            job: id,
            detail: "détient `contents: write` sans garde `github.repository` dans son `if:`",
        });
    }
    const line = firstInstallOrBuild(job);
    if (line !== null) {
        findings.push({
            rule: "WFP-03",
            file,
            job: id,
            detail: `détient \`contents: write\` et exécute « ${line} »`,
        });
    }
    return findings;
}

/**
 * Judges a job that holds `id-token: write` against WFP-01 and WFP-06.
 *
 * @param {string} file - The workflow file name.
 * @param {string} id - The job identifier.
 * @param {Job} job - The job.
 * @returns {Finding[]} The findings of this job.
 */
function judgeIdentity(file, id, job) {
    /** @type {Finding[]} */
    const findings = [];
    const line = firstInstallOrBuild(job);
    if (line !== null) {
        findings.push({
            rule: "WFP-01",
            file,
            job: id,
            detail: `détient \`id-token: write\` et exécute « ${line} »`,
        });
    }
    const guarded = requires(job.if, "github.repository") && requires(job.if, "github.ref");
    if (!job.environment && !guarded) {
        findings.push({
            rule: "WFP-06",
            file,
            job: id,
            detail:
                "détient `id-token: write` sans `environment:`, ni `if:` qui exige à la fois " +
                "`github.repository == '…'` et `github.ref == '…'` (`&&`, jamais `||` ni `!=`)",
        });
    }
    return findings;
}

/**
 * Judges one job against WFP-01, WFP-02, WFP-03 and WFP-06.
 *
 * @param {string} file - The workflow file name.
 * @param {string} id - The job identifier.
 * @param {Job} job - The job.
 * @param {unknown} workflowPermissions - The workflow-level `permissions:` value.
 * @returns {Finding[]} The findings of this job.
 */
function judgeJob(file, id, job, workflowPermissions) {
    /** @type {Finding[]} */
    const findings = [];
    const permissions = effectivePermissions(job, workflowPermissions);
    if (grantsWrite(permissions, "id-token")) findings.push(...judgeIdentity(file, id, job));
    if (grantsWrite(permissions, "contents")) findings.push(...judgePush(file, id, job));
    return findings;
}

/**
 * Judges an `env:` block evaluated before any runner exists against WFP-04.
 *
 * @param {string} file - The workflow file name.
 * @param {string} where - The job identifier, or `—` for the workflow's own block.
 * @param {unknown} env - The `env:` value.
 * @returns {Finding[]} One finding per variable reading the `runner` context.
 */
function judgeEarlyEnv(file, where, env) {
    if (!env || typeof env !== "object") return [];
    return Object.entries(env)
        .filter(([, value]) => /\$\{\{[^}]*\brunner\./.test(String(value)))
        .map(([name]) => ({
            rule: "WFP-04",
            file,
            job: where,
            detail: `\`env.${name}\` lit le contexte \`runner\`, absent à ce niveau : GitHub refuse le fichier entier`,
        }));
}

/**
 * Reads every workflow of a directory and judges its jobs.
 *
 * @param {string} dir - The workflows directory.
 * @returns {{ findings: Finding[], files: number, jobs: number, steps: number }} The verdict
 * and the size of what was read.
 */
function judgeDirectory(dir) {
    /** @type {Finding[]} */
    const findings = [];
    let jobs = 0;
    let steps = 0;
    const files = fs.readdirSync(dir).filter((name) => /\.ya?ml$/.test(name));
    for (const file of files) {
        const doc = YAML.parse(fs.readFileSync(path.join(dir, file), "utf8")) ?? {};
        /** @type {Record<string, Job>} */
        const declared = doc.jobs ?? {};
        const before = steps;
        findings.push(...judgeEarlyEnv(file, "—", doc.env));
        if (grantsWrite(doc.permissions, "id-token")) {
            findings.push({
                rule: "WFP-05",
                file,
                job: "—",
                detail: "accorde `id-token: write` au workflow entier : le donner au seul job qui s'en sert",
            });
        }
        for (const [id, job] of Object.entries(declared)) {
            jobs += 1;
            steps += (job.steps ?? []).length;
            findings.push(...judgeJob(file, id, job, doc.permissions));
            findings.push(...judgeEarlyEnv(file, id, job.env));
        }
        if (steps === before) {
            findings.push({ rule: "WFP-00", file, job: "—", detail: "aucune étape lue" });
        }
    }
    if (files.length === 0) {
        findings.push({ rule: "WFP-00", file: dir, job: "—", detail: "aucun workflow lu" });
    }
    return { findings, files: files.length, jobs, steps };
}

function main() {
    const at = process.argv.indexOf("--dir");
    const dir = at === -1 ? DEFAULT_DIR : path.resolve(process.argv[at + 1] ?? "");
    const { findings, files, jobs, steps } = judgeDirectory(dir);
    for (const f of findings) console.error(`❌ [${f.rule}] ${f.file} › ${f.job} — ${f.detail}`);
    if (findings.length > 0) {
        console.error(
            `\nWORKFLOW-PERMISSIONS : ${findings.length} écart(s). Un job qui peut publier ou ` +
                "pousser n'installe rien, ne bâtit rien, et ne tourne que sur son dépôt ; " +
                "un `env:` de workflow ou de job ne lit pas le contexte `runner`."
        );
        process.exit(1);
    }
    console.info(
        `✅ [WORKFLOW-PERMISSIONS] ${files} workflow(s), ${jobs} job(s), ${steps} étape(s) lus — ` +
            "aucun job ne détient `id-token: write` ou `contents: write` en installant ou " +
            "en bâtissant, ni `contents: write` sans garde de dépôt, ni `id-token: write` hors " +
            "d'un job qui dit d'où il tourne ; aucun `env:` de " +
            "workflow ou de job ne lit le contexte `runner`."
    );
}

if (require.main === module) main();

module.exports = { judgeDirectory, grantsWrite, effectivePermissions, firstInstallOrBuild };
