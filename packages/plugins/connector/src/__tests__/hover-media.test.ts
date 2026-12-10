/**
 * Guard: every `:hover` rule of the connector is bounded to devices that hover.
 *
 * On a touch screen, `:hover` sticks to the last element touched: after a failed submit the
 * "Validate" button kept the hover tint on a phone. A `:hover` rule outside an
 * `@media (hover: hover)` block brings that back. Keyboard focus rules (`:focus-visible`) must
 * stay outside the block: keyboards exist on devices that do not hover.
 */
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { LOGIN_CSS } from "../login-styles.js";

interface RuleSite {
    selector: string;
    media: string[];
}

/** Lists every style rule with the at-rule preludes that enclose it. */
function rulesOf(css: string): RuleSite[] {
    const text = css.replace(/\/\*[\s\S]*?\*\//g, "");
    const stack: string[] = [];
    const rules: RuleSite[] = [];
    let start = 0;
    for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        if (ch === "{") {
            const prelude = text.slice(start, i).trim();
            if (prelude.startsWith("@")) stack.push(prelude);
            else {
                rules.push({ selector: prelude, media: [...stack] });
                stack.push("");
            }
            start = i + 1;
        } else if (ch === "}") {
            stack.pop();
            start = i + 1;
        } else if (ch === ";" && stack.length === 0) {
            start = i + 1;
        }
    }
    return rules;
}

/** The credential button's stylesheet is module-private: read from its source literal. */
function credentialButtonCss(): string {
    // happy-dom replaces the URL global: resolve the path with node:path, not new URL().
    const path = resolve(dirname(fileURLToPath(import.meta.url)), "../credential-button.ts");
    const source = readFileSync(path, { encoding: "utf8" });
    const match = /const _BTN_CSS = `([\s\S]*?)`;/.exec(source);
    if (!match?.[1]) throw new Error("credential-button.ts: _BTN_CSS literal not found");
    return match[1];
}

const HOVER_MEDIA = /^@media\s*\(\s*hover\s*:\s*hover\s*\)$/;

const SHEETS: Array<[string, string]> = [
    ["login-styles.ts", LOGIN_CSS],
    ["credential-button.ts", credentialButtonCss()],
];

describe("connector stylesheets — hover bounded to hovering devices", () => {
    it.each(SHEETS)("%s: every :hover rule sits in @media (hover: hover)", (_name, css) => {
        const hoverRules = rulesOf(css).filter((r) => r.selector.includes(":hover"));
        expect(hoverRules.length).toBeGreaterThan(0);
        const loose = hoverRules
            .filter((r) => !r.media.some((m) => HOVER_MEDIA.test(m)))
            .map((r) => r.selector);
        expect(loose).toEqual([]);
    });

    it.each(SHEETS)("%s: no :focus-visible rule is hidden behind hover", (_name, css) => {
        const focusRules = rulesOf(css).filter((r) => r.selector.includes(":focus-visible"));
        expect(focusRules.length).toBeGreaterThan(0);
        const bounded = focusRules
            .filter((r) => r.media.some((m) => HOVER_MEDIA.test(m)))
            .map((r) => r.selector);
        expect(bounded).toEqual([]);
    });
});
