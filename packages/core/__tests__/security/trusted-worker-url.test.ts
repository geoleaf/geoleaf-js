/**
 * The address of the core's own worker, under its Trusted Types policy (`geoleaf-core`).
 *
 * `new Worker(url)` is a Trusted Types sink. With a plain string, a host that enforces Trusted
 * Types had to keep `createScriptURL` open in its `default` policy — for every script of the
 * page. The core's policy now creates that address itself, for an address of the page's origin
 * and nothing else.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { trustedWorkerUrl, _resetTrustedParsePolicy } =
    await import("../../src/kernel/security/trusted-parse.js");

/** What a policy hands to the sink: an object, never the plain string. */
class FakeTrustedScriptURL {
    constructor(readonly value: string) {}
    toString(): string {
        return this.value;
    }
}

interface Rules {
    createHTML: (s: string) => string;
    createScriptURL: (s: string) => string;
}

let rules: Rules | null;

function installTrustedTypes(): void {
    rules = null;
    vi.stubGlobal("trustedTypes", {
        createPolicy: (_name: string, given: Rules) => {
            rules = given;
            return {
                createHTML: (s: string) => given.createHTML(s),
                createScriptURL: (s: string) => new FakeTrustedScriptURL(given.createScriptURL(s)),
            };
        },
    });
}

beforeEach(() => _resetTrustedParsePolicy());
afterEach(() => {
    vi.unstubAllGlobals();
    _resetTrustedParsePolicy();
});

describe("trustedWorkerUrl — the policy exists", () => {
    beforeEach(installTrustedTypes);

    it("🛑 hands the sink what the policy created, for an address of the page's origin", () => {
        const out = trustedWorkerUrl("/assets/geojson-worker.js?v=1");
        expect(out).toBeInstanceOf(FakeTrustedScriptURL);
        expect(String(out)).toBe("/assets/geojson-worker.js?v=1");
    });

    it("🛑 leaves an address of another origin as a plain string: the policy is no open door", () => {
        const url = "https://elsewhere.example/worker.js";
        expect(trustedWorkerUrl(url)).toBe(url);
    });

    it("the rule itself refuses another origin, whoever calls it", () => {
        trustedWorkerUrl("/w.js");
        expect(() => rules?.createScriptURL("https://elsewhere.example/worker.js")).toThrow(
            TypeError
        );
        expect(() => rules?.createScriptURL("javascript:alert(1)")).toThrow(TypeError);
        expect(() => rules?.createScriptURL("data:text/javascript,1")).toThrow(TypeError);
        expect(() => rules?.createScriptURL("blob:https://elsewhere.example/x")).toThrow(TypeError);
    });
});

describe("trustedWorkerUrl — no policy", () => {
    it("gives the plain string back without Trusted Types", () => {
        expect(trustedWorkerUrl("/w.js")).toBe("/w.js");
    });

    it("gives the plain string back when the host's CSP refuses the policy", () => {
        vi.stubGlobal("trustedTypes", {
            createPolicy: () => {
                throw new TypeError("Policy geoleaf-core disallowed.");
            },
        });
        expect(trustedWorkerUrl("/w.js")).toBe("/w.js");
    });
});
