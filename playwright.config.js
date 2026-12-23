// @ts-check
// E2E Playwright — deploy variants (e2e/)

import { defineConfig, devices } from "@playwright/test";
import { launchOptions } from "./e2e/helpers/launch-options.js";
import { baseURL, isNginxTarget, hostResolverArgs } from "./e2e/helpers/base-url.js";
import { e2eWorkers } from "./e2e/helpers/worker-budget.js";

/**
 * The WebKit projects — declared under the `nginx` target ONLY.
 *
 * 🛑 THE REASON IS MEASURED, NOT ASSUMED. The page declares `upgrade-insecure-requests`, and the
 * default `ports` target serves plain HTTP. Chromium exempts the local loopback from that
 * directive; WebKit does not: it rewrites every sub-resource of the page to `https://localhost`,
 * and each fails its TLS handshake — no script of the application ever runs. That was the whole
 * first WebKit night on the public runner: seven tests, seven times this signature. Replayed
 * locally without any server, on a page served by Playwright's router: `127.0.0.1` is rewritten
 * too, and `bypassCSP` does not prevent it. The `nginx` target serves HTTPS, where nothing is
 * rewritten — it is where these projects were proven, and where they run.
 *
 * ⚠️ Consequence for the reading rule of the two targets: a WebKit red has NO `ports` replay.
 * Giving WebKit an HTTPS origin on the runner is a harness change of its own, not a flag here.
 */
const WEBKIT_PROJECTS = [
    {
        // WebKit — the engine behind every iOS browser, and one no spec had ever run: the
        // mobile verdicts of the suite were deductions nothing in the repository could
        // confirm.
        //
        // ⚠️ BOUNDED, like `chromium-touch`: `testMatch` NAMES the specs proven on this
        // engine. A spec joins after it has been seen green here, never by pattern — the suite
        // was written against Chromium, and a first WebKit run is a measurement, not a gate.
        //
        // 🛑 `launchOptions: {}` IS REQUIRED. The top-level `use.launchOptions` carries
        // Chromium-only flags, and Playwright merges `use` key by key: without this override
        // WebKit would be handed SwiftShader and `--host-resolver-rules`.
        //
        // ⚠️ Under `E2E_TARGET=nginx` WebKit resolves the vhosts through the system resolver.
        // `demo.` and `demo.full.geoleaf.local.test` resolve on the workstation;
        // `demo.coverage.` does not — never admit a spec that targets `coverage`.
        //
        // 🛑 `e2e/39-editor-photo-token.spec.js` IS OUT, and not for a product reason. Measured
        // on 2026-09-12: under `context.setOffline(true)` this WebKit fails EVERY local Blob/File
        // read — `FileReader` rejects with `NotReadableError`, `fetch(blob:)` fails — in an
        // ephemeral and in a persistent context alike, and reads again once back online.
        // Chromium reads them offline, as a real browser does. That spec attaches its photo
        // off-network, so the capture cannot even be read, and the form reports a failed upload.
        // A second trait stacks on it: these contexts are non-persistent, and IndexedDB refuses
        // Blob/File values there ("Error preparing Blob/File data to be stored in object store").
        // Re-admit it only once a WebKit run reads a File offline — and re-measure the store.
        name: "webkit",
        testMatch: [
            "e2e/38-editor-line-edit.spec.js",
            "e2e/43-editor-polygon-edit.spec.js",
            "e2e/87-isochrone-layer-order.spec.js",
        ],
        testIgnore: ["**/.claude/**"],
        use: { ...devices["Desktop Safari"], deviceScaleFactor: 1, launchOptions: {} },
    },
    {
        // WebKit with a finger — same bounds and same override as `webkit` above.
        //
        // ⚠️ Desktop Safari's user agent, NOT an iPhone preset: an iOS user agent opens the
        // PWA install banner, a bottom sheet over exactly what these specs measure. The
        // phone is the viewport, the touch input and `isMobile`, as in `chromium-touch`.
        //
        // ⚠️ `e2e/33-measure-drag.touch.spec.js` cannot join: its drags go through CDP
        // (`e2e/helpers/touch.js`), which WebKit does not have.
        name: "webkit-touch",
        testMatch: ["e2e/42-form-drawer-keyboard.touch.spec.js"],
        testIgnore: ["**/.claude/**"],
        use: {
            ...devices["Desktop Safari"],
            viewport: { width: 390, height: 844 },
            hasTouch: true,
            isMobile: true,
            deviceScaleFactor: 1,
            launchOptions: {},
        },
    },
];

export default defineConfig({
    // Deploy variants only (e2e/)
    testDir: ".",
    // Two entries and not a brace pattern: `check-js-test-debt.cjs` reads these globs to
    // prove that every spec on disk is collected.
    testMatch: ["e2e/**/*.spec.js", "e2e/**/*.spec.ts"],
    // Never scan Claude Code worktree copies (.claude/worktrees/*) — they carry
    // their own node_modules and duplicate every spec, which crashes the loader
    // ("Requiring @playwright/test second time").
    testIgnore: ["**/.claude/**"],

    fullyParallel: false,
    forbidOnly: !!process.env.CI,
    retries: process.env.CI ? 2 : 0,
    // Derived from the host rather than pinned, on the pattern this repository already
    // applies to Vitest (`packages/build-config/vitest/worker-budget.mjs`). The motive lives
    // in `e2e/helpers/worker-budget.js`, with the measurement that supports it — and the
    // point of deriving is precisely that the motive can no longer be a value nobody wrote
    // down: a constant imposes the slowest machine's answer on every machine.
    //
    // ⚠️ This line read `workers: 1` with nothing beside it. What justified the 1 was assumed
    // to be shared browser state; measured, service workers, Cache Storage and IndexedDB are
    // per BrowserContext and therefore isolated between workers by construction. The only
    // genuinely shared resource is the backend, and the helper REFUSES a parallel run while
    // its bindings are present rather than leaving the collision to chance.
    workers: e2eWorkers(),
    // EXPLICIT paths. Two defects, both closed here:
    //   1. `playwright.coverage.config.js` declared the SAME `outputFolder` as
    //      this file: running the coverage variant after the full suite silently
    //      overwrote its report. That config was DELETED in the same commit (its
    //      `testMatch` was a strict subset of this one's, and spec 07 sets its
    //      own `baseURL`) — the collision resolves by subtraction.
    //   2. no `outputDir` was declared, so results fell into Playwright's default
    //      `test-results/` — namesake of the Vitest reporter's
    //      `test-results.json` FILE (written in each package by the coverage
    //      run, read by check-test-failures.cjs), which is unrelated and does
    //      not move.
    //
    // ⚠️ `outputDir` and `outputFolder` must stay SIBLINGS, never nested: the
    // HTML reporter empties its folder before generating and Playwright refuses
    // the configuration if one contains the other.
    outputDir: "artifacts/playwright/results",
    reporter: [
        // ⚠️ `open: 'never'` — the `'on-failure'` default STARTS an HTTP server to
        // serve the report, which is forbidden in a session. Pre-existing risk,
        // closed here.
        ["html", { outputFolder: "artifacts/playwright/report", open: "never" }],
        ["list"],
        // The TIMELINE of the run: for every attempt of every test, the worker that ran it
        // and when. `list` prints tests in the order they finish and names no worker, so a
        // test killed by its predecessor's teardown could be told from a test unstable by
        // itself only by guessing who ran before it. A SIBLING of the two paths above, for
        // the reason written there. The CI uploads it on green runs too: a flaky test leaves
        // the run green, and that is exactly the run whose order needs reading.
        //
        // ⚠️ The path is overridable, and one caller must override it:
        // `scripts/run-backend-contract.cjs` runs Playwright again AFTER the suite, with this
        // same config. Writing the same file, it replaced the suite's timeline with its own
        // two specs before the CI uploaded it — every uploaded timeline from 11 to 16/10/2026
        // held those seventeen tests and nothing else.
        [
            "json",
            {
                outputFile:
                    process.env.GEOLEAF_E2E_TIMELINE || "artifacts/playwright/timeline.json",
            },
        ],
    ],
    timeout: 60 * 1000,

    use: {
        // Default baseURL: deploy-core (port 8766, or its nginx vhost under E2E_TARGET=nginx)
        baseURL: baseURL("core"),
        trace: "on-first-retry",
        screenshot: "only-on-failure",
        video: "retain-on-failure",
        viewport: { width: 1280, height: 720 },
        ignoreHTTPSErrors: true,
        // ⚠️ 30 s, and NOT 10 s — raised on 2026-08-01. CI run 30703087739
        // produced 5 `locator.click: Timeout 10000ms` (4 counted failed, 1 flaky
        // as it passed on retry) that no local run ever saw. `retries: 2` being
        // active in CI, each of the 4 failed THREE times: these are not flakes.
        // Their call log is explicit, and it says the opposite of what a quick
        // read suggests:
        //
        //     - element is visible, enabled and stable      ← stability PASSES
        //     - scrolling into view if needed / done scrolling
        //     - performing click action                     ← IT BLOCKS HERE
        //
        // So neither an unstable element nor an overlay: it is the event
        // DISPATCH whose ack the renderer does not return, because its main
        // thread is busy. The action budget measures an ack latency, not an
        // animation duration.
        //
        // Measurement of the same action (`.gl-emprise-ok`) degrading this
        // machine toward the runner:
        //
        //     24 cores, CPU throttle ×8   → 1,887 ms
        //      2 cores, no throttle       → 4,641 ms
        //      2 cores + throttle ×4      → 8,093 ms   ← 81 % of the budget, on a
        //                                                machine LESS degraded
        //                                                than the runner
        //
        // ⚠️ The factor that counts is the CORE COUNT, not
        // `setCPUThrottlingRate`: the latter only throttles the JS thread, while
        // SwiftShader rasterises in parallel. A throttle-only repro stays
        // optimistic — `taskset -c 0,1` is needed. (`E2E_HW_GL` undefined here ⇒
        // this machine ALREADY runs under SwiftShader like CI; GL is not the
        // variable, unlike the perf-baseline.)
        //
        // The value is aligned on `navigationTimeout`: both wait on the same
        // thread.
        actionTimeout: 30 * 1000,
        navigationTimeout: 30 * 1000,
        // Force software WebGL on GPU-less hosts (CI/WSL); opt out with E2E_HW_GL=1.
        // 🛑 CHROMIUM-ONLY FLAGS. Playwright merges `use` key by key, so every other engine's
        // project must override `launchOptions` — the WebKit projects below set `{}`.
        // `hostResolverArgs` is empty on the default target — spreading it is a no-op there.
        launchOptions: {
            ...launchOptions,
            args: [...(launchOptions.args || []), ...hostResolverArgs],
        },
    },

    projects: [
        {
            name: "chromium",
            use: { ...devices["Desktop Chrome"] },
            // 🛑 A PROJECT-level `testIgnore` OVERWRITES the config-level one — it
            // does NOT add to it (`playwright/lib/common/index.js`, `takeFirst`).
            // The `**/.claude/**` of line 15 thus vanishes for this project as
            // soon as the key is declared here, and the worktree copies return
            // with the double-load crash the comment above describes. It is
            // COPIED, not a redundancy.
            testIgnore: ["**/.claude/**", "e2e/**/*.touch.spec.js", "e2e/**/*.touch.spec.ts"],
        },
        {
            // Two mobile defects the synthetic mouse cannot see, by construction
            // and not by accident:
            //   · editor  — at the 1st tap, Terra Draw lays a LineString [c, c]
            //     and NOTHING else. On desktop the hover moves the 2nd vertex and
            //     masks the defect; with a finger there is no hover.
            //   · measure — `createDragTool` filters on
            //     `originalEvent.button !== 0`, which a TouchEvent cannot
            //     satisfy.
            //
            // ⚠️ This project does NOT REPLAY the suite by finger: `testMatch`
            // bounds it to the specs written for it. A tag `grep:` would have
            // LOADED the 40+ files to keep only two.
            //
            // ⚠️ The touch specs stay FLAT in `e2e/` — hence the suffix rather
            // than a subdirectory. `scripts/check-e2e-wait-signature.cjs` reads
            // `e2e/` through a NON-RECURSIVE `readdirSync`: an `e2e/touch/` would
            // escape the gate IN SILENCE.
            name: "chromium-touch",
            testMatch: ["e2e/**/*.touch.spec.js", "e2e/**/*.touch.spec.ts"],
            testIgnore: ["**/.claude/**"],
            use: {
                ...devices["Desktop Chrome"],
                // Both plugins' niche is mobile, and 390×844 is the value already
                // retained by `09-editor.spec.js`.
                viewport: { width: 390, height: 844 },
                hasTouch: true,
                // Safe here, and verified rather than assumed: `isMobile` makes
                // the `<meta name="viewport">` count, which both served variants
                // do declare as `width=device-width`. Without that meta, Chromium
                // would fall back to 980 CSS px and the mobile layout would NOT
                // be exercised.
                isMobile: true,
                // ⚠️ Do NOT take `devices["Pixel 7"]` wholesale: it carries a
                // `deviceScaleFactor: 2.625` — which triples the surface to
                // rasterise under the `launchOptions`' software SwiftShader — and
                // an Android UA, yet product code already branches on the UA
                // (cf. `23-pwa-install-banner.spec.js`).
                deviceScaleFactor: 1,
            },
        },
        // WebKit only where it can load the page — see `WEBKIT_PROJECTS`.
        ...(isNginxTarget ? WEBKIT_PROJECTS : []),
    ],

    // Auto-start servers, one per deploy variant under test (5.5 — 3, not 4):
    //   8766 deploy-core · 8768 deploy-full · 8769 deploy-coverage
    // 8769 is a distinct axis (instrumented copy of deploy-core, built by
    // build-deploy-coverage.cjs), not a plugin variant. 8767 was retired with deploy-storage.
    //
    // ⚠️ EMPTY UNDER E2E_TARGET=nginx, and that is the whole point of the target: the four
    // deploy folders are already served by the persistent dev nginx (docker-compose.dev.yml),
    // so the suite runs WITHOUT STARTING ANY SERVER. Do not "simplify" this ternary away —
    // it is the property that makes the suite runnable in a Claude Code session at all.
    webServer: isNginxTarget
        ? []
        : [
              {
                  command:
                      "node node_modules/http-server/bin/http-server deploy/deploy-core -p 8766 -c0 --cors",
                  url: "http://localhost:8766",
                  reuseExistingServer: !process.env.CI,
                  timeout: 60 * 1000,
                  stdout: "pipe",
                  stderr: "pipe",
              },
              // ARCHI S8 — 8767 (deploy-storage) is gone: storage now ships in BOTH gated variants,
              // so a storage-only deploy tested nothing the others did not. Its 2 specs moved to 8768.
              {
                  command:
                      "node node_modules/http-server/bin/http-server deploy/deploy-full -p 8768 -c0 --cors",
                  url: "http://localhost:8768",
                  reuseExistingServer: !process.env.CI,
                  timeout: 60 * 1000,
                  stdout: "pipe",
                  stderr: "pipe",
              },
              {
                  command:
                      "node node_modules/http-server/bin/http-server deploy/deploy-coverage -p 8769 -c0 --cors",
                  url: "http://localhost:8769",
                  reuseExistingServer: !process.env.CI,
                  timeout: 60 * 1000,
                  stdout: "pipe",
                  stderr: "pipe",
              },
          ],
});
