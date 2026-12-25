/**
 * Markup handed over as nodes is the markup as written: what a page gets by assigning it to the
 * `innerHTML` of its body. Read as a whole document, a style sheet, a comment or a link written
 * first went to the head or to the document, and the popup lost it.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import {
    htmlToFragment,
    setSafeHtml,
    _resetTrustedParsePolicy,
} from "../../src/kernel/security/trusted-parse.js";
import type { SafeHtml } from "../../src/kernel/security/escaping.js";

afterEach(() => {
    vi.restoreAllMocks();
    _resetTrustedParsePolicy();
});

/** The fragment written back as a string, comments included. */
function written(html: string): string {
    const host = document.createElement("div");
    host.append(htmlToFragment(html));
    return host.innerHTML;
}

describe("htmlToFragment", () => {
    it.each([
        ["a style sheet written first", "<style>.a{color:red}</style><p>t</p>"],
        ["a comment written first", "<!--x--><p>t</p>"],
        ["a link written first", '<link rel="stylesheet" href="a.css"><p>t</p>'],
        ["plain content", "<p>t</p><b>u</b>"],
        ["bare text", "just text"],
    ])("keeps %s", (_label, html) => {
        expect(written(html)).toBe(html);
    });

    it("hands the parser a body already open", () => {
        const parse = vi.spyOn(DOMParser.prototype, "parseFromString");
        htmlToFragment("<style></style>");
        expect(String(parse.mock.calls[0]?.[0])).toBe("<body><style></style>");
    });
});

describe("setSafeHtml", () => {
    it("keeps a style sheet written first", () => {
        const host = document.createElement("div");
        setSafeHtml(host, "<style>.a{}</style><p>t</p>" as SafeHtml);
        expect(host.querySelector("style")).not.toBeNull();
        expect(host.textContent).toContain("t");
    });
});
