/**
 * The boot failure screen's sheet: above the notifications, and in the application's font.
 *
 * 🛑 Both live in the signal band (`--gl-z-signal`, +0 to +9). The toasts take +1 to stay above
 * open forms; the veil kept +0 when it turned into the failure screen, so a toast raised during
 * the boot — "Theme applied", measured under Chromium and WebKit — was drawn over the screen that
 * says the application failed. The order is read off the two sheets, where it lives.
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const SRC = resolve(import.meta.dirname, "../../src");
const read = (rel: string): string => readFileSync(resolve(SRC, rel), "utf8");

/** The offset above `--gl-z-signal` a rule declares, `0` for the bare variable. */
function signalOffset(css: string, selector: string): number | null {
    const at = css.indexOf(`${selector} {`);
    if (at < 0) return null;
    const block = css.slice(at, css.indexOf("}", at));
    const m = /z-index:\s*(?:calc\(var\(--gl-z-signal\)\s*\+\s*(\d+)\)|var\(--gl-z-signal\))/.exec(
        block
    );
    if (!m) return null;
    return m[1] === undefined ? 0 : Number(m[1]);
}

describe("écran d'échec au-dessus des notifications", () => {
    it("le voile en échec a un rang du signal supérieur à celui des toasts", () => {
        const failure = signalOffset(read("css/geoleaf-loader.css"), "#gl-loader.gl-loader--error");
        const toasts = signalOffset(
            read("capabilities/toast-renderer/css/toast-renderer.css"),
            ".gl-notifications"
        );
        expect(toasts, "le rang des toasts n'a pas été lu").not.toBeNull();
        expect(failure, "le voile en échec n'a pas de rang propre").not.toBeNull();
        expect(failure!).toBeGreaterThan(toasts!);
        expect(failure!).toBeLessThanOrEqual(9);
    });
});

// 🛑 The veil declared no font: before the application's root existed, the failure screen took
// the page default — a serif. It reads the application's font token, defined on `:root`.
describe("écran d'échec dans la police de l'application", () => {
    it("le voile lit --gl-font-family", () => {
        const css = read("css/geoleaf-loader.css");
        const at = css.indexOf("#gl-loader {");
        const block = css.slice(at, css.indexOf("}", at));
        expect(block).toMatch(/font-family:\s*var\(--gl-font-family/);
    });
});
