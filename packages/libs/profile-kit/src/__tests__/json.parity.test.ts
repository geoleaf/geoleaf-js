// @vitest-environment node
/*!
 * @geoleaf/profile-kit — the blocklist equals the core's
 * © 2026 Mattieu Pottier — MIT License
 *
 * `json.ts` carries a deliberate COPY of the core's `isUnsafeKey` (the core does not
 * publish `utils/general/object-path-guard`, and the kit imports nothing from it). Both run here on the
 * same keys: the first on which they differ reddens, so the copy cannot drift from the source the
 * security contract names.
 */
import { describe, expect, it } from "vitest";

import * as kit from "../json.js";

// Loaded by URL, not by a static import: it lives outside this package's `rootDir`, and the
// suites' type-check refuses a file it cannot own.
const CORE_GUARD = new URL(
    "../../../../core/src/utils/general/object-path-guard.ts",
    import.meta.url
).href;
const core = (await import(/* @vite-ignore */ CORE_GUARD)) as Pick<typeof kit, "isUnsafeKey">;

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

describe("isUnsafeKey — the kit's copy equals the core", () => {
    it.each(KEYS)("%j", (key) => {
        expect(kit.isUnsafeKey(key)).toBe(core.isUnsafeKey(key));
    });
});
