/**
 * RELEASE-HAND-OVER — the two scripts that let the publish job run without installing.
 *
 * The release workflow builds in one job and publishes in another: the job holding the
 * right to sign a publication receives tarballs, and `verify-workflow-permissions.cjs`
 * refuses a job that holds that right and installs or builds. Both halves are judged here
 * on fixtures, because neither can be seen failing on the repository's own files once they
 * are correct:
 *
 *  - `scripts/lib/publish-target.cjs` must refuse a tarball its manifest does not vouch
 *    for — wrong version, altered bytes, missing file, path outside the directory;
 *  - `scripts/verify-workflow-permissions.cjs` must turn red on a workflow that grants
 *    `id-token: write` to an installing job, including by INHERITANCE from the workflow;
 *  - `scripts/lib/port-safety.cjs` must refuse a symbolic link in the batch ported to the
 *    public repository, since the copy would publish the content of its target.
 */
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const requireCjs = createRequire(import.meta.url);

interface PublishTarget {
    digestOf(file: string): string;
    publishTarget(name: string, version: string, env?: Record<string, string>): string[];
    packedEntry(out: string, name: string): { filename: string; version: string };
}
interface Finding {
    rule: string;
    file: string;
    job: string;
}
interface WorkflowGate {
    judgeDirectory(dir: string): { findings: Finding[]; files: number; steps: number };
}

interface PortSafety {
    findSymlinks(root: string, files: string[]): string[];
    assertNoSymlink(root: string, files: string[]): void;
}

const port = requireCjs("../../../../scripts/lib/port-safety.cjs") as PortSafety;
const target = requireCjs("../../../../scripts/lib/publish-target.cjs") as PublishTarget;
const gate = requireCjs("../../../../scripts/verify-workflow-permissions.cjs") as WorkflowGate;

let tmp = "";

beforeAll(() => {
    tmp = mkdtempSync(join(tmpdir(), "geoleaf-release-hand-over-"));
});

afterAll(() => {
    rmSync(tmp, { recursive: true, force: true });
});

function tarballs(name: string, entry: Record<string, string>, bytes?: string): string {
    const dir = mkdtempSync(join(tmp, "tarballs-"));
    if (bytes !== undefined) writeFileSync(join(dir, "pkg-1.0.0.tgz"), bytes);
    writeFileSync(join(dir, "manifest.json"), JSON.stringify({ [name]: entry }));
    return dir;
}

function goodEntry(bytes: string): Record<string, string> {
    const probe = mkdtempSync(join(tmp, "probe-"));
    writeFileSync(join(probe, "f"), bytes);
    return {
        file: "pkg-1.0.0.tgz",
        version: "1.0.0",
        integrity: target.digestOf(join(probe, "f")),
    };
}

describe("publish-target — what `npm publish` is pointed at", () => {
    it("publishes from the workspace when no tarball directory is named", () => {
        expect(target.publishTarget("@x/pkg", "1.0.0", {})).toEqual(["--workspace=@x/pkg"]);
    });

    it("returns the tarball its manifest vouches for", () => {
        const dir = tarballs("@x/pkg", goodEntry("bytes"), "bytes");
        expect(target.publishTarget("@x/pkg", "1.0.0", { GEOLEAF_TARBALLS: dir })).toEqual([
            join(dir, "pkg-1.0.0.tgz"),
        ]);
    });

    it("🛑 refuses a tarball packed at another version", () => {
        const dir = tarballs("@x/pkg", goodEntry("bytes"), "bytes");
        expect(() => target.publishTarget("@x/pkg", "1.0.1", { GEOLEAF_TARBALLS: dir })).toThrow(
            /1\.0\.0.*1\.0\.1/
        );
    });

    it("🛑 refuses bytes that do not match the recorded digest", () => {
        const dir = tarballs("@x/pkg", goodEntry("bytes"), "other bytes");
        expect(() => target.publishTarget("@x/pkg", "1.0.0", { GEOLEAF_TARBALLS: dir })).toThrow(
            /empreinte/
        );
    });

    it("🛑 refuses a package the manifest does not name, a missing file, a path", () => {
        const env = (dir: string): Record<string, string> => ({ GEOLEAF_TARBALLS: dir });
        const named = tarballs("@x/other", goodEntry("bytes"), "bytes");
        expect(() => target.publishTarget("@x/pkg", "1.0.0", env(named))).toThrow(/ne nomme pas/);
        const missing = tarballs("@x/pkg", goodEntry("bytes"));
        expect(() => target.publishTarget("@x/pkg", "1.0.0", env(missing))).toThrow(/absent/);
        const escaped = tarballs("@x/pkg", { ...goodEntry("bytes"), file: "../pkg-1.0.0.tgz" });
        expect(() => target.publishTarget("@x/pkg", "1.0.0", env(escaped))).toThrow(/refusé/);
    });
});

describe("packedEntry — what `npm pack --json` printed, whichever npm printed it", () => {
    const entry = { name: "@x/pkg", version: "1.2.3", filename: "x-pkg-1.2.3.tgz" };
    const read = { filename: "x-pkg-1.2.3.tgz", version: "1.2.3" };

    it("reads the array npm prints up to 11", () => {
        expect(target.packedEntry(JSON.stringify([entry]), "@x/pkg")).toEqual(read);
    });

    it("🛑 reads the object keyed by name that npm 12 prints", () => {
        expect(target.packedEntry(JSON.stringify({ "@x/pkg": entry }), "@x/pkg")).toEqual(read);
    });

    it("🛑 refuses an output that names no tarball for the package", () => {
        expect(() => target.packedEntry("[]", "@x/pkg")).toThrow(/@x\/pkg/);
        expect(() => target.packedEntry(JSON.stringify({ "@x/other": entry }), "@x/pkg")).toThrow();
        expect(() => target.packedEntry(JSON.stringify([{ name: "@x/pkg" }]), "@x/pkg")).toThrow();
    });
});

function workflows(files: Record<string, string>): string {
    const dir = mkdtempSync(join(tmp, "workflows-"));
    mkdirSync(dir, { recursive: true });
    for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text);
    return dir;
}

const rules = (dir: string): string[] =>
    gate.judgeDirectory(dir).findings.map((f) => `${f.rule} ${f.file} ${f.job}`);

describe("verify-workflow-permissions — a right is tied to what the job runs", () => {
    it("🛑 WFP-01 — id-token inherited from the workflow reaches an installing job", () => {
        const dir = workflows({
            "p.yml":
                "permissions:\n  id-token: write\njobs:\n  a:\n    environment: npm\n    steps:\n      - run: npm ci\n",
        });
        expect(rules(dir)).toEqual(["WFP-05 p.yml —", "WFP-01 p.yml a"]);
    });

    it("🛑 WFP-01 — a build counts as much as an install", () => {
        const dir = workflows({
            "p.yml":
                "jobs:\n  a:\n    environment: npm\n    permissions:\n      id-token: write\n    steps:\n      - run: |\n          echo x\n          npx turbo run build\n",
        });
        expect(rules(dir)).toEqual(["WFP-01 p.yml a"]);
    });

    it("accepts id-token on a job that only publishes, next to an installing job without it", () => {
        const dir = workflows({
            "p.yml":
                "permissions:\n  contents: read\njobs:\n  build:\n    steps:\n      - run: npm ci\n" +
                "  publish:\n    environment: npm\n    permissions:\n      id-token: write\n    steps:\n      - run: node scripts/publish-one.cjs x\n",
        });
        expect(rules(dir)).toEqual([]);
    });

    it("admits npm itself, pinned and without install scripts — and nothing looser", () => {
        const job = (line: string): string =>
            `jobs:\n  a:\n    environment: npm\n    permissions:\n      id-token: write\n    steps:\n      - run: ${line}\n`;
        const dir = workflows({
            "exact.yml": job(`npm install -g --ignore-scripts "npm@12.0.2"`),
            "variable.yml": job(`npm install -g --ignore-scripts "npm@\${NPM_PUBLISH_VERSION}"`),
            "scripts.yml": job(`npm install -g "npm@12.0.2"`),
            "range.yml": job(`npm install -g --ignore-scripts "npm@latest"`),
            "second.yml": job(`npm install -g --ignore-scripts "npm@12.0.2" left-pad`),
        });
        expect(rules(dir).sort()).toEqual([
            "WFP-01 range.yml a",
            "WFP-01 scripts.yml a",
            "WFP-01 second.yml a",
        ]);
    });

    it("🛑 WFP-02 — contents: write demands a repository guard", () => {
        const body = "    permissions:\n      contents: write\n    steps:\n      - run: git push\n";
        const dir = workflows({
            "bare.yml": `jobs:\n  a:\n${body}`,
            "guarded.yml": `jobs:\n  a:\n    if: github.repository == 'o/r'\n${body}`,
            "or.yml": `jobs:\n  a:\n    if: github.repository == 'o/r' || always()\n${body}`,
        });
        expect(rules(dir).sort()).toEqual(["WFP-02 bare.yml a", "WFP-02 or.yml a"]);
    });

    it("🛑 WFP-03 — the job that pushes neither installs nor builds", () => {
        const dir = workflows({
            "p.yml":
                "jobs:\n  a:\n    if: github.repository == 'o/r'\n    permissions:\n      contents: write\n" +
                "    steps:\n      - run: npm ci\n      - run: git push\n",
        });
        expect(rules(dir)).toEqual(["WFP-03 p.yml a"]);
    });

    it("🛑 WFP-06 — a job holding id-token says from where it may run", () => {
        const holder = (guard: string): string =>
            `jobs:\n  a:\n${guard}    permissions:\n      id-token: write\n    steps:\n      - run: echo\n`;
        const repository = "github.repository == 'o/r'";
        const main = "github.ref == 'refs/heads/main'";
        const dir = workflows({
            "bare.yml": holder(""),
            "branch.yml": holder(`    if: ${main}\n`),
            "repository.yml": holder(`    if: ${repository}\n`),
            "both.yml": holder(`    if: ${repository} && ${main}\n`),
            "expression.yml": holder(
                `    if: \${{ (${repository}) && ${main} && !cancelled() }}\n`
            ),
            "either.yml": holder(`    if: ${repository} || ${main}\n`),
            "escape.yml": holder(`    if: ${repository} && ${main} || always()\n`),
            "other.yml": holder(`    if: github.repository != 'o/r' && ${main}\n`),
            "negated.yml": holder(`    if: ${"$"}{{ !(${repository} && ${main}) }}\n`),
            "named.yml": holder(`    if: contains('${"github.repository == "}', 'x') && ${main}\n`),
            "environment.yml": holder("    environment: npm\n"),
        });
        expect(rules(dir).sort()).toEqual([
            "WFP-06 bare.yml a",
            "WFP-06 branch.yml a",
            "WFP-06 either.yml a",
            "WFP-06 escape.yml a",
            "WFP-06 named.yml a",
            "WFP-06 negated.yml a",
            "WFP-06 other.yml a",
            "WFP-06 repository.yml a",
        ]);
    });

    it("🛑 WFP-00 — a workflow read without a single step is not a green", () => {
        expect(rules(workflows({ "empty.yml": "jobs: {}\n" }))).toEqual(["WFP-00 empty.yml —"]);
        expect(rules(workflows({}))[0]).toMatch(/^WFP-00 /);
    });

    it("🛑 WFP-04 — a job or workflow env never reads the runner context, a step may", () => {
        const step =
            "    steps:\n      - run: echo\n        env:\n          T: ${{ runner.temp }}\n";
        const dir = workflows({
            "job.yml": "jobs:\n  a:\n    env:\n      T: ${{ runner.temp }}/x\n" + step,
            "top.yml": "env:\n  T: ${{ runner.os }}\njobs:\n  a:\n" + step,
            "ok.yml": "jobs:\n  a:\n    env:\n      T: ${{ github.workspace }}/x\n" + step,
        });
        expect(rules(dir).sort()).toEqual(["WFP-04 job.yml a", "WFP-04 top.yml —"]);
    });
});

describe("port-safety — the public port copies files, never what a link points at", () => {
    it("🛑 refuses a batch that contains a symbolic link, naming it", () => {
        const root = mkdtempSync(join(tmp, "port-"));
        writeFileSync(join(root, "plain.md"), "x");
        writeFileSync(join(root, "secret.txt"), "never public");
        symlinkSync(join(root, "secret.txt"), join(root, "link.md"));

        expect(port.findSymlinks(root, ["plain.md", "link.md"])).toEqual(["link.md"]);
        expect(() => port.assertNoSymlink(root, ["plain.md", "link.md"])).toThrow(/link\.md/);
        expect(() => port.assertNoSymlink(root, ["plain.md"])).not.toThrow();
    });
});
