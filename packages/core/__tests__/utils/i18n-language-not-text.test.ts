/**
 * `ui.language` is a profile's value: it is read, not asserted.
 *
 * The resolver called `toLowerCase()` on whatever the configuration held. A number or an
 * object there threw at the first label asked for — that is, at boot.
 */

import { describe, expect, it, vi } from "vitest";

const language = vi.hoisted(() => ({ value: undefined as unknown }));

vi.mock("../../src/kernel/config/geoleaf-config/config-core.js", () => ({
    Config: {
        get: (key: string, fallback: unknown) =>
            key === "ui.language" ? language.value : fallback,
    },
}));

async function activeLangFor(value: unknown): Promise<string> {
    language.value = value;
    vi.resetModules();
    const { getActiveLang } = await import("../../src/utils/i18n/i18n.ts");
    return getActiveLang();
}

describe("ui.language that is not text", () => {
    it.each([42, { code: "en" }, null, true, ""])("falls back to the default for %j", async (v) => {
        expect(await activeLangFor(v)).toBe("fr");
    });

    it("still reads a declared language, lower-cased", async () => {
        expect(await activeLangFor("EN")).toBe("en");
    });
});
