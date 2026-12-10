/**
 * Vitest configuration for @geoleaf/profile-bundle
 *
 * Environment "node": the assembly is pure and takes no DOM. Its suites read the demo profiles
 * of the repository from disk, which is what proves the assembly against real sources.
 */
import { packageConfig } from "@geoleaf/build-config/vitest/base.mjs";

export default packageConfig({
    configUrl: import.meta.url,
    name: "@geoleaf/profile-bundle",
    environment: "node",
    coverageExclude: ["src/**/*.d.ts"],
    // Set at the first measure of the package, a little under it: the arms left are the defensive
    // ones of untrusted JSON (a non-numeric version, a non-object entry). Ratchet up, NEVER down.
    //
    //              measured   threshold   (first measure, 2026-12-09)
    //   stmts       99,02        98
    //   branches    90,09        88
    //   functions   100          100
    //   lines       100          100
    thresholds: { branches: 88, functions: 100, lines: 100, statements: 98 },
});
