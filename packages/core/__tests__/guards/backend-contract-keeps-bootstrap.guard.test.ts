/**
 * @file backend-contract-keeps-bootstrap.guard.test.ts
 * @description Guard test — the backend contract runner never touches the workstation's
 * `connector.local.js`, and still hands the specs a bench token.
 *
 * Why this guard exists (01/12/2026)
 * --------------------------------------
 * `scripts/run-backend-contract.cjs` wrote its own bootstrap over that git-ignored file. The
 * original was lost, and the next build of the local variant served the bench's bootstrap.
 * No gate could see it: the file is in no commit, and the run came out green.
 *
 * The REAL script is played in a throwaway root, with `docker`, `npm` and `npx` replaced by
 * witnesses. The bootstrap is judged on its bytes, its inode and its mtime, so a script that
 * would write then restore is red as well: between the two, a build could copy the wrong file
 * and a kill would leave it there.
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const here = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(here, "../../../..");
const SENTINEL = "// workstation bootstrap, must survive\n";

/** Runs the real `readDevConnector()` from the child's environment, then exits as asked. */
const WITNESS = `
import fs from "node:fs";
import(process.env.WITNESS_HELPER).then(({ readDevConnector }) => {
    fs.writeFileSync(process.env.WITNESS_OUT, JSON.stringify(readDevConnector()));
    process.exit(Number(process.env.WITNESS_EXIT));
});
`;

let root: string;
let bootstrap: string;
let out: string;

function stub(name: string, body: string): void {
    fs.writeFileSync(path.join(root, "bin", name), body, { mode: 0o755 });
}

function play(exit: number): { status: number | null; seen: unknown } {
    const env: Record<string, string | undefined> = {
        ...process.env,
        PATH: path.join(root, "bin") + path.delimiter + process.env.PATH,
        // Skips the workstation's browser queue: nothing here opens a browser.
        FILE_TESTS_TENUE: "1",
        WITNESS_HELPER: pathToFileURL(path.join(REPO_ROOT, "e2e/helpers/dev-connector.js")).href,
        WITNESS_OUT: out,
        WITNESS_EXIT: String(exit),
    };
    delete env.GEOLEAF_BENCH_BASE_URL;
    delete env.GEOLEAF_BENCH_TOKEN;
    const run = spawnSync(process.execPath, ["scripts/run-backend-contract.cjs"], {
        cwd: root,
        env,
        encoding: "utf8",
    });
    return {
        status: run.status,
        seen: fs.existsSync(out) ? JSON.parse(fs.readFileSync(out, "utf8")) : run.stderr,
    };
}

beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), "geoleaf-contract-"));
    for (const dir of ["bin", "scripts", "docker/backend", "apps/geoleaf-app"]) {
        fs.mkdirSync(path.join(root, dir), { recursive: true });
    }
    fs.copyFileSync(
        path.join(REPO_ROOT, "scripts/run-backend-contract.cjs"),
        path.join(root, "scripts/run-backend-contract.cjs")
    );
    for (const sql of ["01-schema.sql", "02-seed.sql"]) {
        fs.writeFileSync(path.join(root, "docker/backend", sql), "-- witness\n");
    }
    fs.writeFileSync(path.join(root, "witness.mjs"), WITNESS);
    stub("docker", "#!/bin/sh\ncat > /dev/null\nexit 0\n");
    stub("npm", "#!/bin/sh\nexit 0\n");
    stub("npx", `#!/bin/sh\nexec "${process.execPath}" "${path.join(root, "witness.mjs")}"\n`);
    bootstrap = path.join(root, "apps/geoleaf-app/connector.local.js");
    out = path.join(root, "seen.json");
});

afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

describe("run-backend-contract — the workstation bootstrap is not its file", () => {
    // Green specs, then red ones: the failing path throws before any line that would follow.
    it.each([0, 1])("leaves the existing bootstrap untouched, specs exiting %i", (exit) => {
        fs.writeFileSync(bootstrap, SENTINEL);
        const before = fs.statSync(bootstrap);
        const { status } = play(exit);
        // Proves the run went all the way to the specs, not that it died earlier.
        expect(fs.existsSync(out), "the specs were never reached").toBe(true);
        expect(status === 0).toBe(exit === 0);
        const after = fs.statSync(bootstrap);
        // A boolean, so that a red guard never prints the token it found there.
        expect(fs.readFileSync(bootstrap, "utf8") === SENTINEL, "bytes changed").toBe(true);
        expect([after.ino, after.mtimeMs]).toEqual([before.ino, before.mtimeMs]);
    });

    it("creates none where there was none", () => {
        play(0);
        expect(fs.existsSync(out), "the specs were never reached").toBe(true);
        expect(fs.existsSync(bootstrap)).toBe(false);
    });

    it("hands the specs the bench's origin and a signed token", () => {
        const seen = play(0).seen as { baseUrl?: string; token?: string } | null;
        expect(seen?.baseUrl).toBe("https://localhost:8099");
        // A boolean here too: the token stays out of a red report.
        expect(/^ey[\w-]+\.[\w-]+\.[\w-]+$/.test(seen?.token ?? "")).toBe(true);
    });
});
