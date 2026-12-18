/**
 * Vitest configuration for @geoleaf/mcp
 *
 * Environment "node": the server runs under Node, with its file system and network. The compiled
 * profile validators are served by the same build plugin as the build.
 */

// Side effect: guarantees `--import tsx` in NODE_OPTIONS before the workers start.
// ⚠️ MUST stay the first import — see the ordering note at the top of `base.mjs`.
import "@geoleaf/build-config/vitest/ensure-tsx-node-options.mjs";
import { packageConfig } from "@geoleaf/build-config/vitest/base.mjs";

import { profileValidators } from "@geoleaf/profile-kit/tools/validators";

export default packageConfig({
    configUrl: import.meta.url,
    name: "@geoleaf/mcp",
    environment: "node",
    // Real sockets and child processes: forks, not VM contexts.
    pool: "forks",
    plugins: [profileValidators()],
    // `src/preview/page/` is the preview page's script: it runs in a browser, never under Node,
    // and is proven by the browser probe of the preview, not by these suites.
    coverageExclude: ["src/**/*.d.ts", "src/__tests__/**", "src/cli.ts", "src/preview/page/**"],
    // Set at the first measure of the package, about 2 pts under it. The HTTPS exchange itself
    // (`net/guarded-fetch.ts`, `once`) is not run by the suites: it would take a certificate
    // committed with its private key. Its guards are tested through an injected exchange.
    // Ratchet up, NEVER down.
    //
    //              measured   threshold   (raised 2026-12-17, with the local preview)
    //   stmts       90,54        88
    //   branches    80,57        78
    //   functions   90,98        88
    //   lines       92,24        90
    thresholds: { branches: 78, functions: 88, lines: 90, statements: 88 },
});
