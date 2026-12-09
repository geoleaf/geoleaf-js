// @vitest-environment node
/*!
 * @geoleaf-plugins/studio — the blocklist equals the core's
 * © 2026 Mattieu Pottier — MIT License
 *
 * `domain/json.ts` carries a deliberate COPY of the core's `isUnsafeKey` (the core does not
 * publish `utils/general/object-path-guard`, and the domain imports nothing). Both run here on the
 * same keys: the first on which they differ reddens, so the copy cannot drift from the source the
 * security contract names.
 */
import { describe, expect, it } from "vitest";

import * as studio from "../domain/json.js";

// Loaded by URL, not by a static import: it lives outside this package's `rootDir`, and the
// suites' type-check refuses a file it cannot own.
const CORE_GUARD = new URL(
    "../../../../core/src/utils/general/object-path-guard.ts",
    import.meta.url
).href;
const core = (await import(/* @vite-ignore */ CORE_GUARD)) as Pick<typeof studio, "isUnsafeKey">;

const KEYS = [
    "__proto__",
    "constructor",
    "prototype",
    "proto",
    "__proto",
    "Constructor",
    "PROTOTYPE",
    "",
    "label",
    "hasOwnProperty",
    "toString",
    "valueOf",
];

describe("isUnsafeKey — studio copy equals the core", () => {
    it.each(KEYS)("%j", (key) => {
        expect(studio.isUnsafeKey(key)).toBe(core.isUnsafeKey(key));
    });
});
