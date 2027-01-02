/**
 * @file port-first-publication.guard.test.ts
 * @description Guard test — the public port names the files that leave for the first time and waits
 * for a yes, and no clone it keeps escaped the secret scan.
 *
 * The real script runs, as a process, in a forged workshop whose public repository is a folder:
 * git rewrites the address (`insteadOf`), so nothing here can reach the real one. Two scripts of
 * the workshop are replaced: the tree generator, and the secret scanner, whose verdict is chosen.
 */
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
const { MIN_PUBLIC_FILES } = createRequire(import.meta.url)(
    path.join(ROOT, "scripts", "lib", "public-partition.cjs")
) as { MIN_PUBLIC_FILES: number };

/** One file per pattern of the partition, which refuses a pattern that holds nothing back. */
const WORKSHOP = [
    "CLAUDE.md",
    "STATUS.md",
    ["_docs_projet", "CADRE.md"].join("/"),
    ".claude/x.md",
    ".github/copilot-instructions.md",
    "docs/recette/README.md",
    "docs/reference/menage-disque.md",
];
const FRESH = "docs/notes-de-travail.md";

let work: string;
let workshop: string;
let remote: string;
let env: NodeJS.ProcessEnv;

const git = (cwd: string, ...args: string[]) =>
    execFileSync("git", args, { cwd, env, encoding: "utf8", stdio: "pipe" });
const put = (file: string, text: string) => {
    fs.mkdirSync(path.dirname(path.join(workshop, file)), { recursive: true });
    fs.writeFileSync(path.join(workshop, file), text);
};
const commit = () => {
    git(workshop, "add", "-A");
    git(workshop, "commit", "-qm", "x", "--no-verify");
};
/** The scanner's stand-in: says it ran, and ends as asked. */
const scanner = (exit: number) =>
    put("scripts/gitleaks-local.cjs", `console.log("SCANNED"); process.exit(${exit});\n`);

function port(...args: string[]) {
    const script = path.join(workshop, "scripts", "port-to-public.cjs");
    const run = spawnSync(process.execPath, [script, ...args], { env, encoding: "utf8" });
    return { code: run.status, said: `${run.stdout}${run.stderr}` };
}
const head = () => git(remote, "rev-parse", "main").trim();

beforeAll(() => {
    work = fs.mkdtempSync(path.join(os.tmpdir(), "geoleaf-port-"));
    workshop = path.join(work, "workshop");
    remote = path.join(work, "geoleaf", "geoleaf-js.git");
    env = {
        ...process.env,
        TMPDIR: work,
        GIT_CONFIG_GLOBAL: "/dev/null",
        GIT_CONFIG_COUNT: "1",
        GIT_CONFIG_KEY_0: `url.${remote}.insteadOf`,
        GIT_CONFIG_VALUE_0: "https://github.com/geoleaf/geoleaf-js.git",
        GIT_AUTHOR_NAME: "x",
        GIT_AUTHOR_EMAIL: "x@example.org",
        GIT_COMMITTER_NAME: "x",
        GIT_COMMITTER_EMAIL: "x@example.org",
    };
    // A git hook of the repository that runs this suite would otherwise lend its own folder.
    for (const key of ["GIT_DIR", "GIT_WORK_TREE", "GIT_INDEX_FILE"])
        Reflect.deleteProperty(env, key);

    fs.cpSync(path.join(ROOT, "scripts", "lib"), path.join(workshop, "scripts", "lib"), {
        recursive: true,
    });
    fs.copyFileSync(
        path.join(ROOT, "scripts", "port-to-public.cjs"),
        path.join(workshop, "scripts", "port-to-public.cjs")
    );
    put("package.json", fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
    put("packages/core/package.json", '{ "name": "@geoleaf/core", "version": "0.0.0" }');
    put("scripts/generate-docs-tree.cjs", "");
    scanner(0);
    for (const file of WORKSHOP) put(file, "x");
    for (let i = 0; i < MIN_PUBLIC_FILES; i++) put(`packages/core/src/f${i}.ts`, "");
    git(work, "init", "-q", "-b", "main", workshop);
    git(work, "init", "-q", "-b", "main", "--bare", remote);
    commit();

    // The public repository as a former port left it: the workshop, its own files removed.
    const seed = path.join(work, "seed");
    git(work, "clone", "-q", workshop, seed);
    git(seed, "rm", "-rq", ...WORKSHOP);
    git(seed, "commit", "-qm", "x");
    git(seed, "push", "-q", remote, "main");

    put(FRESH, "x");
    put("packages/core/src/f0.ts", "changed");
    commit();
}, 120_000);
afterAll(() => fs.rmSync(work, { recursive: true, force: true }));

describe("the public port, before a file leaves for the first time", () => {
    it("names it in the dry run", () => {
        const { code, said } = port();
        expect(said).toContain("1 jamais publié(s)");
        expect(said).toContain(`+ ${FRESH}`);
        expect(said).not.toContain("+ packages/core/src/f0.ts");
        expect(code).toBe(0);
    });

    it("says it does not know them when the public repository does not answer", () => {
        const aside = `${remote}.aside`;
        fs.renameSync(remote, aside);
        try {
            const { code, said } = port();
            expect(said).toContain("PAS connus");
            expect(said).not.toContain("jamais publié(s)");
            expect(code).toBe(0);
        } finally {
            fs.renameSync(aside, remote);
        }
    });

    it("🔴 refuses to apply, and nothing leaves", () => {
        const before = head();
        const { code, said } = port("--apply");
        expect(said).toContain(`+ ${FRESH}`);
        expect(said).toContain("--accept-new");
        expect(code).toBe(1);
        expect(head()).toBe(before);
    });
});

describe("the secret scan of the public port", () => {
    it("🔴 stops a port it refuses, even one that was only to be kept", () => {
        scanner(1);
        commit();
        const before = head();
        for (const extra of [[], ["--no-push"]]) {
            const { code, said } = port("--apply", "--accept-new", ...extra);
            expect(said).toContain("SCANNED");
            expect(code).toBe(1);
            expect(head()).toBe(before);
        }
    });

    it("lets an accepted and clean batch leave", () => {
        scanner(0);
        commit();
        const before = head();
        const { code, said } = port("--apply", "--accept-new");
        expect(said).toContain("SCANNED");
        expect(code).toBe(0);
        expect(head()).not.toBe(before);
        expect(git(remote, "ls-tree", "-r", "--name-only", "main")).toContain(FRESH);
    });
});
