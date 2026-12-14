/**
 * The core's one door to `DOMParser`, under its own Trusted Types policy (`geoleaf-core`).
 *
 * Under a host's `require-trusted-types-for 'script'`, `DOMParser parseFromString` refuses a plain
 * string. With the policy, every parse of the core receives what the policy created; without it —
 * no Trusted Types, or a CSP that does not list the name — the core parses the plain string as it
 * always did, and throws or logs nothing.
 */

import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";

const { parseInertHtml, parseInertSvg, parseXml, _resetTrustedParsePolicy } =
    await import("../../src/kernel/security/trusted-parse.js");
const { stripHtml, sanitizeSvgContent, parseHtmlSafely } =
    await import("../../src/kernel/security/sanitizers.js");
const { buildCreditFragment, sanitizeAttribution } =
    await import("../../src/kernel/security/map-credit.js");
const { parseWmtsCapabilities } = await import("../../src/kernel/basemaps/wmts-resolver.js");

/** What a policy hands to the sink: an object, never the plain string (jsdom has no TrustedHTML). */
class FakeTrustedHTML {
    constructor(readonly value: string) {}
    toString(): string {
        return this.value;
    }
}

let parseSpy: MockInstance<DOMParser["parseFromString"]>;

beforeEach(() => {
    _resetTrustedParsePolicy();
    parseSpy = vi.spyOn(DOMParser.prototype, "parseFromString");
});

afterEach(() => {
    parseSpy.mockRestore();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    _resetTrustedParsePolicy();
});

/** Each call's first argument, for the parses of this test only. */
const inputs = (): unknown[] => parseSpy.mock.calls.map((c: unknown[]) => c[0]);

describe("la policy existe", () => {
    let createPolicy: ReturnType<typeof vi.fn>;

    beforeEach(() => {
        createPolicy = vi.fn((_name: string, rules: { createHTML: (s: string) => string }) => ({
            createHTML: (s: string) => new FakeTrustedHTML(rules.createHTML(s)),
        }));
        vi.stubGlobal("trustedTypes", { createPolicy });
    });

    it("est créée une seule fois, sous le nom documenté", () => {
        parseInertHtml("<p>a</p>");
        parseXml("<a/>");
        expect(createPolicy).toHaveBeenCalledTimes(1);
        expect(createPolicy.mock.calls[0]?.[0]).toBe("geoleaf-core");
    });

    it("🔴 aucun site du core ne passe une chaîne brute à DOMParser", () => {
        stripHtml("<b>x</b>");
        sanitizeSvgContent('<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0"/></svg>');
        parseHtmlSafely("<em>y</em>");
        sanitizeAttribution('© <a href="https://example.org/">Fond</a>');
        buildCreditFragment("© Fond");
        parseInertSvg('<svg xmlns="http://www.w3.org/2000/svg"/>');
        parseWmtsCapabilities("<Capabilities/>", undefined, undefined, "image/png");
        expect(inputs().length).toBeGreaterThanOrEqual(7);
        for (const input of inputs()) expect(input).toBeInstanceOf(FakeTrustedHTML);
    });

    it("les résultats ne changent pas", () => {
        expect(stripHtml("<b>x</b><script>s</script>")).toBe("x");
        expect(parseXml("<gpx><trk/></gpx>").documentElement.localName).toBe("gpx");
    });
});

describe("la création est refusée", () => {
    it("🔴 une CSP qui ne liste pas le nom : ni exception, ni journal, même résultat", () => {
        const createPolicy = vi.fn(() => {
            throw new TypeError("Policy geoleaf-core disallowed.");
        });
        vi.stubGlobal("trustedTypes", { createPolicy });
        const logs = [
            vi.spyOn(console, "error"),
            vi.spyOn(console, "warn"),
            vi.spyOn(console, "log"),
            vi.spyOn(console, "info"),
            vi.spyOn(console, "debug"),
        ];
        expect(() => stripHtml("<b>secret-credit</b>")).not.toThrow();
        expect(stripHtml("<b>secret-credit</b>")).toBe("secret-credit");
        expect(createPolicy).toHaveBeenCalledTimes(1); // the refusal is remembered
        for (const input of inputs()) expect(typeof input).toBe("string");
        for (const spy of logs) expect(spy).not.toHaveBeenCalled();
    });

    it("sans Trusted Types : la chaîne brute, comme avant", () => {
        vi.stubGlobal("trustedTypes", undefined);
        expect(parseInertHtml("<p>a</p>").body.textContent).toBe("a");
        expect(inputs()).toEqual(["<p>a</p>"]);
    });
});

describe("parseXml — la porte publique", () => {
    it("accepte les deux types XML", () => {
        expect(parseXml("<a/>", "text/xml").documentElement.localName).toBe("a");
        expect(parseXml("<a/>").documentElement.localName).toBe("a");
    });

    it("rend un parsererror sur un XML mal formé, sans lever", () => {
        expect(parseXml("<a>").getElementsByTagName("parsererror").length).toBeGreaterThan(0);
    });

    it("🔴 refuse le HTML et le SVG : elle ne rend jamais de nœuds de balisage", () => {
        expect(() => parseXml("<p/>", "text/html" as never)).toThrow(TypeError);
        expect(() => parseXml("<svg/>", "image/svg+xml" as never)).toThrow(TypeError);
        expect(parseSpy).not.toHaveBeenCalled();
    });
});
