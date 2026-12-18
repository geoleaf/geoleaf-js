/**
 * Vitest configuration for @geoleaf/profile-kit
 *
 * Environment "node": the logic is pure and takes no DOM. The compiled validators are served by
 * the same build plugin the consumers register.
 */
import { packageConfig } from "@geoleaf/build-config/vitest/base.mjs";

import { profileValidators } from "./tools/validators.mjs";

export default packageConfig({
    configUrl: import.meta.url,
    name: "@geoleaf/profile-kit",
    environment: "node",
    plugins: [profileValidators()],
    coverageExclude: ["src/**/*.d.ts", "src/__tests__/**"],
    // Set at the first measure of the package, about 2 pts under it, like the studio it came out
    // of. Its own suites only: the studio's suites still run this code, but count for the studio.
    // Ratchet up, NEVER down.
    //
    //              measured   threshold   (first measure, 2026-12-14)
    //   stmts       91,92        90
    //   branches    85,69        84
    //   functions   92,61        90
    //   lines       94,19        92
    thresholds: { branches: 84, functions: 90, lines: 92, statements: 90 },
});
