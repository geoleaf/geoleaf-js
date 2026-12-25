// @vitest-environment node
/*!
 * @geoleaf/profile-kit — a name refused in an address is a name the log redacts
 * © 2026 Mattieu Pottier — MIT License
 *
 * Two lists name the parameters that carry a credential: this package's, by which an editor warns,
 * masks and refuses, and the core's, by which the application's log redacts. They live apart — the
 * core imports nothing — so they are held together here: every name of this list, in each of its
 * spellings, must leave the log redacted. A name added on this side alone reddens.
 */
import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { carriesKey, maskUrl } from "../index.js";

// The list is read in the source: it is not part of the package's surface, and an export made for
// this suite alone would be one. A list renamed or reshaped leaves nothing to read, and reddens.
const SOURCE = readFileSync(new URL("../url-policy.ts", import.meta.url), "utf8");
const LIST = /const KEY_PARAM_NAMES: readonly string\[\] = \[([^\]]*)\]/.exec(SOURCE)?.[1] ?? "";
const KEY_PARAM_NAMES = [...LIST.matchAll(/"([^"]+)"/g)].map((m) => m[1] ?? "");

// Loaded by URL, not by a static import: it lives outside this package's `rootDir`, and the
// suites' type-check refuses a file it cannot own.
const { redactSecrets } = (await import(
    /* @vite-ignore */ new URL("../../../../core/src/utils/log/redact.ts", import.meta.url).href
)) as { redactSecrets(text: string): string };

const SECRET = "S3CRETvalue12345";

/** Names known by their last word, whatever stands before it. */
const SUFFIXED = [
    ...["auth-token", "api-token", "private-token", "id-token", "refresh-token"],
    ...["x-amz-signature", "x-amz-credential", "x-amz-security-token", "service-credentials"],
    ...["maps-api-key", "x-goog-signature"],
];

/** The names both sides know in a path, where a folder of data is the ordinary case. */
const PATH_NAMES = [
    ...["key", "token", "secret", "signature"],
    ...["api-key", "api_key", "apikey", "APIKEY", "access-token", "access_token"],
];

/** The spellings one name stands for: hyphens, underscores, none, and capitals. */
function spellings(name: string): string[] {
    const compact = name.replaceAll("-", "");
    return [...new Set([name, name.replaceAll("-", "_"), compact, compact.toUpperCase()])];
}

describe("the names of a key, in an address and in the log", () => {
    it("holds a list worth guarding", () => {
        expect(KEY_PARAM_NAMES.length).toBeGreaterThan(20);
    });

    it.each([...KEY_PARAM_NAMES, ...SUFFIXED].flatMap(spellings))("%s", (name) => {
        const url = `https://data.example.org/tiles?lang=fr&${name}=${SECRET}`;
        expect(carriesKey(url), "the editors refuse it").toBe(true);
        expect(maskUrl(url), "the editors mask it").not.toContain(SECRET);
        expect(redactSecrets(`GET ${url} failed`), "the log redacts it").not.toContain(SECRET);
    });

    it.each(PATH_NAMES)("/%s/<value> in a path", (name) => {
        const url = `https://data.example.org/${name}/${SECRET}/{z}/{x}/{y}.png?lang=fr`;
        expect(carriesKey(url), "the editors refuse it").toBe(true);
        expect(maskUrl(url), "the editors mask it").not.toContain(SECRET);
        expect(redactSecrets(`GET ${url} failed`), "the log redacts it").not.toContain(SECRET);
    });

    it("leaves an ordinary parameter alone, on both sides", () => {
        const url = `https://data.example.org/tiles?lang=fr&limit=${SECRET}`;
        expect(carriesKey(url)).toBe(false);
        expect(redactSecrets(url)).toContain(SECRET);
    });
});
