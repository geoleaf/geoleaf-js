// E2E target resolution — WHICH server serves each deploy variant.
//
// WHY THIS FILE EXISTS. Every spec used to hardcode `http://localhost:876X` (40 literals
// over 30 files). That pinned the whole suite to the http-servers `playwright.config.js`
// starts, and starting a server is forbidden in a Claude Code session — so the suite could
// only ever be run by Mattieu, and it stayed red for four days because nobody could look at
// it. The URLs were the blocker, NOT the infrastructure: the dev nginx of
// `docker-compose.dev.yml` already serves the very same `deploy/` folders, permanently, over
// https, on four vhosts. `E2E_TARGET=nginx` points the suite at them and starts NOTHING.
//
// THE DEFAULT IS UNCHANGED. `.github/workflows/ci.yml` runs `npm run test:e2e` with no env
// var, and must keep starting its own servers on the same ports as before. `ports` is the
// reference target: it is the one whose headers, CORS and perf figures the assertions were
// written against (see the `nginx` caveat below).
//
// ⚠️ THE TWO TARGETS ARE NOT ISOMORPHIC. Under nginx: no `Access-Control-Allow-Origin: *`
// (http-server runs with `--cors`), `X-Frame-Options: SAMEORIGIN` + `Content-Security-Policy:
// frame-ancestors 'self'` are added, `Cache-Control: no-store`, HTTP/2, and an https origin.
// A test that asserts on headers, framing or timing may legitimately differ. A red seen only
// under nginx is a lead, not a verdict — re-check it on `ports` before calling it a bug.

/**
 * variant → URL, per target. The variant names are the vocabulary the specs use; the ports
 * are the ones `playwright.config.js` starts, the hosts the ones `docker/nginx.dev.conf`
 * serves. Both columns must stay in sync with those two files.
 *
 * ⚠️ `deploy-local` IS SERVED BY NGINX AND DELIBERATELY ABSENT FROM HERE —
 * do not "fix" the asymmetry. It is the workstation variant
 * (`npm run build:deploy:local`), the only one embedding the token-carrying
 * dev bootstrap; no spec targets it through a server (the studio's spec,
 * the one plugin it alone ships, serves it from disk), and adding it would force
 * `playwright.config.js` to start a fourth http-server for a target nobody
 * proves. The specs that need the token read it Node-side from the source
 * and call `configure()` themselves (cf. `readDevConnector()` in
 * `dev-connector.ts`) — which is what makes them independent of
 * whatever lies on the workstation.
 */
/**
 * Shifts the three `ports` of the default target, for a second checkout on the same machine.
 *
 * 🛑 TWO CHECKOUTS ON THE SAME PORTS READ EACH OTHER'S DEPLOY, and nothing says so: the
 * `webServer` block reuses a server that already answers (`reuseExistingServer`), so a suite
 * run from a worktree while another checkout serves 8766 judges THAT checkout's `deploy/`
 * and comes out green or red about files it never built. An offset gives the worktree ports
 * nobody else holds; `playwright.config.js` derives its servers from the URLs below, so the
 * two cannot disagree. Unset — the CI and the main checkout — nothing moves.
 */
const PORT_OFFSET_ENV = "GEOLEAF_E2E_PORT_OFFSET";
const portOffset = Number.parseInt(process.env[PORT_OFFSET_ENV] || "0", 10);
if (!Number.isInteger(portOffset) || portOffset < 0 || portOffset > 50000) {
    throw new Error(
        `${PORT_OFFSET_ENV}="${process.env[PORT_OFFSET_ENV]}" is not a port offset — expected an integer from 0 to 50000`
    );
}

/** A deploy variant the suite can aim at. */
type Variant = "core" | "full" | "coverage";

const TARGETS = {
    ports: {
        core: `http://localhost:${8766 + portOffset}`,
        full: `http://localhost:${8768 + portOffset}`,
        coverage: `http://localhost:${8769 + portOffset}`,
    },
    nginx: {
        core: "https://demo.geoleaf.local.test",
        full: "https://demo.full.geoleaf.local.test",
        coverage: "https://demo.coverage.geoleaf.local.test",
    },
} satisfies Record<string, Record<Variant, string>>;

/** A target this file knows how to resolve. */
type TargetName = keyof typeof TARGETS;

const isTargetName = (name: string): name is TargetName => name in TARGETS;

const requested = process.env.E2E_TARGET || "ports";

// Fail loud on a typo. A silent fallback to `ports` would be the worst outcome available:
// `E2E_TARGET=ngnix` would quietly re-enable the webServer block and START FOUR SERVERS,
// which is the one thing this file exists to prevent.
if (!isTargetName(requested)) {
    throw new Error(
        `E2E_TARGET="${requested}" is not a known target — expected one of: ${Object.keys(TARGETS).join(", ")}`
    );
}

const TARGET: TargetName = requested;

/** True when the suite runs against the persistent nginx vhosts (⇒ no server to start). */
const isNginxTarget = TARGET === "nginx";

/**
 * Resolves a deploy variant to its base URL for the active target.
 */
function baseURL(variant: Variant): string {
    const url: string | undefined = TARGETS[TARGET][variant];
    if (!url) {
        throw new Error(
            `Unknown deploy variant "${variant}" — expected one of: ${Object.keys(TARGETS[TARGET]).join(", ")}`
        );
    }
    return url;
}

/**
 * Chromium args for the active target. The `*.geoleaf.local.test` names resolve through the
 * Windows hosts file, which carries `demo.` and `demo.full.` but NOT
 * `demo.coverage.`. Mapping the whole wildcard to 127.0.0.1 removes the need to edit it —
 * a Windows-side action nobody can take from inside WSL.
 * Empty on the `ports` target: spread it unconditionally.
 */
const hostResolverArgs = isNginxTarget
    ? [
          "--host-resolver-rules=MAP *.geoleaf.local.test 127.0.0.1",
          // 🛑 REQUIRED TO REGISTER A SERVICE WORKER on these vhosts, and NOT interchangeable
          // with the context-level `ignoreHTTPSErrors: true`.
          //
          // That option covers navigation and page `fetch` — a `HEAD /sw-core.js` returns 200
          // with it — but NOT the fetch of the SERVICE WORKER SCRIPT. Chromium refuses the
          // registration outright: «An SSL certificate error occurred when fetching the
          // script». The dev certificate is locally issued, so the browser-level flag is the
          // only thing that gets a worker registered under `E2E_TARGET=nginx`.
          //
          // ⚠️ AND THE SYMPTOM LIES. `window.isSecureContext` returns `true` either way, so a
          // guard that predicts `register()` success from origin trustworthiness goes GREEN
          // while registration silently fails. Measured, both directions, by
          // `scripts/probe-sw-observability.mjs`: without this flag its Q1/Q3/Q4/Q5 all fail
          // and Q2 stays green.
          //
          // Empty on `ports`, which is plain http on localhost — a trustworthy origin with no
          // certificate to distrust. That asymmetry is exactly why the gap went unnoticed:
          // the reference target never needed it.
          "--ignore-certificate-errors",
      ]
    : [];

export { TARGETS, TARGET, isNginxTarget, baseURL, hostResolverArgs };
