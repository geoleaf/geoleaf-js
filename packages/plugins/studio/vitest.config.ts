/**
 * Vitest configuration for @geoleaf-plugins/studio
 *
 * Goes through the shared `packageConfig()`, like every package. The entry and the public façade
 * carry no testable logic; the dictionaries are data.
 */

// Side effect: guarantees `--import tsx` in NODE_OPTIONS before the workers start.
// ⚠️ MUST stay the first import — see the ordering note at the top of `base.mjs`.
import "@geoleaf/build-config/vitest/ensure-tsx-node-options.mjs";
import { packageConfig } from "@geoleaf/build-config/vitest/base.mjs";

import { profileValidators } from "@geoleaf/profile-kit/tools/validators";

export default packageConfig({
    configUrl: import.meta.url,
    name: "@geoleaf-plugins/studio",
    // The validators the build compiles from the profile schemas, served to the suites alike.
    plugins: [profileValidators()],
    coverageExclude: ["src/entry.ts", "src/public-api.ts", "src/lang/**", "src/__tests__/**"],
    // Set at the first measure of the package, about 2 pts under it, like `editor`: the margin
    // absorbs turbo's parallel load, not noise (nil under istanbul). Ratchet up, NEVER down.
    //
    //              measured   threshold   (raised with the parameter forms, 2026-12-08)
    //   stmts       93,62        91
    //   branches    90,73        88
    //   functions   88,65        86
    //   lines       94,65        92
    thresholds: { branches: 88, functions: 86, lines: 92, statements: 91 },
});
